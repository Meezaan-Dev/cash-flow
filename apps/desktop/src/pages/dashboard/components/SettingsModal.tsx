import React, { useState, useEffect } from 'react';
import { useMainAccountPreference } from '@cash-flow/shared/accounts/mainAccountPreference';
import { getAppErrorMessage } from '@cash-flow/shared/errors';
import {
	FiChevronDown,
	FiChevronRight,
	FiDatabase,
	FiEdit2,
	FiFilter,
	FiPlus,
	FiSettings,
	FiTag,
	FiTrash2,
} from 'react-icons/fi';
import { useTheme } from '@/app/theme/context/ThemeContext';
import { useAuth } from '@/domains/auth/hooks/useAuth';
import { signOut } from 'firebase/auth';
import { auth } from '@/services/firebase';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/app/ui/dialog';
import { Button } from '@/components/app/ui/button';
import { Switch } from '@/components/app/ui/switch';
import { Label } from '@/components/app/ui/label';
import { Input } from '@/components/app/ui/input';
import { useTransactionsContext } from '@/domains/transactions/context/TransactionsContext';
import { useAccountsContext } from '@/domains/accounts/context/AccountsContext';
import { useCategoriesContext } from '@/domains/categories/context/CategoriesContext';
import { useBudgetsContext } from '@/domains/budgets/context/BudgetsContext';
import { usePlanningContext } from '@/domains/planning/context/PlanningContext';
import { useRandomNote } from '@/domains/random/hooks/useRandomNote';
import { useFilterPreferences, FilterPreferences } from '@/shared/filters/context/FilterPreferencesContext';
import { modalShell, navItemActive, navItemInactive } from '@/styles/marketingStyles';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatCurrency';
import TransactionExportDialog from '@/domains/transactions/views/TransactionExportDialog';
import { Transaction } from '@/types';
import { useToast } from '@/components/app/ui/use-toast';
import { usePrivacyMode } from '@/app/privacy/PrivacyModeContext';
import { SensitiveText } from '@/app/privacy/SensitiveValue';
import {
	buildWholeAppExportFiles,
	type ExportFormat,
} from '@/shared/export/appDataExport';
import { downloadExportFiles } from '@/shared/export/downloadExportFiles';
import type { TransactionResetJob } from '@cash-flow/shared/services/api';

interface SettingsModalProps {
	open: boolean;
	onClose: () => void;
	onImport?: (file: File) => Promise<void> | void;
	onExport?: (format: 'csv' | 'json', transactions: Transaction[]) => void;
	initialTab?: 'general' | 'data' | 'filters' | 'categories';
}

