import type { Account, BudgetProgress, Transaction } from '../types';
import type { PlannedExpense } from '../planning/PlanningModel';
import type { RecurringTransaction } from '../recurring/RecurringTransactionModel';
import { getUpcomingRecurringDrafts } from '../recurring/dueRecurringDrafts';
import { calculateLiquidCash, calculateCreditCapacity, calculateNetWorth } from '../accounts/AccountModel';
import { parseDbDateOrNull, toLocalDateKey, toLocalMonthKey } from '../utils/date';
import { fromCents, toCents } from '../utils/money';
import type { FinanceSettings } from './FinanceSettings';

export type ForecastEventSource = 'recurring' | 'planned' | 'budget' | 'savings' | 'scenario';

export interface ForecastEvent {
	id: string;
	date: string;
	title: string;
	amount: number; // Positive inflow, negative outflow.
	source: ForecastEventSource;
	category?: string;
	subcategory?: string;
	accountId?: string;
}

export interface CashProjection {
	startingCash: number;
	endingCash: number;
	lowestCash: number;
	lowestDate: string;
	events: ForecastEvent[];
	safeToSpend: number;
}

export interface PaydayForecast {
	configured: boolean;
	nextPayday?: string;
	liquidCash: number;
	creditCapacity: number;
	accountNetWorth: number;
	projection?: CashProjection;
	warnings: string[];
}

export const dateForDay = (year: number, monthIndex: number, day: number): Date =>
	new Date(year, monthIndex, Math.min(day, new Date(year, monthIndex + 1, 0).getDate()), 12);

export const getNextPayday = (today: Date, day: number): Date => {
	const thisMonth = dateForDay(today.getFullYear(), today.getMonth(), day);
	return toLocalDateKey(today) < toLocalDateKey(thisMonth)
		? thisMonth
		: dateForDay(today.getFullYear(), today.getMonth() + 1, day);
};

export const getCurrentPaydayCycleStart = (today: Date, day: number): Date => {
	const thisMonth = dateForDay(today.getFullYear(), today.getMonth(), day);
	return toLocalDateKey(today) >= toLocalDateKey(thisMonth)
		? thisMonth
		: dateForDay(today.getFullYear(), today.getMonth() - 1, day);
};

export const projectCash = (
	startingCash: number,
	events: ForecastEvent[],
	minimumBuffer: number,
	todayKey: string
): CashProjection => {
	const sorted = [...events].sort((left, right) =>
		left.date.localeCompare(right.date) || left.id.localeCompare(right.id));
	let balance = toCents(startingCash);
	let lowest = balance;
	let lowestDate = todayKey;
	for (let index = 0; index < sorted.length;) {
		const date = sorted[index].date;
		while (index < sorted.length && sorted[index].date === date) {
			balance += toCents(sorted[index].amount);
			index += 1;
		}
		if (balance < lowest) {
			lowest = balance;
			lowestDate = date;
		}
	}
	return {
		startingCash: fromCents(toCents(startingCash)),
		endingCash: fromCents(balance),
		lowestCash: fromCents(lowest),
		lowestDate,
		events: sorted,
		safeToSpend: fromCents(Math.max(0, lowest - toCents(minimumBuffer))),
	};
};

export interface BuildPaydayForecastInput {
	accounts: Account[];
	transactions: Transaction[];
	recurring: RecurringTransaction[];
	plannedExpenses: PlannedExpense[];
	budgetProgress: BudgetProgress[];
	settings: FinanceSettings;
	today?: Date;
	transactionsComplete?: boolean;
}

