import { useMemo } from 'react';
import { useAccountsContext } from '@/domains/accounts/context/AccountsContext';
import { useTransactionsContext } from '@/domains/transactions/context/TransactionsContext';
import { usePlanningContext } from '@/domains/planning/context/PlanningContext';
import { useBudgetsContext } from '@/domains/budgets/context/BudgetsContext';
import { budgetOverlapsMonth, calculateBudgetProgress } from '@/domains/budgets/models/BudgetModel';
import { useFinanceSettings } from '@cash-flow/shared/hooks/useFinanceSettings';
import { buildPaydayForecast } from '@cash-flow/shared/finance/paydayForecast';
import { toLocalMonthKey } from '@cash-flow/shared/utils/date';

export const usePaydayForecast = () => {
	const { accounts, loading: accountsLoading, error: accountsError } = useAccountsContext();
	const { transactions, recurringTransactions, loading: transactionsLoading,
		recurringTransactionsLoading, recurringTransactionsError, hasMoreTransactions,
		error: transactionsError } = useTransactionsContext();
	const { plannedExpenses, loading: planningLoading, error: planningError } = usePlanningContext();
	const { budgets, loading: budgetsLoading, error: budgetsError } = useBudgetsContext();
	const financeSettings = useFinanceSettings();
	const now = new Date();
	const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
	const forecast = useMemo(() => {
		const today = new Date();
		const currentMonth = toLocalMonthKey(today);
		const budgetProgress = budgets
			.filter((budget) => budget.lifecycleStatus === 'published' && budgetOverlapsMonth(budget, currentMonth))
			.map((budget) => calculateBudgetProgress(budget, transactions, today));
		return buildPaydayForecast({
			accounts, transactions, recurring: recurringTransactions, plannedExpenses,
			budgetProgress, settings: financeSettings.settings, today,
			transactionsComplete: !hasMoreTransactions,
		});
	// Refresh when the component remounts or its source data changes.
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [accounts, transactions, recurringTransactions, plannedExpenses, budgets,
		financeSettings.settings, hasMoreTransactions, todayKey]);
	return {
		forecast,
		settings: financeSettings.settings,
		saveSettings: financeSettings.saveSettings,
		loading: accountsLoading || transactionsLoading || recurringTransactionsLoading ||
			planningLoading || budgetsLoading || financeSettings.loading,
		error: accountsError || transactionsError || recurringTransactionsError ||
			planningError || budgetsError || financeSettings.error,
		accounts,
	};
};
