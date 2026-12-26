import { useState } from 'react';
import { usePaydayForecast } from '@/domains/planning/hooks/usePaydayForecast';
import { useTransactionsContext } from '@/domains/transactions/context/TransactionsContext';
import { usePlanningContext } from '@/domains/planning/context/PlanningContext';
import { useBudgetsContext } from '@/domains/budgets/context/BudgetsContext';
import { calculateBudgetProgress } from '@/domains/budgets/models/BudgetModel';
import { assessAffordability, buildLongHorizonEvents, getForecastStartingCash,
	type AffordabilityOption, type AffordabilityResult } from '@cash-flow/shared/finance/affordability';
import { parseLocalDateKey, toLocalDateKey } from '@cash-flow/shared/utils/date';
import { formatCurrency } from '@/utils/formatCurrency';
import { SensitiveValue } from '@/app/privacy/SensitiveValue';
import { Button } from '@/components/app/ui/button';
import { Input } from '@/components/app/ui/input';
import { Label } from '@/components/app/ui/label';

const statusLabels: Record<AffordabilityResult['status'], string> = {
	comfortable: 'Comfortable under these assumptions',
	'technically-affordable': 'Technically affordable, below your preferred buffer',
	'with-adjustments': 'Affordable with the adjustment you entered',
	defer: 'More comfortable if deferred',
	unsustainable: 'Unsustainable under these assumptions',
};

