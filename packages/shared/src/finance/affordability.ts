import type { Account, BudgetProgress, Transaction } from '../types';
import type { PlannedExpense } from '../planning/PlanningModel';
import type { RecurringTransaction } from '../recurring/RecurringTransactionModel';
import { getUpcomingRecurringDrafts } from '../recurring/dueRecurringDrafts';
import { calculateLiquidCash } from '../accounts/AccountModel';
import { parseDbDateOrNull, parseLocalDateKey, toLocalDateKey } from '../utils/date';
import { fromCents, toCents } from '../utils/money';
import type { FinanceSettings } from './FinanceSettings';
import { dateForDay, projectCash, type ForecastEvent, type CashProjection } from './paydayForecast';

export interface AffordabilityOption {
	title: string;
	minimumCost: number;
	expectedCost: number;
	maximumCost: number;
	setupCost: number;
	cadence: 'once' | 'monthly';
	startDate: string;
	endDate?: string;
	monthlyAdjustment?: number;
}

export type AffordabilityStatus =
	| 'comfortable'
	| 'technically-affordable'
	| 'with-adjustments'
	| 'defer'
	| 'unsustainable';

export interface AffordabilityResult {
	status: AffordabilityStatus;
	baseline: CashProjection;
	minimum: CashProjection;
	expected: CashProjection;
	maximum: CashProjection;
	firstComfortableDate?: string;
	annualCost: number;
	assumptions: string[];
}

export const buildLongHorizonEvents = ({
	accounts, transactions, recurring, plannedExpenses, budgetProgress, settings, today, endDate,
}: {
	accounts: Account[];
	transactions: Transaction[];
	recurring: RecurringTransaction[];
	plannedExpenses: PlannedExpense[];
	budgetProgress: BudgetProgress[];
	settings: FinanceSettings;
	today: Date;
	endDate: Date;
}): ForecastEvent[] => {
	const todayKey = toLocalDateKey(today);
	const endKey = toLocalDateKey(endDate);
	const daysAhead = Math.ceil((endDate.getTime() - today.getTime()) / 86_400_000);
	const events: ForecastEvent[] = getUpcomingRecurringDrafts(recurring, transactions, today, Math.max(0, daysAhead))
		.filter((draft) => draft.occurrenceDateKey <= endKey)
		.map((draft) => ({
			id: `recurring:${draft.recurringTransaction.id}:${draft.occurrenceDateKey}`,
			date: draft.occurrenceDateKey,
			title: draft.recurringTransaction.title,
			amount: draft.recurringTransaction.type === 'income' ? draft.amount : -draft.amount,
			source: 'recurring' as const,
			category: draft.recurringTransaction.category,
			subcategory: draft.recurringTransaction.subcategory,
			accountId: draft.recurringTransaction.accountId,
		}));
	for (const planned of plannedExpenses) {
		if (planned.status !== 'planned') continue;
		if (planned.coveredByRecurringId && events.some((event) =>
			event.source === 'recurring' && event.id.startsWith(`recurring:${planned.coveredByRecurringId}:`))) continue;
		const date = planned.expectedDate ? toLocalDateKey(planned.expectedDate) :
			planned.targetMonth ? `${planned.targetMonth}-01` : undefined;
		if (!date) continue;
		const effectiveDate = date < todayKey ? todayKey : date;
		if (effectiveDate > endKey) continue;
		events.push({ id: `planned:${planned.id}`, date: effectiveDate, title: planned.title,
			amount: -planned.amount, source: 'planned', category: planned.category,
			subcategory: planned.subcategory, accountId: planned.accountId });
	}
	for (const item of budgetProgress) {
		const budget = item.budget;
		if (budget.lifecycleStatus !== 'published' || budget.endDate < todayKey || budget.startDate > endKey) continue;
		if (budget.subCategoryId && budgetProgress.some((other) =>
			other.budget.lifecycleStatus === 'published' && other.budget.categoryId === budget.categoryId &&
			(other.budget.accountId ?? '') === (budget.accountId ?? '') && !other.budget.subCategoryId &&
			other.budget.startDate <= budget.startDate && other.budget.endDate >= budget.endDate)) continue;
		const allowance = budget.startDate <= todayKey ? item.remaining : budget.amount;
		const scheduled = events.filter((event) => event.date >= budget.startDate && event.date <= budget.endDate &&
			event.amount < 0 && event.category === budget.categoryId &&
			(!budget.subCategoryId || budget.subCategoryId === event.subcategory) &&
			(!budget.accountId || budget.accountId === event.accountId))
			.reduce((sum, event) => sum + toCents(-event.amount), 0);
		const extra = Math.max(0, toCents(allowance) - scheduled);
		if (extra) events.push({ id: `budget:${budget.id}`, date: budget.startDate < todayKey ? todayKey : budget.startDate,
			title: `${budget.categoryId} allowance`, amount: -fromCents(extra), source: 'budget',
			category: budget.categoryId, accountId: budget.accountId });
	}
	if (settings.paydayDay !== undefined && settings.monthlySavings) {
		const accountsForSavings = accounts.filter((account) => account.type === 'savings' &&
			Boolean(account.id && !settings.spendableSavingsAccountIds.includes(account.id)));
		const cycleStart = dateForDay(today.getFullYear(), today.getMonth(), settings.paydayDay);
		const effectiveCycleStart = toLocalDateKey(today) >= toLocalDateKey(cycleStart)
			? cycleStart : dateForDay(today.getFullYear(), today.getMonth() - 1, settings.paydayDay);
		const transferredToSavings = transactions.filter((transaction) => {
			const date = parseDbDateOrNull(transaction.date ?? transaction.createdAt);
			return transaction.type === 'transfer' && transaction.transferDirection === 'in' &&
				date && toLocalDateKey(date) >= toLocalDateKey(effectiveCycleStart) &&
				accountsForSavings.some((account) => account.id === transaction.accountId);
		}).reduce((sum, transaction) => sum + toCents(transaction.amount), 0);
		const remainingCurrentSavings = Math.max(0, toCents(settings.monthlySavings) - transferredToSavings);
		if (remainingCurrentSavings > 0) events.push({ id: 'savings:current-cycle', date: todayKey,
			title: 'Remaining savings target', amount: -fromCents(remainingCurrentSavings), source: 'savings' });
		let payday = dateForDay(today.getFullYear(), today.getMonth(), settings.paydayDay);
		if (toLocalDateKey(payday) <= todayKey) payday = dateForDay(today.getFullYear(), today.getMonth() + 1, settings.paydayDay);
		while (payday <= endDate) {
			const date = toLocalDateKey(payday);
			events.push({ id: `savings:${date}`, date, title: 'Savings target',
				amount: -settings.monthlySavings, source: 'savings' });
			payday = dateForDay(payday.getFullYear(), payday.getMonth() + 1, settings.paydayDay);
		}
	}
	return events;
};

