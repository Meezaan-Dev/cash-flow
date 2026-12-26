import React, { useMemo, useState } from 'react';
import { FiArrowUp, FiArrowDown, FiSearch, FiCalendar, FiSettings } from 'react-icons/fi';
import { useTransactionsContext } from '@/domains/transactions/context/TransactionsContext';
import { useAccountsContext } from '@/domains/accounts/context/AccountsContext';
import { useCategoriesContext } from '@/domains/categories/context/CategoriesContext';
import Currency from '@/components/marketing/Currency';
import { SensitiveText } from '@/app/privacy/SensitiveValue';
import { usePrivacyMode } from '@/app/privacy/PrivacyModeContext';
import { Input } from '@/components/app/ui/input';
import { Button } from '@/components/app/ui/button';
import { Avatar, AvatarFallback } from '@/components/app/ui/avatar';
import { Card } from '@/components/app/ui/card';
import { useFilterPreferences } from '@/shared/filters/context/FilterPreferencesContext';
import { Transaction } from '@/types';
import { compareTransactionsByDateDesc, getTransactionDateOrEpoch } from '@cash-flow/shared/utils/date';
import { getCategoryColor } from '@cash-flow/shared/categories/categoryColors';

interface TransactionsListProps {
	onSelect?: (tx: Transaction) => void;
	selectedId?: string | null;
	onOpenSettings?: () => void;
}

