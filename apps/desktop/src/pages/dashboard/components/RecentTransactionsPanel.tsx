import React, { useMemo } from 'react';
import { LedgerGhostMascot } from '@cash-flow/ui';
import Currency from '@/components/marketing/Currency';
import { SensitiveText, SensitiveValue } from '@/app/privacy/SensitiveValue';
import { Account, Transaction } from '@/types';
import {
	cardSurface,
	currencyBase,
	currencyExpense,
	rowDivider,
	sectionLabel,
} from '@/styles/marketingStyles';
import { formatCurrency } from '@/utils/formatCurrency';
import { cn } from '@/lib/utils';
import { parseDbDate, parseDbDateOrNull } from '@cash-flow/shared/utils/date';

interface RecentTransactionsPanelProps {
	transactions: Transaction[];
	accounts: Account[];
	getCategoryPathLabel: (category: string, subcategory?: string) => string;
	onSelect: (transaction: Transaction) => void;
	onOpenHistory: () => void;
	compact?: boolean;
	limit?: number;
	className?: string;
}

const RecentTransactionsPanel: React.FC<RecentTransactionsPanelProps> = ({
	transactions,
	getCategoryPathLabel,
	onSelect,
	onOpenHistory,
	compact = false,
	limit,
	className,
}) => {
	const displayLimit = limit ?? (compact ? 5 : 6);
	const recentTransactions = useMemo(
		() =>
			[...transactions]
				.sort((left, right) => {
					const leftDate = parseDbDate(left.date ?? left.createdAt).getTime();
					const rightDate = parseDbDate(right.date ?? right.createdAt).getTime();
					const diff = rightDate - leftDate;
					if (diff !== 0) return diff;

					const leftCreated = parseDbDateOrNull(left.createdAt)?.getTime() ?? 0;
					const rightCreated = parseDbDateOrNull(right.createdAt)?.getTime() ?? 0;
					return rightCreated - leftCreated;
				})
				.slice(0, displayLimit),
		[displayLimit, transactions]
	);

	return (
		<section className={cn('flex flex-col overflow-hidden', cardSurface, className)}>
			<div className="flex flex-shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
				<div>
					<p className={sectionLabel}>Recent</p>
					<h2 className="mt-1 text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-50">
						Latest transactions
					</h2>
				</div>
				<button
					type="button"
					onClick={onOpenHistory}
					className="rounded-full px-3 py-1 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800/50 dark:hover:text-gray-50"
				>
					View all
				</button>
			</div>

			{recentTransactions.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center px-5 py-8 text-center">
					<LedgerGhostMascot size="md" decorative className="mb-3" />
					<p className="font-medium text-gray-900 dark:text-gray-50">No transactions yet</p>
					<p className="mt-1 max-w-xs text-sm text-gray-500 dark:text-gray-400">
						Add your first transaction and this feed will start filling in.
					</p>
				</div>
			) : (
				<div className="flex-1 px-2">
					{recentTransactions.map((transaction, index) => {
						const isPositive = transaction.type === 'income';
						const isTransfer = transaction.type === 'transfer';
						const date = parseDbDate(transaction.date ?? transaction.createdAt);

						return (
							<button
								key={transaction.id ?? `${transaction.title}-${date.toISOString()}`}
								type="button"
								onClick={() => onSelect(transaction)}
								className={cn(
									'group flex w-full items-center justify-between py-2.5 text-left transition-colors hover:bg-gray-100/80 dark:hover:bg-gray-800/30',
									index < recentTransactions.length - 1 && rowDivider
								)}
							>
								<div className="min-w-0">
									<p className="truncate text-sm font-medium text-gray-700 dark:text-gray-300">
										<SensitiveText widthClassName="w-32">
											{transaction.title}
										</SensitiveText>
									</p>
									<p className="text-xs text-gray-400 dark:text-gray-500">
										{date.toLocaleDateString('en-ZA', {
											day: 'numeric',
											month: 'short',
										})}
										{!isTransfer &&
											' · '}
										{!isTransfer && (
											<SensitiveText widthClassName="w-24">
												{getCategoryPathLabel(transaction.category, transaction.subcategory)}
											</SensitiveText>
										)}
										{isTransfer && ' · Transfer'}
									</p>
								</div>
								{isPositive ? (
									<Currency
										amount={transaction.amount}
										tone="income"
										className="ml-3 flex-shrink-0 text-sm"
										showSign
									/>
								) : isTransfer ? (
									<Currency
										amount={transaction.amount}
										className="ml-3 flex-shrink-0 text-sm"
									/>
								) : (
									<SensitiveValue
										className={cn(
											currencyBase,
											currencyExpense,
											'ml-3 flex-shrink-0 text-sm'
										)}
										widthClassName="w-20"
									>
										-{formatCurrency(transaction.amount).replace(/^-/, '')}
									</SensitiveValue>
								)}
							</button>
						);
					})}
				</div>
			)}
		</section>
	);
};

export default RecentTransactionsPanel;
