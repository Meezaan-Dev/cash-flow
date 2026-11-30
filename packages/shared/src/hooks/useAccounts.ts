import { useState, useEffect } from 'react';
import { db } from '../services/firebase';
import {
	collection,
	addDoc,
	updateDoc,
	doc,
	query,
	onSnapshot,
	Timestamp,
	deleteField,
	type UpdateData,
} from 'firebase/firestore';
import { Account } from '../types';
import { normalizeAccount } from '../accounts/AccountModel';
import { useAuthUser } from '../auth/AuthContext';
import {
	TEXT_LIMITS,
	assertFiniteMoney,
	normalizeOptionalText,
	normalizeRequiredText,
} from '../validation';
import { apiService } from '../services/api';

const normalizeAccountFields = (
	account: Partial<Account>,
	allowFieldDelete = false
): Record<string, unknown> => {
	const normalized: Record<string, unknown> = {};
	if (account.name !== undefined) {
		normalized.name = normalizeRequiredText(account.name, 'Account name', TEXT_LIMITS.accountName);
	}
	if (Object.prototype.hasOwnProperty.call(account, 'bank')) {
		const bank = normalizeOptionalText(account.bank, 'Bank name', TEXT_LIMITS.bankName);
		if (bank) normalized.bank = bank;
		else if (allowFieldDelete) normalized.bank = deleteField();
	}
	if (account.type !== undefined) {
		if (!['debit', 'credit', 'savings', 'cash'].includes(account.type)) {
			throw new Error('Account type is invalid.');
		}
		normalized.type = account.type;
	}
	if (account.balance !== undefined) normalized.balance = assertFiniteMoney(account.balance, 'Balance');
	if (account.lastConfirmedAt !== undefined) {
		const confirmedAt = account.lastConfirmedAt instanceof Date
			? account.lastConfirmedAt
			: account.lastConfirmedAt.toDate();
		if (Number.isNaN(confirmedAt.getTime())) throw new Error('Confirmation date is invalid.');
		normalized.lastConfirmedAt = Timestamp.fromDate(confirmedAt);
	}
	if (account.creditLimit !== undefined) {
		const creditLimit = assertFiniteMoney(account.creditLimit, 'Credit limit');
		if (creditLimit < 0) throw new Error('Credit limit cannot be negative.');
		normalized.creditLimit = creditLimit;
	}
	if (account.currency !== undefined) {
		if (!/^[A-Z]{3}$/.test(account.currency)) throw new Error('Currency is invalid.');
		normalized.currency = account.currency;
	}
	if (account.color !== undefined) {
		if (!/^#[0-9a-fA-F]{6}$/.test(account.color)) throw new Error('Account color is invalid.');
		normalized.color = account.color;
	}
	if (account.icon !== undefined) {
		const icon = normalizeOptionalText(account.icon, 'Account icon', 80);
		if (icon) normalized.icon = icon;
		else if (allowFieldDelete) normalized.icon = deleteField();
	}
	return normalized;
};

export const useAccounts = () => {
	const [accounts, setAccounts] = useState<Account[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const { user, authReady } = useAuthUser();

	useEffect(() => {
		if (!authReady) return;
		if (!user) {
			setAccounts([]);
			setError(null);
			setLoading(false);
			return;
		}

		setLoading(true);
		setError(null);
		const col = collection(db, 'users', user.uid, 'accounts');
		const q = query(col);

		const unsubscribe = onSnapshot(q, (snapshot) => {
			const fetched = snapshot.docs.map((d) =>
				normalizeAccount({ id: d.id, ...d.data() })
			);
			setAccounts(fetched);
			setError(null);
			setLoading(false);
		}, (error) => {
			console.error('Error fetching accounts:', error);
			setError('Accounts could not be loaded.');
			setLoading(false);
		});

		return () => unsubscribe();
	}, [user, authReady]);

	const addAccount = async (account: Omit<Account, 'id' | 'createdAt' | 'userId'>) => {
		if (!user) throw new Error('User not authenticated');
		const normalized = normalizeAccountFields(account);
		if (!normalized.name || !normalized.type || normalized.balance === undefined) {
			throw new Error('Account name, type, and balance are required.');
		}

		const col = collection(db, 'users', user.uid, 'accounts');
		await addDoc(col, {
			...normalized,
			userId: user.uid,
			createdAt: Timestamp.now(),
		});
	};

	const updateAccount = async (id: string, updates: Partial<Account>) => {
		if (!user) throw new Error('User not authenticated');
		const accountId = normalizeRequiredText(id, 'Account ID', TEXT_LIMITS.documentId);
		const ref = doc(db, 'users', user.uid, 'accounts', accountId);
		await updateDoc(ref, normalizeAccountFields(updates, true) as UpdateData<Account>);
	};

	const deleteAccount = async (id: string) => {
		if (!user) throw new Error('User not authenticated');
		const accountId = normalizeRequiredText(id, 'Account ID', TEXT_LIMITS.documentId);
		await apiService.deleteAccount(accountId);
	};

	const updateBalance = async () => {
		throw new Error('Account balances can only be changed through transactions or reconciliation.');
	};

	return {
		accounts,
		addAccount,
		updateAccount,
		deleteAccount,
		updateBalance,
		loading,
		error,
	};
};