export const buildOptionEvents = (
	option: AffordabilityOption, amount: number, horizonEnd: Date
): ForecastEvent[] => {
	const start = parseLocalDateKey(option.startDate);
	if (!start || start > horizonEnd) return [];
	const end = option.endDate ? parseLocalDateKey(option.endDate) : horizonEnd;
	if (!end) return [];
	const events: ForecastEvent[] = [];
	let date = start;
	let index = 0;
	while (date <= end && date <= horizonEnd && index < 120) {
		const key = toLocalDateKey(date);
		events.push({ id: `scenario:${index}`, date: key, title: option.title,
			amount: -amount, source: 'scenario' });
		if (index === 0 && option.setupCost > 0) events.push({ id: 'scenario:setup', date: key,
			title: `${option.title} setup`, amount: -option.setupCost, source: 'scenario' });
		if (option.cadence === 'once') break;
		index += 1;
		date = dateForDay(start.getFullYear(), start.getMonth() + index, start.getDate());
	}
	return events;
};

export const assessAffordability = (
	startingCash: number,
	baselineEvents: ForecastEvent[],
	option: AffordabilityOption,
	minimumBuffer: number,
	today: Date,
	horizonEnd: Date
): AffordabilityResult => {
	const todayKey = toLocalDateKey(today);
	const baseline = projectCash(startingCash, baselineEvents, minimumBuffer, todayKey);
	const assess = (amount: number, candidate = option) => projectCash(startingCash,
		[...baselineEvents, ...buildOptionEvents(candidate, amount, horizonEnd)], minimumBuffer, todayKey);
	const minimum = assess(option.minimumCost);
	const expected = assess(option.expectedCost);
	const maximum = assess(option.maximumCost);
	let status: AffordabilityStatus = expected.lowestCash >= minimumBuffer ? 'comfortable' :
		expected.lowestCash >= 0 ? 'technically-affordable' : 'unsustainable';
	if (status !== 'comfortable' && option.monthlyAdjustment && option.monthlyAdjustment > 0) {
		const adjustmentEvents: ForecastEvent[] = [];
		const start = parseLocalDateKey(option.startDate);
		if (start) {
			let monthIndex = 0;
			let adjustmentDate = start;
			while (adjustmentDate <= horizonEnd) {
				adjustmentEvents.push({ id: `adjustment:${monthIndex}`, date: toLocalDateKey(adjustmentDate),
					title: 'Chosen monthly adjustment', amount: option.monthlyAdjustment, source: 'scenario' });
				monthIndex += 1;
				adjustmentDate = dateForDay(start.getFullYear(), start.getMonth() + monthIndex, start.getDate());
			}
			const adjusted = projectCash(startingCash,
				[...baselineEvents, ...buildOptionEvents(option, option.expectedCost, horizonEnd), ...adjustmentEvents],
				minimumBuffer, todayKey);
			if (adjusted.lowestCash >= minimumBuffer) status = 'with-adjustments';
		}
	}
	let firstComfortableDate: string | undefined;
	if (status === 'technically-affordable' || status === 'unsustainable') {
		const initial = parseLocalDateKey(option.startDate);
		for (let offset = 1; initial && offset <= 6; offset += 1) {
			const delayed = dateForDay(initial.getFullYear(), initial.getMonth() + offset, initial.getDate());
			const candidate = { ...option, startDate: toLocalDateKey(delayed) };
			if (buildOptionEvents(candidate, option.expectedCost, horizonEnd).length &&
				assess(option.expectedCost, candidate).lowestCash >= minimumBuffer) {
				firstComfortableDate = candidate.startDate;
				status = 'defer';
				break;
			}
		}
	}
	const annualCost = fromCents(buildOptionEvents(option, option.expectedCost, horizonEnd)
		.reduce((sum, event) => sum + toCents(-event.amount), 0));
	return { status, baseline, minimum, expected, maximum, firstComfortableDate, annualCost,
		assumptions: ['Recurring entries follow their entered dates and future amount.',
			'Each published budget is reserved only for its own period. Add future budgets for later periods.',
			'An entered monthly adjustment is an assumed improvement in available cash from the option start date.',
			'Unrecorded income and expenses are absent from this estimate.'] };
};

export const getForecastStartingCash = (accounts: Account[], settings: FinanceSettings): number =>
	calculateLiquidCash(accounts.filter((account) => !account.currency || account.currency === 'ZAR'),
		settings.spendableSavingsAccountIds);
