import React, { useEffect, useMemo, useState } from 'react';
import { getAppErrorMessage } from '@cash-flow/shared/errors';
import { FiCalendar, FiDollarSign, FiTarget } from 'react-icons/fi';
import { useBudgetsContext } from '@/domains/budgets/context/BudgetsContext';
import { useCategoriesContext } from '@/domains/categories/context/CategoriesContext';
import { Budget } from '@/types';
import { Button } from '@/components/app/ui/button';
import { Input } from '@/components/app/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/app/ui/select';
import {
	SidePanelClose,
	SidePanelContent,
	SidePanelDescription,
	SidePanelTitle,
} from '@/components/app/ui/side-panel';
import {
	clampBudgetDay,
	getBudgetCycleDateRange,
	getMonthDateRange,
	isDuplicateBudget,
	MAX_BUDGETS,
} from '@/domains/budgets/models/BudgetModel';
import {
	getBudgetScopeHelp,
	getBudgetTitle,
} from '@/domains/budgets/views/budgetDisplay';
import { cn } from '@/lib/utils';
import { useToast } from '@/components/app/ui/use-toast';

interface BudgetFormProps {
	onClose: () => void;
	budget?: Budget;
	defaultMonth: string;
	defaultCategoryId?: string;
	defaultSubCategoryId?: string;
	layout?: 'panel' | 'page';
}

const NO_SUBCATEGORY = '__no_subcategory__';

const FieldError: React.FC<{ children?: string }> = ({ children }) =>
	children ? <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{children}</p> : null;

