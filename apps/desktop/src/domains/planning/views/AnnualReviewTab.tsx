import { useMemo } from 'react';
import { usePaydayForecast } from '@/domains/planning/hooks/usePaydayForecast';
import { useTransactionsContext } from '@/domains/transactions/context/TransactionsContext';
import { usePlanningContext } from '@/domains/planning/context/PlanningContext';
import { useBudgetsContext } from '@/domains/budgets/context/BudgetsContext';
import { calculateBudgetProgress } from '@/domains/budgets/models/BudgetModel';
import { buildLongHorizonEvents, getForecastStartingCash } from '@cash-flow/shared/finance/affordability';
import { buildAnnualMonths } from '@cash-flow/shared/finance/annualReview';
import { toLocalDateKey } from '@cash-flow/shared/utils/date';
import { formatCurrency } from '@/utils/formatCurrency';
import { SensitiveValue } from '@/app/privacy/SensitiveValue';
import { IRREGULAR_COST_PROMPTS, usePlanningPrompts, type PromptDecision } from '@cash-flow/shared/hooks/usePlanningPrompts';
import { useState } from 'react';

const AnnualReviewTab = () => {
	const { settings, accounts, forecast, loading, error } = usePaydayForecast();
	const { transactions, recurringTransactions } = useTransactionsContext();
	const { plannedExpenses } = usePlanningContext();
	const { budgets } = useBudgetsContext();
	const prompts = usePlanningPrompts();
	const [promptError, setPromptError] = useState('');
	const rows = useMemo(() => {
		if (!forecast.configured || loading || error) return [];
		const today = new Date();
		const horizonEnd = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate() - 1, 12);
		const budgetProgress = budgets.filter((budget) => budget.lifecycleStatus === 'published')
			.map((budget) => calculateBudgetProgress(budget, transactions, today));
		const events = buildLongHorizonEvents({ accounts, transactions, recurring: recurringTransactions,
			plannedExpenses, budgetProgress, settings, today, endDate: horizonEnd });
		return buildAnnualMonths(getForecastStartingCash(accounts, settings), events,
			toLocalDateKey(today), toLocalDateKey(horizonEnd));
	}, [accounts, budgets, error, forecast.configured, loading, plannedExpenses, recurringTransactions, settings, transactions]);
	return <section className="space-y-4 rounded-3xl border bg-card p-5">
		<h2 className="text-lg font-semibold">Annual plan</h2>
		<p className="text-sm text-muted-foreground">Twelve months derived from your recurring entries, dated published budgets, planned items, and savings target. Add budgets for future periods you want included. Recorded transactions remain the source of current balances.</p>
		{loading && <p>Loading annual estimate…</p>}
		{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
		{!forecast.configured && !loading && !error && <p className="text-sm">Set up your payday plan first.</p>}
		{rows.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Month</th><th className="p-2">Expected income</th><th className="p-2">Commitments and allowances</th><th className="p-2">Savings target</th><th className="p-2">Ending liquid cash</th></tr></thead><tbody>{rows.map((row) => <tr key={row.month} className="border-t"><th className="p-2 font-medium">{row.month}</th>{([row.income, row.commitments, row.savings, row.endingCash] as const).map((amount, index) => <td key={index} className="p-2"><SensitiveValue widthClassName="w-20">{formatCurrency(amount)}</SensitiveValue></td>)}</tr>)}</tbody></table></div>}
		{rows.length > 0 && forecast.warnings.map((warning) => <p key={warning} className="text-sm text-amber-700">{warning}</p>)}
		<div className="border-t pt-4"><h3 className="font-medium">Possible irregular costs</h3>
			<p className="text-xs text-muted-foreground">Optional reminders. Mark an item irrelevant or deferred to keep your decision; no category is assumed necessary.</p>
			{prompts.error && <p role="alert" className="text-sm text-destructive">{prompts.error}</p>}
			{promptError && <p role="alert" className="text-sm text-destructive">{promptError}</p>}
			{prompts.loading ? <p className="mt-2 text-sm">Loading checklist…</p> :
				<ul className="mt-3 space-y-2">{IRREGULAR_COST_PROMPTS.map((prompt) => <li key={prompt.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{prompt.label}</span><select aria-label={`${prompt.label} status`} className="rounded-md border bg-background px-2 py-1" value={prompts.decisions[prompt.id] ?? ''} onChange={(event) => {
					setPromptError('');
					void prompts.saveDecision(prompt.id, event.target.value as PromptDecision)
						.catch(() => setPromptError('Could not save checklist choice.'));
				}}><option value="" disabled>Choose if relevant</option><option value="applicable">Applicable</option><option value="covered">Already covered</option><option value="deferred">Deferred</option><option value="irrelevant">Irrelevant</option></select></li>)}</ul>}
		</div>
	</section>;
};

export default AnnualReviewTab;