const AffordabilityTab = () => {
	const { settings, accounts, forecast, loading, error } = usePaydayForecast();
	const { transactions, recurringTransactions } = useTransactionsContext();
	const { plannedExpenses } = usePlanningContext();
	const { budgets } = useBudgetsContext();
	const [title, setTitle] = useState('');
	const [minimumCost, setMinimumCost] = useState('');
	const [expectedCost, setExpectedCost] = useState('');
	const [maximumCost, setMaximumCost] = useState('');
	const [setupCost, setSetupCost] = useState('0');
	const [cadence, setCadence] = useState<'once' | 'monthly'>('monthly');
	const [startDate, setStartDate] = useState(() => toLocalDateKey(new Date()));
	const [endDate, setEndDate] = useState('');
	const [monthlyAdjustment, setMonthlyAdjustment] = useState('0');
	const [result, setResult] = useState<AffordabilityResult | null>(null);
	const [formError, setFormError] = useState('');

	const compare = () => {
		setFormError('');
		setResult(null);
		const amounts = [minimumCost, expectedCost, maximumCost, setupCost, monthlyAdjustment].map(Number);
		if (!title.trim() || !startDate || !minimumCost || !expectedCost || !maximumCost ||
			amounts.some((amount) => !Number.isFinite(amount) || amount < 0 ||
				Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) ||
			amounts[0] > amounts[1] || amounts[1] > amounts[2] ||
			!parseLocalDateKey(startDate) || (endDate && (!parseLocalDateKey(endDate) || endDate < startDate))) {
			setFormError('Enter a name, valid dates, and cent-accurate minimum ≤ expected ≤ maximum costs.');
			return;
		}
		const now = new Date();
		const horizonEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate(), 12);
		const budgetProgress = budgets.filter((budget) => budget.lifecycleStatus === 'published')
			.map((budget) => calculateBudgetProgress(budget, transactions, now));
		const baseline = buildLongHorizonEvents({ accounts, transactions, recurring: recurringTransactions,
			plannedExpenses, budgetProgress, settings, today: now, endDate: horizonEnd });
		const option: AffordabilityOption = {
			title: title.trim(), minimumCost: amounts[0], expectedCost: amounts[1], maximumCost: amounts[2],
			setupCost: amounts[3], cadence, startDate, endDate: endDate || undefined,
			monthlyAdjustment: amounts[4],
		};
		setResult(assessAffordability(getForecastStartingCash(accounts, settings), baseline,
			option, settings.minimumBuffer ?? 0, now, horizonEnd));
	};

	return <div className="space-y-6">
		<section className="rounded-3xl border bg-card p-5">
			<h2 className="text-lg font-semibold">Assess a financial decision</h2>
			<p className="mt-1 text-sm text-muted-foreground">Compare a considered purchase or commitment against your current plan. This sandbox does not create transactions.</p>
			{!forecast.configured && <p className="mt-4 rounded-xl border border-amber-300 p-3 text-sm">Set your payday, savings target, and buffer in the Payday tab first.</p>}
			{error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
			<div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				<div><Label htmlFor="decision-name">Decision</Label><Input id="decision-name" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Fitness membership" /></div>
				<div><Label htmlFor="decision-cadence">Cost frequency</Label><select id="decision-cadence" className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={cadence} onChange={(event) => setCadence(event.target.value as 'once' | 'monthly')}><option value="monthly">Monthly</option><option value="once">Once-off</option></select></div>
				<div><Label htmlFor="decision-start">Start date</Label><Input id="decision-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></div>
				<div><Label htmlFor="decision-min">Minimum cost</Label><Input id="decision-min" type="number" min="0" step="0.01" value={minimumCost} onChange={(event) => setMinimumCost(event.target.value)} /></div>
				<div><Label htmlFor="decision-expected">Expected cost</Label><Input id="decision-expected" type="number" min="0" step="0.01" value={expectedCost} onChange={(event) => setExpectedCost(event.target.value)} /></div>
				<div><Label htmlFor="decision-max">Maximum cost</Label><Input id="decision-max" type="number" min="0" step="0.01" value={maximumCost} onChange={(event) => setMaximumCost(event.target.value)} /></div>
				<div><Label htmlFor="decision-setup">Once-off setup fee</Label><Input id="decision-setup" type="number" min="0" step="0.01" value={setupCost} onChange={(event) => setSetupCost(event.target.value)} /></div>
				<div><Label htmlFor="decision-end">End date (optional)</Label><Input id="decision-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></div>
				<div><Label htmlFor="decision-adjustment">Monthly adjustment you would make (optional)</Label><Input id="decision-adjustment" type="number" min="0" step="0.01" value={monthlyAdjustment} onChange={(event) => setMonthlyAdjustment(event.target.value)} /></div>
			</div>
			<Button className="mt-5" onClick={compare} disabled={loading || !forecast.configured || Boolean(error)}>Compare with my plan</Button>
			{formError && <p role="alert" className="mt-3 text-sm text-destructive">{formError}</p>}
		</section>
		{result && !error && <section className="space-y-4 rounded-3xl border bg-card p-5" aria-live="polite">
			<h2 className="text-lg font-semibold">{statusLabels[result.status]}</h2>
			{result.firstComfortableDate && <p className="text-sm">First more comfortable start tested: {result.firstComfortableDate}.</p>}
			<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Case</th><th className="p-2">Lowest cash</th><th className="p-2">End cash</th><th className="p-2">Change from baseline</th></tr></thead><tbody>{([
				['Current plan', result.baseline], ['Minimum cost', result.minimum], ['Expected cost', result.expected], ['Maximum cost', result.maximum],
			] as const).map(([label, projection]) => <tr key={label} className="border-t"><th className="p-2 font-medium">{label}</th><td className="p-2"><SensitiveValue widthClassName="w-20">{formatCurrency(projection.lowestCash)}</SensitiveValue></td><td className="p-2"><SensitiveValue widthClassName="w-20">{formatCurrency(projection.endingCash)}</SensitiveValue></td><td className="p-2"><SensitiveValue widthClassName="w-20">{formatCurrency(projection.endingCash - result.baseline.endingCash)}</SensitiveValue></td></tr>)}</tbody></table></div>
			<p className="text-sm">Estimated cost in this 12-month view: <SensitiveValue widthClassName="w-20">{formatCurrency(result.annualCost)}</SensitiveValue>. Minimum balance date in the expected case: {result.expected.lowestDate}.</p>
			{forecast.warnings.map((warning) => <p key={warning} className="text-sm text-amber-700">{warning}</p>)}
			<ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">{result.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul>
		</section>}
	</div>;
};

export default AffordabilityTab;