const SettingsModal: React.FC<SettingsModalProps> = ({
	open,
	onClose,
	onImport,
	onExport,
	initialTab,
}) => {
	const { toast } = useToast();
	const { isPrivacyMode } = usePrivacyMode();
	const {
		transactions,
		recurringTransactions,
		deleteAllTransactions,
		loadAllTransactions,
	} = useTransactionsContext();
	const { accounts } = useAccountsContext();
	const { budgets } = useBudgetsContext();
	const { plannedExpenses, paymentPlans } = usePlanningContext();
	const { notes: randomNotes } = useRandomNote();
	const { mainAccountId, setMainAccountId } = useMainAccountPreference();
	const {
		categories,
		loading: categoriesLoading,
		addCategory,
		renameCategory,
		deleteCategory,
		addSubcategory,
		renameSubcategory,
		deleteSubcategory,
	} = useCategoriesContext();
	const { theme, setTheme } = useTheme();
	const { prefs, setFilterVisible } = useFilterPreferences();
	const [localTheme, setLocalTheme] = useState(theme);
	const { currentUser } = useAuth();
	const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
	const [deleteAllConfirmOpen, setDeleteAllConfirmOpen] = useState(false);
	const [deleteAllJob, setDeleteAllJob] = useState<TransactionResetJob | null>(null);
	const [exportDialogOpen, setExportDialogOpen] = useState(false);
	const [activeTab, setActiveTab] = useState<'general' | 'data' | 'filters' | 'categories'>(
		initialTab ?? 'general'
	);
	const [newCategoryLabel, setNewCategoryLabel] = useState('');
	const [newSubcategoryLabels, setNewSubcategoryLabels] = useState<Record<string, string>>({});
	const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);
	const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
	const [editingCategoryLabel, setEditingCategoryLabel] = useState('');
	const [editingSubcategory, setEditingSubcategory] = useState<{
		categoryId: string;
		value: string;
	} | null>(null);
	const [editingSubcategoryLabel, setEditingSubcategoryLabel] = useState('');
	const [categoryError, setCategoryError] = useState('');
	const [categoryBusy, setCategoryBusy] = useState(false);
	const selectedMainAccountExists = accounts.some((account) => account.id === mainAccountId);
	const [recurringViewMode, setRecurringViewMode] = useState<'list' | 'calendar'>(() => {
		const stored = window.localStorage.getItem('recurringTransactions.viewMode');
		return stored === 'list' || stored === 'calendar' ? stored : 'list';
	});

	useEffect(() => {
		if (open) {
			const stored = window.localStorage.getItem('recurringTransactions.viewMode');
			if (stored === 'list' || stored === 'calendar') {
				setRecurringViewMode(stored);
			}
		}
	}, [open]);

	useEffect(() => {
		window.localStorage.setItem('recurringTransactions.viewMode', recurringViewMode);
		window.dispatchEvent(new Event('recurring-view-mode-changed'));
	}, [recurringViewMode]);

	useEffect(() => {
		setLocalTheme(theme);
	}, [theme]);

	useEffect(() => {
		if (open) setActiveTab(initialTab ?? 'general');
	}, [open, initialTab]);

	useEffect(() => {
		if (!open) {
			setNewCategoryLabel('');
			setNewSubcategoryLabels({});
			setExpandedCategoryIds([]);
			setEditingCategoryId(null);
			setEditingCategoryLabel('');
			setEditingSubcategory(null);
			setEditingSubcategoryLabel('');
			setCategoryError('');
			setCategoryBusy(false);
		}
	}, [open]);

	const handleApply = () => {
		if (localTheme !== theme) setTheme(localTheme);
		onClose();
	};

	useEffect(() => {
		if (!mainAccountId || selectedMainAccountExists || accounts.length === 0) return;
		setMainAccountId(accounts[0].id ?? '');
	}, [accounts, mainAccountId, selectedMainAccountExists, setMainAccountId]);

	const handleSignOut = async () => {
		setLogoutConfirmOpen(true);
	};

	const confirmLogout = async () => {
		try {
			await signOut(auth);
			localStorage.removeItem('token');
			setLogoutConfirmOpen(false);
			onClose();
		} catch (error) {
			toast({
				title: 'Sign out did not complete',
				description: getAppErrorMessage(error, { operation: 'Sign out' }),
				variant: 'destructive',
			});
		}
	};

	const handleDeleteAllClick = () => {
		setDeleteAllConfirmOpen(true);
	};

	const confirmDeleteAllTransactions = async () => {
		try {
			setDeleteAllJob({
				status: 'running',
				phase: 'transactions',
				deletedTransactions: 0,
				resetAccounts: 0,
			});
			await deleteAllTransactions(setDeleteAllJob);
			setDeleteAllConfirmOpen(false);
			setDeleteAllJob(null);
			onClose();
		} catch (error) {
			toast({
				title: 'Transactions were not deleted',
				description: getAppErrorMessage(error, { operation: 'Delete all transactions' }),
					variant: 'destructive',
				});
				setDeleteAllJob((current) => current ? { ...current, status: 'error' } : current);
			}
		};

	const handleWholeAppExport = async (format: ExportFormat) => {
		await loadAllTransactions();
		const files = buildWholeAppExportFiles(format, {
			accounts,
			transactions,
			budgets,
			categories,
			recurringTransactions,
			plannedExpenses,
			paymentPlans,
			randomNotes,
		});
		downloadExportFiles(files);
		toast({
			title: 'Export successful',
			description:
				format === 'json'
					? 'All available app data exported to JSON.'
					: `${files.length} CSV files downloaded for your app data.`,
		});
	};

	const handleAddCategory = async () => {
		setCategoryError('');
		setCategoryBusy(true);
		try {
			await addCategory(newCategoryLabel);
			setNewCategoryLabel('');
		} catch (error) {
			setCategoryError(
				error instanceof Error
					? error.message
					: 'Unable to add category right now.'
			);
		} finally {
			setCategoryBusy(false);
		}
	};

	const handleAddSubcategory = async (categoryId: string) => {
		const label = newSubcategoryLabels[categoryId] ?? '';
		setCategoryError('');
		setCategoryBusy(true);
		setExpandedCategoryIds((current) =>
			current.includes(categoryId) ? current : [...current, categoryId]
		);
		try {
			await addSubcategory(categoryId, label);
			setNewSubcategoryLabels((current) => ({ ...current, [categoryId]: '' }));
		} catch (error) {
			setCategoryError(
				error instanceof Error
					? error.message
					: 'Unable to add subcategory right now.'
			);
		} finally {
			setCategoryBusy(false);
		}
	};

	const handleStartRename = (id: string, label: string) => {
		setEditingCategoryId(id);
		setEditingCategoryLabel(label);
		setCategoryError('');
	};

	const handleSaveRename = async () => {
		if (!editingCategoryId) return;
		setCategoryError('');
		setCategoryBusy(true);
		try {
			await renameCategory(editingCategoryId, editingCategoryLabel);
			setEditingCategoryId(null);
			setEditingCategoryLabel('');
		} catch (error) {
			setCategoryError(
				error instanceof Error
					? error.message
					: 'Unable to rename category right now.'
			);
		} finally {
			setCategoryBusy(false);
		}
	};

	const handleStartRenameSubcategory = (
		categoryId: string,
		value: string,
		label: string
	) => {
		setEditingSubcategory({ categoryId, value });
		setEditingSubcategoryLabel(label);
		setExpandedCategoryIds((current) =>
			current.includes(categoryId) ? current : [...current, categoryId]
		);
		setCategoryError('');
	};

	const toggleCategoryExpanded = (categoryId: string) => {
		setExpandedCategoryIds((current) =>
			current.includes(categoryId)
				? current.filter((id) => id !== categoryId)
				: [...current, categoryId]
		);
	};

	const handleSaveRenameSubcategory = async () => {
		if (!editingSubcategory) return;
		setCategoryError('');
		setCategoryBusy(true);
		try {
			await renameSubcategory(
				editingSubcategory.categoryId,
				editingSubcategory.value,
				editingSubcategoryLabel
			);
			setEditingSubcategory(null);
			setEditingSubcategoryLabel('');
		} catch (error) {
			setCategoryError(
				error instanceof Error
					? error.message
					: 'Unable to rename subcategory right now.'
			);
		} finally {
			setCategoryBusy(false);
		}
	};

	const handleDeleteCategory = async (id: string) => {
		setCategoryError('');
		setCategoryBusy(true);
		try {
			await deleteCategory(id);
		} catch (error) {
			setCategoryError(
				error instanceof Error
					? error.message
					: 'Unable to delete category right now.'
			);
		} finally {
			setCategoryBusy(false);
		}
	};

	const handleDeleteSubcategory = async (categoryId: string, value: string) => {
		setCategoryError('');
		setCategoryBusy(true);
		try {
			await deleteSubcategory(categoryId, value);
		} catch (error) {
			setCategoryError(
				error instanceof Error
					? error.message
					: 'Unable to delete subcategory right now.'
			);
		} finally {
			setCategoryBusy(false);
		}
	};

	return (
		<>
			<Dialog open={open} onOpenChange={onClose}>
				<DialogContent className={cn('sm:max-w-3xl max-h-modal overflow-hidden flex flex-col', modalShell)}>
					<DialogHeader>
						<DialogTitle>Settings</DialogTitle>
						<DialogDescription>Manage your app preferences and data</DialogDescription>
					</DialogHeader>

					<div className="flex flex-col gap-4 sm:flex-row overflow-y-auto flex-1 min-h-0">
						<div className="w-full sm:w-56">
							<div
								role="tablist"
								aria-label="Settings sections"
								className="flex gap-1 rounded-2xl border border-gray-200 bg-gray-50/40 p-1 dark:border-gray-800 dark:bg-gray-800/20 sm:flex-col"
							>
								<button
									role="tab"
									aria-selected={activeTab === 'general'}
									aria-controls="settings-tab-general"
									onClick={() => setActiveTab('general')}
									className={cn(
										'flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors sm:flex-none sm:justify-start',
										activeTab === 'general' ? navItemActive : navItemInactive
									)}
								>
									<FiSettings className="h-4 w-4" />
									General
								</button>
								<button
									role="tab"
									aria-selected={activeTab === 'data'}
									aria-controls="settings-tab-data"
									onClick={() => setActiveTab('data')}
									className={cn(
										'flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors sm:flex-none sm:justify-start',
										activeTab === 'data' ? navItemActive : navItemInactive
									)}
								>
									<FiDatabase className="h-4 w-4" />
									Data
								</button>
								<button
									role="tab"
									aria-selected={activeTab === 'categories'}
									aria-controls="settings-tab-categories"
									onClick={() => setActiveTab('categories')}
									className={cn(
										'flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors sm:flex-none sm:justify-start',
										activeTab === 'categories' ? navItemActive : navItemInactive
									)}
								>
									<FiTag className="h-4 w-4" />
									Categories
								</button>
								<button
									role="tab"
									aria-selected={activeTab === 'filters'}
									aria-controls="settings-tab-filters"
									onClick={() => setActiveTab('filters')}
									className={cn(
										'flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors sm:flex-none sm:justify-start',
										activeTab === 'filters' ? navItemActive : navItemInactive
									)}
								>
									<FiFilter className="h-4 w-4" />
									Filters
								</button>
							</div>
						</div>

						<div className="flex-1 space-y-4">
							{activeTab === 'general' && (
								<div className="space-y-4" id="settings-tab-general" role="tabpanel">
									<div>
										<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
											General
										</h3>
										<div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
											<div className="flex items-center justify-between">
												<Label
													htmlFor="dark-mode"
													className="cursor-pointer"
												>
													Dark Mode
												</Label>
												<Switch
													id="dark-mode"
													checked={localTheme === 'dark'}
													onCheckedChange={(checked: boolean) =>
														setLocalTheme(checked ? 'dark' : 'light')
													}
												/>
											</div>
											<div className="space-y-2">
												<Label htmlFor="main-account">
													Main account for new transactions
												</Label>
												<select
													id="main-account"
													value={
														selectedMainAccountExists
															? mainAccountId
															: accounts[0]?.id ?? ''
													}
													onChange={(event) =>
														setMainAccountId(event.target.value)
													}
													disabled={accounts.length === 0}
													className="h-10 w-full rounded-md border bg-background px-3 text-sm"
												>
													{accounts.length === 0 ? (
														<option value="">Create an account first</option>
													) : (
														accounts.map((account) => (
															<option key={account.id} value={account.id}>
																{isPrivacyMode
																	? 'Hidden account'
																	: `${account.name} (${formatCurrency(account.balance)})`}
															</option>
														))
													)}
												</select>
												<p className="text-xs text-gray-500 dark:text-gray-400">
													Used as the default account in desktop and mobisite
													transaction capture. You can still pick another account
													per transaction.
												</p>
											</div>
											<div className="space-y-2">
												<Label htmlFor="recurring-view-mode">
													Default recurring view
												</Label>
												<select
													id="recurring-view-mode"
													value={recurringViewMode}
													onChange={(event) =>
														setRecurringViewMode(event.target.value as 'list' | 'calendar')
													}
													className="h-10 w-full rounded-md border bg-background px-3 text-sm"
												>
													<option value="list">List</option>
													<option value="calendar">Calendar</option>
												</select>
												<p className="text-xs text-gray-500 dark:text-gray-400">
													Calendar view is only available on screens wider than 1024px.
												</p>
											</div>
										</div>
									</div>
								</div>
							)}

							{activeTab === 'data' && (
								<div className="space-y-4" id="settings-tab-data" role="tabpanel">
									<div>
										<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
											Data
										</h3>
										<div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
											<div className="space-y-2">
												<p className="text-sm font-medium text-gray-900 dark:text-gray-100">
													Transactions
												</p>
												<p className="text-sm text-gray-500 dark:text-gray-400">
													Import transactions from CSV/JSON. Duplicates are
													automatically skipped.
												</p>
												<div className="flex flex-col gap-2 sm:flex-row">
													<input
														type="file"
														accept=".csv,.json,application/json,text/csv"
														id="settings-import-input"
														className="hidden"
														onChange={async (e) => {
															const file = e.target.files?.[0];
															if (file && onImport) await onImport(file);
															e.currentTarget.value = '';
														}}
													/>
													<Button
														variant="outline"
														size="sm"
														onClick={() =>
															document
																.getElementById('settings-import-input')
																?.click()
														}
														className="w-full sm:w-auto"
													>
														Import
													</Button>
													<Button
														variant="outline"
														size="sm"
														onClick={() => setExportDialogOpen(true)}
														className="w-full sm:w-auto"
													>
														Export transactions
													</Button>
												</div>
											</div>
											<div className="space-y-2 border-t border-gray-100 pt-4 dark:border-gray-800">
												<p className="text-sm font-medium text-gray-900 dark:text-gray-100">
													Full app export
												</p>
												<p className="text-sm text-gray-500 dark:text-gray-400">
													Download accounts, transactions, budgets, planning, categories,
													recurring transactions, and random notes.
												</p>
												<div className="flex flex-col gap-2 sm:flex-row">
													<Button
														variant="outline"
														size="sm"
														onClick={() => handleWholeAppExport('json')}
														className="w-full sm:w-auto"
													>
														Export all JSON
													</Button>
													<Button
														variant="outline"
														size="sm"
														onClick={() => handleWholeAppExport('csv')}
														className="w-full sm:w-auto"
													>
														Export all CSV
													</Button>
												</div>
											</div>
											<p className="text-sm text-gray-500 dark:text-gray-400">
												Delete all transactions from your account. This
												action cannot be undone.
											</p>
											<Button
												variant="outline"
												size="sm"
												onClick={handleDeleteAllClick}
												className="w-full sm:w-auto"
											>
												Delete All Transactions
											</Button>
										</div>
									</div>
								</div>
							)}

							{activeTab === 'filters' && (
								<div className="space-y-6" id="settings-tab-filters" role="tabpanel">
									<p className="text-sm text-gray-500 dark:text-gray-400">
										Choose which filters to show in each section. Hidden filters can always be re-enabled here.
									</p>

									{/* Recurring Transactions */}
									<div>
										<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
											Recurring Transactions
										</h3>
										<div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
											{(
												[
													['account', 'Account filter'],
													['frequency', 'Frequency filter'],
													['category', 'Category filter'],
													['type', 'Type filter (Income / Expense)'],
													['date', 'Expected date filter'],
													['sortBy', 'Sort by'],
												] as [keyof FilterPreferences['recurring'], string][]
											).map(([key, label]) => (
												<div key={key} className="flex items-center justify-between">
													<Label htmlFor={`rec-${key}`} className="cursor-pointer">
														{label}
													</Label>
													<Switch
														id={`rec-${key}`}
														checked={prefs.recurring[key]}
														onCheckedChange={(checked: boolean) =>
															setFilterVisible('recurring', key, checked)
														}
													/>
												</div>
											))}
										</div>
									</div>

									{/* Transaction History (table) */}
									<div>
										<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
											Transaction History
										</h3>
										<div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
											{(
												[
													['search', 'Search bar'],
													['type', 'Type filter (Income / Expense)'],
													['category', 'Category filter'],
													['month', 'Month filter'],
													['dateRange', 'Date range filter'],
												] as [keyof FilterPreferences['transactionsTable'], string][]
											).map(([key, label]) => (
												<div key={key} className="flex items-center justify-between">
													<Label htmlFor={`tt-${key}`} className="cursor-pointer">
														{label}
													</Label>
													<Switch
														id={`tt-${key}`}
														checked={prefs.transactionsTable[key]}
														onCheckedChange={(checked: boolean) =>
															setFilterVisible('transactionsTable', key, checked)
														}
													/>
												</div>
											))}
										</div>
									</div>

									{/* Transaction List */}
									<div>
										<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
											Transaction List
										</h3>
										<div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
											<div className="flex items-center justify-between">
												<Label htmlFor="tl-search" className="cursor-pointer">
													Search bar
												</Label>
												<Switch
													id="tl-search"
													checked={prefs.transactionsList.search}
													onCheckedChange={(checked: boolean) =>
														setFilterVisible('transactionsList', 'search', checked)
													}
												/>
											</div>
										</div>
									</div>

									{/* Reports */}
									<div>
										<h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
											Reports
										</h3>
										<div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
											{(
												[
													['dateRange', 'Date range filter'],
													['summaryCards', 'Summary cards'],
													['incomeExpenseTrend', 'Income vs expenses trend'],
													['categoryBreakdown', 'Spending by category'],
													['subcategoryBreakdown', 'Spending by subcategory'],
													['accountActivity', 'Activity by account'],
													['netWorth', 'Net worth breakdown'],
												] as [keyof FilterPreferences['reports'], string][]
											).map(([key, label]) => (
												<div key={key} className="flex items-center justify-between gap-4">
													<Label htmlFor={`rep-${key}`} className="cursor-pointer">
														{label}
													</Label>
													<Switch
														id={`rep-${key}`}
														checked={prefs.reports[key]}
														onCheckedChange={(checked: boolean) =>
															setFilterVisible('reports', key, checked)
														}
													/>
												</div>
											))}
										</div>
									</div>
								</div>
							)}

							{activeTab === 'categories' && (
								<div className="space-y-4" id="settings-tab-categories" role="tabpanel">
									<p className="text-sm text-gray-500 dark:text-gray-400">
										Manage the categories used by transactions, recurring transactions,
										budgets, and category filters. Changes save immediately.
									</p>

									<div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
										<div className="flex flex-col gap-2 sm:flex-row">
											<Input
												value={newCategoryLabel}
												onChange={(e) => setNewCategoryLabel(e.target.value)}
												placeholder="Add a new category"
												className="flex-1"
											/>
											<Button
												type="button"
												onClick={handleAddCategory}
												disabled={categoryBusy || !newCategoryLabel.trim()}
											>
												<FiPlus className="mr-2 h-4 w-4" />
												Add Category
											</Button>
										</div>

										{categoryError && (
											<div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
												{categoryError}
											</div>
										)}

										{categoriesLoading ? (
											<p className="text-sm text-gray-500 dark:text-gray-400">
												Loading categories...
											</p>
										) : (
											<div className="space-y-2">
												{categories.map((category) => {
													const isEditing = editingCategoryId === category.id;
													const newSubcategoryLabel =
														newSubcategoryLabels[category.id] ?? '';
													const isExpanded = expandedCategoryIds.includes(category.id);

													return (
														<div
															key={category.id}
															className="rounded-lg border p-3"
														>
															<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
																<div className="flex min-w-0 flex-1 items-start gap-2">
																	<Button
																		type="button"
																		size="icon"
																		variant="ghost"
																		onClick={() => toggleCategoryExpanded(category.id)}
																		aria-label={
																			isExpanded
																				? `Hide ${category.label} subcategories`
																				: `Show ${category.label} subcategories`
																		}
																		aria-expanded={isExpanded}
																		className="h-8 w-8 shrink-0"
																	>
																		{isExpanded ? (
																			<FiChevronDown className="h-4 w-4" />
																		) : (
																			<FiChevronRight className="h-4 w-4" />
																		)}
																	</Button>

																	{isEditing ? (
																		<Input
																			value={editingCategoryLabel}
																			onChange={(e) =>
																				setEditingCategoryLabel(e.target.value)
																			}
																			className="flex-1"
																		/>
																	) : (
																		<button
																			type="button"
																			onClick={() => toggleCategoryExpanded(category.id)}
																			className="min-w-0 flex-1 text-left"
																		>
																			<p className="font-medium">
																				<SensitiveText widthClassName="w-28">
																					{category.label}
																				</SensitiveText>
																			</p>
																			<p className="text-xs text-gray-500 dark:text-gray-400">
																				<SensitiveText widthClassName="w-20">
																					{category.value}
																				</SensitiveText>
																				{` • ${category.subcategories.length} ${
																					category.subcategories.length === 1
																						? 'subcategory'
																						: 'subcategories'
																				}`}
																			</p>
																		</button>
																	)}
																</div>

																<div className="flex items-center gap-2">
																	{isEditing ? (
																		<>
																			<Button
																				type="button"
																				size="sm"
																				onClick={handleSaveRename}
																				disabled={
																					categoryBusy ||
																					!editingCategoryLabel.trim()
																				}
																			>
																				Save
																			</Button>
																			<Button
																				type="button"
																				size="sm"
																				variant="outline"
																				onClick={() => {
																					setEditingCategoryId(null);
																					setEditingCategoryLabel('');
																					setCategoryError('');
																				}}
																			>
																				Cancel
																			</Button>
																		</>
																	) : (
																		<>
																			<Button
																				type="button"
																				size="icon"
																				variant="ghost"
																				onClick={() =>
																					handleStartRename(category.id, category.label)
																				}
																				aria-label={`Edit ${category.label}`}
																			>
																				<FiEdit2 className="h-4 w-4" />
																			</Button>
																			<Button
																				type="button"
																				size="icon"
																				variant="ghost"
																				onClick={() => handleDeleteCategory(category.id)}
																				aria-label={`Delete ${category.label}`}
																				className="text-destructive hover:text-destructive"
																			>
																				<FiTrash2 className="h-4 w-4" />
																			</Button>
																		</>
																	)}
																</div>
															</div>

															{isExpanded && (
															<div className="mt-3 space-y-2 border-t pt-3">
																<p className="text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
																	Subcategories
																</p>
																{category.subcategories.length > 0 ? (
																	<div className="space-y-2">
																		{category.subcategories.map((subcategory) => {
																			const isEditingSubcategory =
																				editingSubcategory?.categoryId === category.id &&
																				editingSubcategory.value === subcategory.value;

																			return (
																				<div
																					key={subcategory.value}
																					className="flex flex-col gap-2 rounded-md bg-muted/40 p-2 sm:flex-row sm:items-center sm:justify-between"
																				>
																					{isEditingSubcategory ? (
																						<Input
																							value={editingSubcategoryLabel}
																							onChange={(e) =>
																								setEditingSubcategoryLabel(e.target.value)
																							}
																							className="flex-1"
																						/>
																					) : (
																						<div>
																							<p className="text-sm font-medium">
																								<SensitiveText widthClassName="w-24">
																									{subcategory.label}
																								</SensitiveText>
																							</p>
																							<p className="text-xs text-gray-500 dark:text-gray-400">
																								<SensitiveText widthClassName="w-20">
																									{subcategory.value}
																								</SensitiveText>
																							</p>
																						</div>
																					)}
																					<div className="flex items-center gap-2">
																						{isEditingSubcategory ? (
																							<>
																								<Button
																									type="button"
																									size="sm"
																									onClick={handleSaveRenameSubcategory}
																									disabled={
																										categoryBusy ||
																										!editingSubcategoryLabel.trim()
																									}
																								>
																									Save
																								</Button>
																								<Button
																									type="button"
																									size="sm"
																									variant="outline"
																									onClick={() => {
																										setEditingSubcategory(null);
																										setEditingSubcategoryLabel('');
																										setCategoryError('');
																									}}
																								>
																									Cancel
																								</Button>
																							</>
																						) : (
																							<>
																								<Button
																									type="button"
																									size="icon"
																									variant="ghost"
																									onClick={() =>
																										handleStartRenameSubcategory(
																											category.id,
																											subcategory.value,
																											subcategory.label
																										)
																									}
																									aria-label={`Edit ${subcategory.label}`}
																								>
																									<FiEdit2 className="h-4 w-4" />
																								</Button>
																								<Button
																									type="button"
																									size="icon"
																									variant="ghost"
																									onClick={() =>
																										handleDeleteSubcategory(
																											category.id,
																											subcategory.value
																										)
																									}
																									aria-label={`Delete ${subcategory.label}`}
																									className="text-destructive hover:text-destructive"
																								>
																									<FiTrash2 className="h-4 w-4" />
																								</Button>
																							</>
																						)}
																					</div>
																				</div>
																			);
																		})}
																	</div>
																) : (
																	<p className="text-sm text-gray-500 dark:text-gray-400">
																		No subcategories yet.
																	</p>
																)}

																<div className="flex flex-col gap-2 sm:flex-row">
																	<Input
																		value={newSubcategoryLabel}
																		onChange={(e) =>
																			setNewSubcategoryLabels((current) => ({
																				...current,
																				[category.id]: e.target.value,
																			}))
																		}
																		placeholder={`Add subcategory under ${category.label}`}
																		className="flex-1"
																	/>
																	<Button
																		type="button"
																		variant="outline"
																		onClick={() => handleAddSubcategory(category.id)}
																		disabled={categoryBusy || !newSubcategoryLabel.trim()}
																	>
																		<FiPlus className="mr-2 h-4 w-4" />
																		Add
																	</Button>
																</div>
															</div>
															)}
														</div>
													);
												})}
											</div>
										)}
									</div>
								</div>
							)}

						</div>
					</div>

					<DialogFooter className="flex-col gap-2 sm:flex-row">
						<div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
							{currentUser ? (
								<Button
									variant="outline"
									onClick={handleSignOut}
									className="w-full sm:w-auto"
								>
									Sign Out
								</Button>
							) : (
								<Button
									variant="outline"
									onClick={onClose}
									className="w-full sm:w-auto"
								>
									Close
								</Button>
							)}
							<Button
								variant="outline"
								onClick={onClose}
								className="w-full sm:w-auto"
							>
								Close
							</Button>
						</div>
						<Button onClick={handleApply} className="w-full sm:w-auto">
							Apply
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={logoutConfirmOpen} onOpenChange={setLogoutConfirmOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Confirm Logout</DialogTitle>
						<DialogDescription>Are you sure you want to log out?</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setLogoutConfirmOpen(false)}>
							Cancel
						</Button>
						<Button variant="destructive" onClick={confirmLogout}>
							Logout
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={deleteAllConfirmOpen} onOpenChange={setDeleteAllConfirmOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Confirm Delete All Transactions</DialogTitle>
					<DialogDescription>
							{deleteAllJob?.status === 'running' ? (
								<>
									Resetting the ledger: {deleteAllJob.deletedTransactions} transactions removed
									and {deleteAllJob.resetAccounts} accounts reset.
								</>
							) : deleteAllJob?.status === 'error' ? (
								'Ledger reset did not finish. You can retry safely.'
							) : (
								'Are you sure you want to delete all transactions? This action cannot be undone.'
							)}
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
							<Button
								variant="outline"
								disabled={deleteAllJob?.status === 'running'}
								onClick={() => setDeleteAllConfirmOpen(false)}
							>
								Cancel
							</Button>
							<Button
								variant="destructive"
								disabled={deleteAllJob?.status === 'running'}
								onClick={confirmDeleteAllTransactions}
							>
								{deleteAllJob?.status === 'running' ? 'Resetting...' : 'Delete All'}
							</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<TransactionExportDialog
				open={exportDialogOpen}
				onOpenChange={setExportDialogOpen}
				transactions={transactions}
				accounts={accounts}
				categories={categories}
				onExport={(format, filteredTransactions) =>
					onExport?.(format, filteredTransactions)
				}
			/>
		</>
	);
};

export default SettingsModal;
