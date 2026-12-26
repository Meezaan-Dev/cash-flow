import { useEffect, useState } from 'react';
import { usePaydayForecast } from '@/domains/planning/hooks/usePaydayForecast';
import { Button } from '@/components/app/ui/button';
import { Input } from '@/components/app/ui/input';
import { Label } from '@/components/app/ui/label';
import { SensitiveValue } from '@/app/privacy/SensitiveValue';
import { formatCurrency } from '@/utils/formatCurrency';
import { parseDbDateOrNull, toLocalDateKey } from '@cash-flow/shared/utils/date';
import type { FinanceSettings } from '@cash-flow/shared/finance/FinanceSettings';
import SavingsGoalsSection from './SavingsGoalsSection';

const PaydayPlanTab = () => {
	const { forecast, settings, saveSettings, loading, error, accounts } = usePaydayForecast();
	const [draft, setDraft] = useState({ paydayDay: '', minimumBuffer: '', monthlySavings: '',
		spendableSavingsAccountIds: [] as string[] });
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState('');
	const [saved, setSaved] = useState(false);
	useEffect(() => {
		setDraft({
			paydayDay: settings.paydayDay?.toString() ?? '',
			minimumBuffer: settings.minimumBuffer?.toString() ?? '',
			monthlySavings: settings.monthlySavings?.toString() ?? '',
			spendableSavingsAccountIds: settings.spendableSavingsAccountIds,
		});
	}, [settings]);
	const save = async () => {
		setSaveError('');
		setSaved(false);
		setSaving(true);
		try {
			const next: FinanceSettings = {
				paydayDay: Number(draft.paydayDay),
				minimumBuffer: Number(draft.minimumBuffer),
				monthlySavings: Number(draft.monthlySavings),
				spendableSavingsAccountIds: draft.spendableSavingsAccountIds,
				staleAfterDays: settings.staleAfterDays,
			};
			if (!draft.paydayDay || !draft.minimumBuffer || !draft.monthlySavings) {
				throw new Error('Enter your payday, buffer, and monthly savings target. Use 0 where appropriate.');
			}
			await saveSettings(next);
			setSaved(true);
		} catch (caught) {
			setSaveError(caught instanceof Error ? caught.message : 'Could not save the plan.');
		} finally {
			setSaving(false);
		}
	};
	const projection = forecast.projection;
	return <div className="space-y-6">
		<section className="rounded-3xl border bg-card p-5">
			<h2 className="text-lg font-semibold">Your payday cycle</h2>
			<p className="mt-1 text-sm text-muted-foreground">These preferences guide estimates. Recorded transactions remain unchanged.</p>
			<div className="mt-5 grid gap-4 sm:grid-cols-3">
				<div><Label htmlFor="payday-day">Payday day of month</Label><Input id="payday-day" type="number" min="1" max="31" value={draft.paydayDay} onChange={(event) => setDraft({ ...draft, paydayDay: event.target.value })} /></div>
				<div><Label htmlFor="minimum-buffer">Minimum cash buffer</Label><Input id="minimum-buffer" type="number" min="0" step="0.01" value={draft.minimumBuffer} onChange={(event) => setDraft({ ...draft, minimumBuffer: event.target.value })} /></div>
				<div><Label htmlFor="monthly-savings">Monthly savings target</Label><Input id="monthly-savings" type="number" min="0" step="0.01" value={draft.monthlySavings} onChange={(event) => setDraft({ ...draft, monthlySavings: event.target.value })} /></div>
			</div>
			{accounts.some((account) => account.type === 'savings') && <fieldset className="mt-5">
				<legend className="text-sm font-medium">Savings accounts you can spend from</legend>
				<p className="text-xs text-muted-foreground">Savings are excluded from liquid cash unless selected here.</p>
				<div className="mt-2 flex flex-wrap gap-4">{accounts.filter((account) => account.type === 'savings' && account.id).map((account) =>
					<label key={account.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.spendableSavingsAccountIds.includes(account.id!)} onChange={(event) => setDraft((current) => ({ ...current, spendableSavingsAccountIds: event.target.checked ? [...current.spendableSavingsAccountIds, account.id!] : current.spendableSavingsAccountIds.filter((id) => id !== account.id) }))} />{account.name}</label>)}</div>
			</fieldset>}
			<div className="mt-5 flex items-center gap-3"><Button onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save payday plan'}</Button>{saved && <span role="status" className="text-sm text-emerald-700">Saved</span>}</div>
			{saveError && <p role="alert" className="mt-3 text-sm text-destructive">{saveError}</p>}
		</section>
		{error && <p role="alert" className="rounded-xl border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
		{error ? null : loading ? <p aria-busy="true">Calculating your position…</p> : !forecast.configured ?
			<p className="rounded-xl border border-dashed p-5 text-sm">Set your payday, buffer, and savings target to see an estimate.</p> :
			<section className="space-y-4 rounded-3xl border bg-card p-5">
				<h2 className="text-lg font-semibold">Before your next payday · {forecast.nextPayday}</h2>
				<div className="grid gap-3 sm:grid-cols-3">
					{([['Liquid cash', forecast.liquidCash], ['Lowest projected cash', projection?.lowestCash ?? 0], ['Estimated safe to spend', projection?.safeToSpend ?? 0]] as const).map(([label, value]) =>
						<div key={label} className="rounded-xl bg-muted/40 p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold"><SensitiveValue widthClassName="w-24">{formatCurrency(value)}</SensitiveValue></p></div>)}</div>
				<p className="text-sm text-muted-foreground">Safe to spend uses the lowest projected cash before payday, after your {formatCurrency(settings.minimumBuffer ?? 0)} buffer. Credit capacity is separate: <SensitiveValue widthClassName="w-20">{formatCurrency(forecast.creditCapacity)}</SensitiveValue>.</p>
				{forecast.warnings.map((warning) => <p key={warning} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">{warning}</p>)}
				<div><h3 className="font-medium">What this estimate includes</h3><ul className="mt-2 divide-y text-sm">{projection?.events.length ? projection.events.map((event) =>
					<li key={event.id} className="flex justify-between gap-3 py-2"><span>{event.title} <span className="text-muted-foreground">· {event.date} · {event.source}</span></span><SensitiveValue widthClassName="w-20">{formatCurrency(event.amount)}</SensitiveValue></li>) : <li className="py-2 text-muted-foreground">No upcoming items have been entered.</li>}</ul></div>
				<div><h3 className="font-medium">Balance freshness</h3><ul className="mt-2 space-y-1 text-sm text-muted-foreground">{accounts.filter((account) => account.type === 'debit' || account.type === 'cash' || settings.spendableSavingsAccountIds.includes(account.id ?? '')).map((account) => {
					const date = parseDbDateOrNull(account.lastConfirmedAt);
					return <li key={account.id}>{account.name}: {date ? `confirmed ${toLocalDateKey(date)}` : 'not yet confirmed'}</li>;
				})}</ul></div>
			</section>}
		<SavingsGoalsSection accounts={accounts} />
	</div>;
};

export default PaydayPlanTab;