export const buildPaydayForecast = ({
	accounts, transactions, recurring, plannedExpenses, budgetProgress, settings,
	today = new Date(), transactionsComplete = true,
}: BuildPaydayForecastInput): PaydayForecast => {
	const liquidCash = calculateLiquidCash(
		accounts.filter((account) => !account.currency || account.currency === 'ZAR'),
		settings.spendableSavingsAccountIds
	);
	const result: PaydayForecast = {
		configured: settings.paydayDay !== undefined && settings.minimumBuffer !== undefined && settings.monthlySavings !== undefined,
		liquidCash,
		creditCapacity: calculateCreditCapacity(accounts),
		accountNetWorth: calculateNetWorth(accounts).netWorth,
		warnings: [],
	};
	if (accounts.some((account) => account.currency && account.currency !== 'ZAR')) {
		result.warnings.push('Non-ZAR accounts are excluded from a reliable rand estimate; check account currencies.');
	}
	const staleThreshold = today.getTime() - settings.staleAfterDays * 86_400_000;
	if (accounts.some((account) =>
		(account.type === 'debit' || account.type === 'cash' ||
			(account.type === 'savings' && Boolean(account.id && settings.spendableSavingsAccountIds.includes(account.id)))) &&
		(!account.lastConfirmedAt || !parseDbDateOrNull(account.lastConfirmedAt) ||
			parseDbDateOrNull(account.lastConfirmedAt)!.getTime() < staleThreshold)
	)) result.warnings.push('One or more spendable account balances have not been confirmed recently.');
	if (!transactionsComplete) result.warnings.push('Older transactions are still loading; linked commitments may be incomplete.');
	if (!result.configured) return result;

	const todayKey = toLocalDateKey(today);
	const nextPayday = getNextPayday(today, settings.paydayDay!);
	const nextKey = toLocalDateKey(nextPayday);
	result.nextPayday = nextKey;
	const daysAhead = Math.ceil((nextPayday.getTime() - today.getTime()) / 86_400_000);
	const due = getUpcomingRecurringDrafts(recurring, transactions, today, Math.max(0, daysAhead))
		.filter((draft) => draft.occurrenceDateKey < nextKey);
	const events: ForecastEvent[] = due.map((draft) => ({
		id: `recurring:${draft.recurringTransaction.id}:${draft.occurrenceDateKey}`,
		date: draft.occurrenceDateKey,
		title: draft.recurringTransaction.title,
		amount: draft.recurringTransaction.type === 'income'
			? draft.amount
			: -draft.amount,
		source: 'recurring',
		category: draft.recurringTransaction.category,
		subcategory: draft.recurringTransaction.subcategory,
		accountId: draft.recurringTransaction.accountId,
	}));
	for (const planned of plannedExpenses) {
		if (planned.status !== 'planned') continue;
		if (planned.coveredByRecurringId && due.some((draft) =>
			draft.recurringTransaction.id === planned.coveredByRecurringId)) continue;
		const dueKey = planned.expectedDate ? toLocalDateKey(planned.expectedDate) : undefined;
		const month = planned.targetMonth ?? (dueKey ? dueKey.slice(0, 7) : undefined);
		if (dueKey ? dueKey >= todayKey && dueKey < nextKey :
			month && month >= toLocalMonthKey(today) && month <= toLocalMonthKey(nextPayday)) {
			events.push({
				id: `planned:${planned.id}`,
				date: dueKey ?? todayKey,
				title: planned.title,
				amount: -planned.amount,
				source: 'planned',
				category: planned.category,
				subcategory: planned.subcategory,
				accountId: planned.accountId,
			});
		}
	}

	// A category budget covers its dated items; reserve only any extra allowance.
	for (const item of budgetProgress) {
		if (item.budget.lifecycleStatus !== 'published') continue;
		if (item.budget.subCategoryId && budgetProgress.some((other) =>
			other.budget.lifecycleStatus === 'published' &&
			other.budget.categoryId === item.budget.categoryId &&
			(other.budget.accountId ?? '') === (item.budget.accountId ?? '') &&
			!other.budget.subCategoryId
		)) continue;
		const alreadyReserved = events
			.filter((event) => event.amount < 0 && event.date >= item.budget.startDate &&
				event.date <= item.budget.endDate && event.category === item.budget.categoryId &&
				(!item.budget.subCategoryId || item.budget.subCategoryId === event.subcategory) &&
				(!item.budget.accountId || item.budget.accountId === event.accountId))
			.reduce((sum, event) => sum + toCents(-event.amount), 0);
		const extra = Math.max(0, toCents(item.remaining) - alreadyReserved);
		if (extra > 0) events.push({
			id: `budget:${item.budget.id}`,
			date: todayKey,
			title: `Remaining ${item.budget.categoryId} budget`,
			amount: -fromCents(extra),
			source: 'budget',
			category: item.budget.categoryId,
		});
	}
	const cycleStart = toLocalDateKey(getCurrentPaydayCycleStart(today, settings.paydayDay!));
	const savedThisCycle = transactions
		.filter((transaction) => transaction.type === 'transfer' && transaction.transferDirection === 'in' &&
			accounts.some((account) => account.id === transaction.accountId && account.type === 'savings' &&
				!settings.spendableSavingsAccountIds.includes(account.id!)) &&
			transaction.date && toLocalDateKey(parseDbDateOrNull(transaction.date) ?? today) >= cycleStart)
		.reduce((sum, transaction) => sum + toCents(transaction.amount), 0);
	const savingsToReserve = Math.max(0, toCents(settings.monthlySavings!) - savedThisCycle);
	if (savingsToReserve > 0) events.push({
		id: 'savings:current-cycle', date: todayKey, title: 'Planned savings',
		amount: -fromCents(savingsToReserve), source: 'savings',
	});
	result.projection = projectCash(liquidCash, events, settings.minimumBuffer!, todayKey);
	return result;
};
