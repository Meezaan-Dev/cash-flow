import type { Account, BudgetProgress, Transaction } from '../../types';
import type { RecurringTransaction } from '../../recurring/RecurringTransactionModel';
import { buildPaydayForecast, dateForDay, projectCash } from '../paydayForecast';
import { assessAffordability, buildOptionEvents } from '../affordability';
import { buildAnnualMonths } from '../annualReview';
import type { FinanceSettings } from '../FinanceSettings';

const settings: FinanceSettings = {
	paydayDay: 24,
	minimumBuffer: 500,
	monthlySavings: 300,
	spendableSavingsAccountIds: [],
	staleAfterDays: 7,
};

const accounts: Account[] = [
	{ id: 'bank', name: 'Bank', type: 'debit', balance: 2000, currency: 'ZAR', lastConfirmedAt: new Date(2028, 1, 20) },
	{ id: 'savings', name: 'Savings', type: 'savings', balance: 500, currency: 'ZAR' },
	{ id: 'card', name: 'Card', type: 'credit', balance: -600, creditLimit: 5000, currency: 'ZAR' },
];

const recurring: RecurringTransaction[] = [{
	id: 'rent', title: 'Rent', amount: 800, type: 'expense', category: 'housing',
	mode: 'scheduled', frequency: 'monthly', expectedDate: 23,
}];

const budgetProgress: BudgetProgress[] = [{
	budget: { id: 'housing-budget', userId: 'u', categoryId: 'housing', amount: 1000,
		period: 'monthly', month: '2028-02', startDate: '2028-02-01', endDate: '2028-02-29',
		lifecycleStatus: 'published' },
	remaining: 1000, spent: 0, usedPercentage: 0, status: 'active',
} as BudgetProgress];

describe('cash forecasting', () => {
	it('keeps credit out of cash and reserves a budgeted bill only once', () => {
		const result = buildPaydayForecast({ accounts, transactions: [], recurring,
			plannedExpenses: [], budgetProgress, settings, today: new Date(2028, 1, 20, 12) });
		expect(result.liquidCash).toBe(2000);
		expect(result.creditCapacity).toBe(4400);
		expect(result.projection?.events.map((event) => event.amount).sort((a, b) => a - b)).toEqual([-800, -300, -200]);
		expect(result.projection?.safeToSpend).toBe(200);
	});

	it('treats a transfer to savings as fulfilment of the target', () => {
		const transaction: Transaction = {
			id: 'transfer-in', accountId: 'savings', title: 'Save', amount: 100,
			type: 'transfer', transferDirection: 'in', category: 'transfer', date: new Date(2028, 1, 19),
		};
		const result = buildPaydayForecast({ accounts, transactions: [transaction], recurring: [],
			plannedExpenses: [], budgetProgress: [], settings, today: new Date(2028, 1, 20, 12) });
		expect(result.projection?.events).toEqual([expect.objectContaining({ source: 'savings', amount: -200 })]);
	});

	it('uses an explicit recurring link to avoid reserving a planned bill twice', () => {
		const result = buildPaydayForecast({ accounts, transactions: [], recurring,
			plannedExpenses: [{ id: 'planned-rent', userId: 'u', title: 'Rent', amount: 800,
				category: 'housing', status: 'planned', coveredByRecurringId: 'rent',
				expectedDate: new Date(2028, 1, 23, 12) }], budgetProgress: [],
			settings: { ...settings, monthlySavings: 0 }, today: new Date(2028, 1, 20, 12) });
		expect(result.projection?.events.filter((event) => event.source === 'planned')).toHaveLength(0);
		expect(result.projection?.events.filter((event) => event.source === 'recurring')).toHaveLength(1);
	});

	it('clamps the 31st to month end including leap years', () => {
		expect(dateForDay(2028, 1, 31).getDate()).toBe(29);
		expect(dateForDay(2027, 1, 31).getDate()).toBe(28);
		expect(dateForDay(2028, 2, 31).getDate()).toBe(31);
	});

	it('sums cents and isolates a considered option from the baseline', () => {
		const today = new Date(2028, 0, 1, 12);
		const horizon = new Date(2029, 0, 1, 12);
		const baselineEvents = [{ id: 'salary', date: '2028-01-24', title: 'Salary', amount: 0.2,
			source: 'recurring' as const }];
		const baseline = projectCash(0.1, baselineEvents, 0, '2028-01-01');
		expect(baseline.endingCash).toBe(0.3);
		const option = { title: 'Membership', minimumCost: 100, expectedCost: 200,
			maximumCost: 300, setupCost: 0, cadence: 'monthly' as const, startDate: '2028-01-31' };
		const result = assessAffordability(1000, baselineEvents, option, 100, today, horizon);
		expect(result.baseline.endingCash).toBe(1000.2);
		expect(result.minimum.endingCash).toBeGreaterThan(result.expected.endingCash);
		expect(result.expected.endingCash).toBeGreaterThan(result.maximum.endingCash);
		expect(baselineEvents).toHaveLength(1);
		expect(buildOptionEvents(option, 200, new Date(2028, 3, 30, 12))
			.filter((event) => event.source === 'scenario').map((event) => event.date))
			.toEqual(['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30']);
	});

	it('annual monthly totals reconcile with the shared projection', () => {
		const events = [
			{ id: 'pay', date: '2028-01-24', title: 'Pay', amount: 100.2, source: 'recurring' as const },
			{ id: 'rent', date: '2028-02-01', title: 'Rent', amount: -60.1, source: 'recurring' as const },
			{ id: 'save', date: '2028-02-24', title: 'Save', amount: -10.05, source: 'savings' as const },
		];
		const end = '2028-12-31';
		const months = buildAnnualMonths(5, events, '2028-01-01', end);
		expect(months).toHaveLength(12);
		expect(months.at(-1)?.endingCash).toBe(projectCash(5, events, 0, '2028-01-01').endingCash);
		expect(months[1].savings).toBe(10.05);
	});
});
