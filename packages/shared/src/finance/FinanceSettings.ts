export interface FinanceSettings {
	paydayDay?: number;
	minimumBuffer?: number;
	monthlySavings?: number;
	spendableSavingsAccountIds: string[];
	staleAfterDays: number;
}

export const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
	spendableSavingsAccountIds: [],
	staleAfterDays: 7,
};

export const normalizeFinanceSettings = (data?: Partial<FinanceSettings>): FinanceSettings => ({
	paydayDay: data?.paydayDay,
	minimumBuffer: data?.minimumBuffer,
	monthlySavings: data?.monthlySavings,
	spendableSavingsAccountIds: Array.isArray(data?.spendableSavingsAccountIds)
		? data.spendableSavingsAccountIds.filter((id): id is string => typeof id === 'string')
		: [],
	staleAfterDays: data?.staleAfterDays ?? 7,
});
