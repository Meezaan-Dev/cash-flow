import { useState } from 'react';
import type { Account } from '@cash-flow/shared/types';
import { useSavingsGoals } from '@cash-flow/shared/hooks/useSavingsGoals';
import { totalGoalAllocation, type SavingsGoal } from '@cash-flow/shared/finance/SavingsGoal';
import { formatCurrency } from '@/utils/formatCurrency';
import { SensitiveValue } from '@/app/privacy/SensitiveValue';
import { Button } from '@/components/app/ui/button';
import { Input } from '@/components/app/ui/input';
import { Label } from '@/components/app/ui/label';

const SavingsGoalsSection = ({ accounts }: { accounts: Account[] }) => {
	const { goals, loading, error, addGoal, updateGoal, deleteGoal } = useSavingsGoals();
	const savingsAccounts = accounts.filter((account) => account.type === 'savings' && account.id);
	const [editing, setEditing] = useState<string | null>(null);
	const [name, setName] = useState('');
	const [accountId, setAccountId] = useState('');
	const [target, setTarget] = useState('');
	const [allocated, setAllocated] = useState('0');
	const [targetDate, setTargetDate] = useState('');
	const [formError, setFormError] = useState('');
	const [saving, setSaving] = useState(false);
	const beginEdit = (goal: SavingsGoal) => {
		setEditing(goal.id);
		setName(goal.name);
		setAccountId(goal.accountId);
		setTarget(String(goal.targetAmount));
		setAllocated(String(goal.allocatedAmount));
		setTargetDate(goal.targetDate ?? '');
		setFormError('');
	};
	const save = async () => {
		setFormError('');
		const account = savingsAccounts.find((item) => item.id === accountId);
		const input = { name, accountId, targetAmount: Number(target), allocatedAmount: Number(allocated),
			targetDate: targetDate || undefined };
		if (!account) return setFormError('Choose a savings account.');
		const otherAllocation = totalGoalAllocation(goals.filter((goal) => goal.id !== editing), accountId);
		if (otherAllocation + input.allocatedAmount > Math.max(0, account.balance) + 0.000001) {
			return setFormError('Goal allocations exceed this account’s current balance.');
		}
		setSaving(true);
		try {
			if (editing) await updateGoal(editing, input);
			else await addGoal(input);
			setEditing(null);
			setName('');
			setTarget('');
			setAllocated('0');
			setTargetDate('');
		} catch (caught) {
			setFormError(caught instanceof Error ? caught.message : 'Could not save goal.');
		} finally {
			setSaving(false);
		}
	};
	return <section className="space-y-4 rounded-3xl border bg-card p-5">
		<div><h2 className="text-lg font-semibold">Savings goals</h2><p className="text-sm text-muted-foreground">Earmark money already in a savings account. Goals do not increase your account balance or net worth.</p></div>
		{loading && <p className="text-sm">Loading goals…</p>}
		{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
		{!loading && !error && goals.length > 0 && <ul className="divide-y text-sm">{goals.map((goal) => {
			const account = savingsAccounts.find((item) => item.id === goal.accountId);
			return <li key={goal.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
				<div><p className="font-medium">{goal.name}</p><p className="text-muted-foreground">{account?.name ?? 'Missing savings account'} · <SensitiveValue widthClassName="w-16">{formatCurrency(goal.allocatedAmount)}</SensitiveValue> of <SensitiveValue widthClassName="w-16">{formatCurrency(goal.targetAmount)}</SensitiveValue>{goal.targetDate ? ` · target ${goal.targetDate}` : ''}</p></div>
				<div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => beginEdit(goal)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => void deleteGoal(goal.id).catch(() => setFormError('Could not delete goal.'))}>Delete</Button></div>
			</li>;
		})}</ul>}
		{savingsAccounts.map((account) => {
			const allocatedTotal = totalGoalAllocation(goals, account.id!);
			return <p key={account.id} className="text-xs text-muted-foreground">{account.name}: <SensitiveValue widthClassName="w-16">{formatCurrency(allocatedTotal)}</SensitiveValue> allocated of <SensitiveValue widthClassName="w-16">{formatCurrency(account.balance)}</SensitiveValue>{allocatedTotal > account.balance ? ' · allocation exceeds current balance' : ''}</p>;
		})}
		{savingsAccounts.length ? <div className="grid gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-3">
			<div><Label htmlFor="goal-name">Goal</Label><Input id="goal-name" value={name} onChange={(event) => setName(event.target.value)} /></div>
			<div><Label htmlFor="goal-account">Savings account</Label><select id="goal-account" className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={accountId} onChange={(event) => setAccountId(event.target.value)}><option value="">Choose account</option>{savingsAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></div>
			<div><Label htmlFor="goal-target">Target amount</Label><Input id="goal-target" type="number" min="0.01" step="0.01" value={target} onChange={(event) => setTarget(event.target.value)} /></div>
			<div><Label htmlFor="goal-allocated">Already allocated</Label><Input id="goal-allocated" type="number" min="0" step="0.01" value={allocated} onChange={(event) => setAllocated(event.target.value)} /></div>
			<div><Label htmlFor="goal-date">Target date (optional)</Label><Input id="goal-date" type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /></div>
			<div className="flex items-end"><Button onClick={() => void save()} disabled={saving}>{editing ? 'Update goal' : 'Add goal'}</Button></div>
		</div> : <p className="text-sm text-muted-foreground">Add a savings account to set a goal.</p>}
		{formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
	</section>;
};

export default SavingsGoalsSection;
