import { Account, AccountType, NetWorthData } from '../types';
import { parseDbDateOrNull } from '../utils/date';
import { sumMoney } from '../utils/money';

export type { Account };

type AccountDoc = {
	id: string;
	userId?: string;
	name?: string;
	bank?: string;
	type?: string;
	currency?: string;
	balance?: number;
	creditLimit?: number;
	color?: string;
	icon?: string;
	createdAt?: unknown;
	lastConfirmedAt?: unknown;
};

const normalizePositiveAmount = (amount?: number): number =>
	Math.max(Number(amount ?? 0), 0);

export const normalizeAccountType = (type?: string): AccountType => {
	const normalized = (type ?? '').toLowerCase().trim();
	if (normalized === 'credit') return 'credit';
	if (normalized === 'debit') return 'debit';
	if (normalized === 'savings') return 'savings';
	if (normalized === 'cash') return 'cash';
	return 'cash';
};

export const getAccountCreditLimit = (account: Account): number =>
	account.type === 'credit' ? normalizePositiveAmount(account.creditLimit) : 0;

export const getAccountAvailableBalance = (account: Account): number =>
	account.balance + getAccountCreditLimit(account);

export const getAccountLiability = (account: Account): number =>
	Math.max(-account.balance, 0);

export const getAccountAssetValue = (account: Account): number =>
	Math.max(account.balance, 0);

export const calculateLiquidCash = (
	accounts: Account[],
	spendableSavingsAccountIds: string[] = []
): number => sumMoney(accounts
	.filter((account) =>
		account.type === 'debit' || account.type === 'cash' ||
		(account.type === 'savings' && Boolean(account.id && spendableSavingsAccountIds.includes(account.id)))
	)
	.map((account) => account.balance));

export const calculateCreditCapacity = (accounts: Account[]): number =>
	sumMoney(accounts.filter((account) => account.type === 'credit')
		.map((account) => Math.max(0, getAccountAvailableBalance(account))));

export const normalizeAccount = (doc: AccountDoc): Account => {
	const normalizedType = normalizeAccountType(doc.type);
	const account: Account = {
		id: doc.id,
		userId: doc.userId,
		name: doc.name ?? '',
		bank: doc.bank,
		type: normalizedType,
		currency: doc.currency ?? 'ZAR',
		balance: doc.balance ?? 0,
		creditLimit: normalizePositiveAmount(doc.creditLimit),
		color: doc.color,
		icon: doc.icon,
	};

	const createdParsed = doc.createdAt != null ? parseDbDateOrNull(doc.createdAt) : null;
	if (createdParsed) {
		account.createdAt = createdParsed;
	}
	const confirmedParsed = doc.lastConfirmedAt != null ? parseDbDateOrNull(doc.lastConfirmedAt) : null;
	if (confirmedParsed) account.lastConfirmedAt = confirmedParsed;

	return account;
};

export const normalizeAccounts = (docs: AccountDoc[]): Account[] => docs.map(normalizeAccount);

export const calculateNetWorth = (accounts: Account[]): NetWorthData => {
		const assets = sumMoney(accounts.map(getAccountAssetValue));

		const liabilities = sumMoney(accounts.map(getAccountLiability));

	return {
		assets,
		liabilities,
		netWorth: assets - liabilities,
	};
};

export const ACCOUNT_COLORS = [
	'#6366f1',
	'#8b5cf6',
	'#ec4899',
	'#ef4444',
	'#f97316',
	'#eab308',
	'#22c55e',
	'#14b8a6',
	'#0ea5e9',
	'#3b82f6',
];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
	debit: 'Debit',
	credit: 'Credit',
	savings: 'Savings',
	cash: 'Cash',
};