const BudgetForm: React.FC<BudgetFormProps> = ({
	onClose,
	budget,
	defaultMonth,
	defaultCategoryId = '',
	defaultSubCategoryId,
	layout = 'panel',
}) => {
	const isPageLayout = layout === 'page';
	const { budgets, addBudget, updateBudget } = useBudgetsContext();
	const { toast } = useToast();
	const {
		categories,
		getCategoryLabel,
		getSubcategoryLabel,
	} = useCategoriesContext();
	const [period, setPeriod] = useState<Budget['period']>('monthly');
	const [month, setMonth] = useState(defaultMonth);
	const [cycleDay, setCycleDay] = useState(25);
	const [categoryId, setCategoryId] = useState(defaultCategoryId);
	const [subCategoryId, setSubCategoryId] = useState(defaultSubCategoryId ?? NO_SUBCATEGORY);
	const [amount, setAmount] = useState('');
	const [saving, setSaving] = useState(false);
	const [formError, setFormError] = useState('');
	const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
	const selectedCategory = useMemo(
		() => categories.find((category) => category.value === categoryId),
		[categories, categoryId]
	);
	const previewBudget = {
		categoryId,
		subCategoryId:
			subCategoryId === NO_SUBCATEGORY ? undefined : subCategoryId,
	};
	const previewTitle = categoryId
		? getBudgetTitle(previewBudget, getCategoryLabel, getSubcategoryLabel)
		: 'Choose a category';
	const scopeHelp = categoryId
		? getBudgetScopeHelp(previewBudget, getCategoryLabel)
		: null;

	useEffect(() => {
		const initialPeriod = budget?.period ?? 'monthly';
		const initialMonth = budget?.month ?? defaultMonth;
		setPeriod(initialPeriod);
		setMonth(initialMonth);
		setCycleDay(
			budget?.cycleDay ??
				budget?.startDay ??
				(Number(budget?.startDate.slice(-2)) || 25)
		);
		setCategoryId(budget?.categoryId ?? defaultCategoryId);
		setSubCategoryId(budget?.subCategoryId ?? defaultSubCategoryId ?? NO_SUBCATEGORY);
		setAmount(budget ? String(budget.amount) : '');
		setFormError('');
		setFieldErrors({});
	}, [budget, defaultCategoryId, defaultMonth, defaultSubCategoryId]);

	const handleMonthChange = (value: string) => {
		setMonth(value);
	};

	const handleCategoryChange = (value: string) => {
		setCategoryId(value);
		setSubCategoryId(NO_SUBCATEGORY);
		setFieldErrors((current) => ({ ...current, category: '' }));
	};

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault();
		const numericAmount = Number(amount);
		const finalRange =
			period === 'monthly'
				? getMonthDateRange(month)
				: getBudgetCycleDateRange(
						cycleDay,
						new Date(`${month}-15T12:00:00`)
					);
		const finalSubCategoryId =
			subCategoryId === NO_SUBCATEGORY ? undefined : subCategoryId;
		const nextErrors: Record<string, string> = {};

		if (!budget && budgets.length >= MAX_BUDGETS) {
			setFormError(`You can create up to ${MAX_BUDGETS} budgets.`);
			return;
		}
		if (!categoryId) nextErrors.category = 'Choose a category.';
		if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
			nextErrors.amount = 'Enter an amount greater than zero.';
		}
		if (!finalRange.startDate || !finalRange.endDate) {
			nextErrors.period = 'Choose a start and end date.';
		} else if (finalRange.startDate > finalRange.endDate) {
			nextErrors.period = 'End date must be on or after the start date.';
		}
		if (Object.keys(nextErrors).length > 0) {
			setFieldErrors(nextErrors);
			return;
		}
		if (
			isDuplicateBudget(
				budgets,
				{
					accountId: budget?.accountId,
					categoryId,
					subCategoryId: finalSubCategoryId,
					period,
					cycleDay: period === 'custom' ? clampBudgetDay(cycleDay) : undefined,
					startDate: finalRange.startDate,
					endDate: finalRange.endDate,
				},
				budget?.id
			)
		) {
			setFormError('A budget already exists for this category and period.');
			return;
		}

		setSaving(true);
		setFormError('');
		setFieldErrors({});
		try {
			const data = {
				accountId: budget?.accountId,
				categoryId,
				subCategoryId: finalSubCategoryId,
				amount: numericAmount,
				period,
				month: period === 'monthly' ? month : undefined,
				cycleDay: period === 'custom' ? clampBudgetDay(cycleDay) : undefined,
				startDate: finalRange.startDate,
				endDate: finalRange.endDate,
				lifecycleStatus: budget?.lifecycleStatus ?? ('draft' as const),
			};
			if (budget) {
				await updateBudget(budget.id, data);
			} else {
				await addBudget(data);
			}
			toast({
				title: budget ? 'Budget updated' : 'Budget draft created',
				description: budget
					? `${previewTitle} was updated successfully.`
					: `${previewTitle} is ready for review and publishing.`,
				duration: 3500,
			});
			onClose();
		} catch (saveError) {
			setFormError(getAppErrorMessage(saveError, { operation: 'Save budget' }));
		} finally {
			setSaving(false);
		}
	};

	const sectionClass =
		'rounded-2xl border border-border bg-card p-5 text-card-foreground';
	const inputClass = 'h-11 rounded-xl border-border bg-background';

	const formBody = (
		<form
			onSubmit={handleSubmit}
			className={cn('flex flex-col', !isPageLayout && 'min-h-0 flex-1')}
		>
			<header
				className={cn(
					'border-b border-border bg-muted/30 px-6 py-6',
					!isPageLayout && 'pr-16'
				)}
			>
				<p className="text-xs font-semibold uppercase tracking-wider text-primary">
					{budget ? 'Update budget' : 'New draft'}
				</p>
				{isPageLayout ? (
					<>
						<h2 className="mt-2 text-2xl font-semibold tracking-tight">
							{budget ? 'Edit budget' : 'Create a budget'}
						</h2>
						<p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
							Set the spending goal, amount, and period. New budgets stay in draft
							until published.
						</p>
					</>
				) : (
					<>
						<SidePanelTitle className="mt-2 text-2xl font-semibold tracking-tight">
							{budget ? 'Edit budget' : 'Create a budget'}
						</SidePanelTitle>
						<SidePanelDescription className="mt-1 text-sm text-gray-500 dark:text-gray-400">
							Set the spending goal, amount, and period. New budgets stay in draft
							until published.
						</SidePanelDescription>
					</>
				)}
			</header>

			<div
				className={cn(
					'space-y-4 p-4 sm:p-6',
					isPageLayout ? 'bg-muted/10' : 'min-h-0 flex-1 overflow-y-auto bg-muted/20'
				)}
			>
					{formError && (
						<div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
							{formError}
						</div>
					)}

					<div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
						<div className="flex items-start gap-3">
							<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-background text-primary shadow-sm">
								<FiTarget className="h-5 w-5" />
							</div>
							<div className="min-w-0">
								<p className="text-xs font-medium uppercase tracking-wider text-primary">
									Budget preview
								</p>
								<p className="mt-1 truncate text-xl font-semibold text-gray-950 dark:text-white">
									{previewTitle}
								</p>
								<p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
									{scopeHelp ?? 'Tracks expenses for this specific sub-category'}
								</p>
							</div>
						</div>
					</div>

					<section className={sectionClass}>
						<div className="mb-4 flex items-center gap-3">
							<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
								<FiTarget className="h-4 w-4" />
							</div>
							<div>
								<h2 className="font-semibold">What are you budgeting?</h2>
								<p className="text-xs text-gray-500 dark:text-gray-400">
									Choose a category, then optionally narrow the goal.
								</p>
							</div>
						</div>
						<div className="space-y-4">
							<div>
								<label className="mb-1.5 block text-sm font-medium">Category</label>
								<Select value={categoryId} onValueChange={handleCategoryChange}>
									<SelectTrigger className={inputClass}>
										<SelectValue placeholder="Select a category" />
									</SelectTrigger>
									<SelectContent>
										{categories.map((category) => (
											<SelectItem key={category.id} value={category.value}>
												{category.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<FieldError>{fieldErrors.category}</FieldError>
							</div>

							<div>
								<label className="mb-1.5 block text-sm font-medium">
									Sub-category <span className="font-normal text-gray-400">(optional)</span>
								</label>
								<Select
									value={subCategoryId}
									onValueChange={setSubCategoryId}
									disabled={!selectedCategory}
								>
									<SelectTrigger className={inputClass}>
										<SelectValue placeholder="No sub-category" />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value={NO_SUBCATEGORY}>No sub-category</SelectItem>
										{selectedCategory?.subcategories.map((subcategory) => (
											<SelectItem key={subcategory.value} value={subcategory.value}>
												{subcategory.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								{scopeHelp && (
									<p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
										{scopeHelp}
									</p>
								)}
							</div>
						</div>
					</section>

					<section className={sectionClass}>
						<div className="mb-4 flex items-center gap-3">
							<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
								<FiDollarSign className="h-4 w-4" />
							</div>
							<div>
								<h2 className="font-semibold">How much?</h2>
								<p className="text-xs text-gray-500 dark:text-gray-400">
									Set the maximum planned spend in ZAR.
								</p>
							</div>
						</div>
						<label htmlFor="budget-amount" className="mb-1.5 block text-sm font-medium">
							Budget amount
						</label>
						<div className="relative">
							<span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">
								R
							</span>
							<Input
								id="budget-amount"
								type="number"
								step="0.01"
								min="0.01"
								value={amount}
								onChange={(event) => {
									setAmount(event.target.value);
									setFieldErrors((current) => ({ ...current, amount: '' }));
								}}
								placeholder="1 500"
								className={cn(inputClass, 'pl-8 text-base')}
								required
							/>
						</div>
						<FieldError>{fieldErrors.amount}</FieldError>
					</section>

					<section className={sectionClass}>
						<div className="mb-4 flex items-center gap-3">
							<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
								<FiCalendar className="h-4 w-4" />
							</div>
							<div>
								<h2 className="font-semibold">For when?</h2>
								<p className="text-xs text-gray-500 dark:text-gray-400">
									Use a calendar month or a recurring monthly cycle.
								</p>
							</div>
						</div>
						<div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
							{(['monthly', 'custom'] as const).map((value) => (
								<button
									key={value}
									type="button"
									onClick={() => setPeriod(value)}
									className={cn(
										'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
										period === value
											? 'bg-background text-foreground shadow-sm'
											: 'text-muted-foreground hover:text-foreground'
									)}
								>
									{value === 'monthly' ? 'Monthly' : 'Budget cycle'}
								</button>
							))}
						</div>

						{period === 'monthly' ? (
							<div>
								<label htmlFor="budget-month" className="mb-1.5 block text-sm font-medium">
									Month
								</label>
								<Input
									id="budget-month"
									type="month"
									value={month}
									onChange={(event) => handleMonthChange(event.target.value)}
									className={inputClass}
									required
								/>
							</div>
						) : (
							<div>
								<div>
									<label htmlFor="budget-cycle-day" className="mb-1.5 block text-sm font-medium">
										Renewal day
									</label>
									<Input
										id="budget-cycle-day"
										type="number"
										min={1}
										max={31}
										value={cycleDay}
										onChange={(event) =>
											setCycleDay(clampBudgetDay(Number(event.target.value)))
										}
										className={cn(inputClass, 'sm:max-w-40')}
										required
									/>
								</div>
								<p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
									Renews monthly on day {cycleDay}. A day 25 cycle runs from
									25 May up to, but not including, 25 June.
								</p>
							</div>
						)}
						<FieldError>{fieldErrors.period}</FieldError>
					</section>
				</div>

			<footer className="flex gap-3 border-t border-border bg-background px-4 py-4 sm:px-6">
				{isPageLayout ? (
					<Button
						type="button"
						variant="outline"
						className="h-11 flex-1 rounded-xl"
						onClick={onClose}
					>
						Cancel
					</Button>
				) : (
					<SidePanelClose asChild>
						<Button type="button" variant="outline" className="h-11 flex-1 rounded-xl">
							Cancel
						</Button>
					</SidePanelClose>
				)}
				<Button type="submit" className="h-11 flex-[1.4] rounded-xl" disabled={saving}>
					{saving ? 'Saving...' : budget ? 'Update budget' : 'Save draft'}
				</Button>
			</footer>
		</form>
	);

	if (isPageLayout) {
		return (
			<div className="rounded-2xl border border-border bg-card text-card-foreground">
				{formBody}
			</div>
		);
	}

	return <SidePanelContent>{formBody}</SidePanelContent>;
};

export default BudgetForm;