const TransactionsList: React.FC<TransactionsListProps> = ({ onSelect, selectedId, onOpenSettings }) => {
	const { transactions, loadMoreTransactions, hasMoreTransactions, loadingMoreTransactions } = useTransactionsContext();
	const { accounts, loading: accountsLoading } = useAccountsContext();
	const { getCategoryPathLabel } = useCategoriesContext();
	const { prefs } = useFilterPreferences();
	const { isPrivacyMode } = usePrivacyMode();
	const listPrefs = prefs.transactionsList;
	const [search, setSearch] = useState('');
	const hasNoAccounts = !accountsLoading && accounts.length === 0;

	const sorted = useMemo(() => {
		return [...transactions].sort(compareTransactionsByDateDesc);
	}, [transactions]);

	const filtered = useMemo(() => {
		return sorted.filter((tx) =>
			`${tx.title} ${tx.subcategory ?? ''}`.toLowerCase().includes(search.toLowerCase())
		);
	}, [sorted, search]);

	const grouped = useMemo(() => {
		return filtered.reduce((acc: Record<string, Transaction[]>, tx) => {
			const dateObj = getTransactionDateOrEpoch(tx.date, tx.createdAt);
			const dateKey = dateObj.toLocaleDateString('en-GB', {
				day: 'numeric',
				month: 'long',
				year: 'numeric',
			});
			if (!acc[dateKey]) acc[dateKey] = [];
			acc[dateKey].push(tx);
			return acc;
		}, {});
	}, [filtered]);

	const getInitials = (name: string) => {
		if (isPrivacyMode) return '--';
		const parts = name.split(' ');
		return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
	};

	return (
		<div className="flex min-h-full w-full items-start justify-center p-4 md:p-5">
			<div className="w-full max-w-3xl space-y-6">
				{/* Search Bar */}
				{listPrefs.search ? (
					<Card className="p-4">
						<div className="relative">
							<FiSearch className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
							<Input
								placeholder="Search transactions..."
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								className="w-full pl-10 h-11 text-base"
							/>
						</div>
					</Card>
				) : (
					<div className="flex items-center gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
						<FiSettings className="h-4 w-4 shrink-0" />
						<span>Search is hidden.</span>
						<button
							className="ml-1 underline underline-offset-2 hover:text-foreground"
							onClick={() => onOpenSettings?.()}
						>
							Manage in Settings
						</button>
					</div>
				)}

				{/* Transactions List */}
				<div className="max-h-[calc(var(--vh-screen)-200px)] space-y-6 overflow-y-auto scroll-smooth pr-2">
					{Object.entries(grouped).map(([date, txs]) => (
						<div key={date} className="space-y-3">
							{/* Date Header */}
							<div className="flex items-center gap-2 px-2">
								<FiCalendar className="h-4 w-4 text-muted-foreground" />
								<h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
									{date}
								</h3>
								<div className="flex-1 h-px bg-border"></div>
								<span className="text-xs text-muted-foreground font-medium">
									{txs.length} {txs.length === 1 ? 'transaction' : 'transactions'}
								</span>
							</div>

							{/* Transaction Cards */}
							<div className="space-y-2">
								{txs.map((tx, i) => {
									const categoryColor = getCategoryColor(tx.category);
									return (
									<Card
										key={tx.id || i}
										className={`group cursor-pointer transition-all duration-200 hover:shadow-md hover:border-primary/20 ${tx.id === selectedId
											? 'border-primary bg-accent shadow-sm'
											: 'border-border bg-card'
											}`}
										onClick={() => onSelect && onSelect(tx)}
									>
										<div className="p-4">
											<div className="flex items-start gap-4">
												{/* Avatar */}
												<Avatar
													className={`h-12 w-12 shrink-0 transition-transform group-hover:scale-105 ${tx.type === 'income'
														? 'bg-gradient-to-br from-green-500 to-green-600'
														: 'bg-gradient-to-br from-red-500 to-red-600'
														}`}
												>
													<AvatarFallback className="text-white font-semibold text-sm">
														{getInitials(tx.title)}
													</AvatarFallback>
												</Avatar>

												{/* Content */}
												<div className="flex-1 min-w-0">
													<div className="flex items-start justify-between gap-4">
														<div className="flex-1 min-w-0">
															<h4 className="font-semibold text-base mb-1.5 truncate">
																<SensitiveText widthClassName="w-32">
																	{tx.title}
																</SensitiveText>
															</h4>
															<div className="flex items-center gap-2 flex-wrap">
																<span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
																	<span
																		className="h-2.5 w-2.5 rounded-full"
																		style={{ backgroundColor: categoryColor }}
																	/>
																	<SensitiveText widthClassName="w-28">
																		{getCategoryPathLabel(tx.category, tx.subcategory)}
																	</SensitiveText>
																</span>
																<span className="text-xs text-muted-foreground font-medium">
																	{tx.type}
																</span>
															</div>
														</div>

														{/* Amount */}
														<div
															className={`flex items-center gap-1.5 font-bold text-lg shrink-0 ${tx.type === 'income'
																? 'text-green-600 dark:text-green-400'
																: 'text-red-600 dark:text-red-400'
																}`}
														>
															<div
																className={`p-1.5 rounded-full ${tx.type === 'income'
																	? 'bg-green-100 dark:bg-green-900/30'
																	: 'bg-red-100 dark:bg-red-900/30'
																	}`}
															>
																{tx.type === 'income' ? (
																	<FiArrowUp className="h-4 w-4" />
																) : (
																	<FiArrowDown className="h-4 w-4" />
																)}
															</div>
															<Currency amount={tx.amount} />
														</div>
													</div>
												</div>
											</div>
										</div>
									</Card>
									);
								})}
							</div>
						</div>
					))}

					{/* Empty State */}
					{transactions.length === 0 && (
						<Card className="p-12">
							<div className="text-center space-y-3">
								<div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
									<FiSearch className="h-8 w-8 text-muted-foreground" />
								</div>
								<h3 className="text-lg font-semibold">No transactions found</h3>
								<p className="text-sm text-muted-foreground max-w-sm mx-auto">
									{search
										? "Try adjusting your search terms to find what you're looking for."
										: hasNoAccounts
											? 'Create an account first, then your transactions will show up here.'
											: 'Add your first transaction to start building a useful history.'}
								</p>
							</div>
						</Card>
					)}

					{filtered.length === 0 && transactions.length > 0 && (
						<Card className="p-12">
							<div className="text-center space-y-3">
								<div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
									<FiSearch className="h-8 w-8 text-muted-foreground" />
								</div>
								<h3 className="text-lg font-semibold">No matching transactions</h3>
								<p className="text-sm text-muted-foreground max-w-sm mx-auto">
									Try adjusting your search terms to find what you're looking for.
								</p>
							</div>
						</Card>
					)}
					{hasMoreTransactions && (
						<div className="flex justify-center py-4">
							<Button type="button" variant="outline" onClick={() => void loadMoreTransactions()} disabled={loadingMoreTransactions}>
								{loadingMoreTransactions ? 'Loading history...' : 'Load older transactions'}
							</Button>
						</div>
					)}
				</div>
			</div>
		</div>
	);
};

export default TransactionsList;
