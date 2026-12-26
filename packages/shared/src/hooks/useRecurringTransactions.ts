import { useEffect, useState } from 'react';
import {
	addDoc,
	collection,
	deleteDoc,
	deleteField,
	doc,
	onSnapshot,
	query,
	Timestamp,
	updateDoc,
	writeBatch,
	type UpdateData,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuthUser } from '../auth/AuthContext';
import {
	normalizeRecurringTransactions,
	type RecurringTransaction,
} from '../recurring/RecurringTransactionModel';
import {
	assertPositiveMoney,
	normalizeOptionalText,
	normalizeRequiredText,
	TEXT_LIMITS,
} from '../validation';
import { parseLocalDateKey } from '../utils/date';

const sanitizeRecurringPayload = (
	payload: Partial<RecurringTransaction>,
	allowFieldDelete: boolean
) => {
	const sanitized: Record<string, unknown> = {};

	if (payload.title !== undefined) {
		sanitized.title = normalizeRequiredText(payload.title, 'Title', TEXT_LIMITS.title);
	}
	if (payload.amount !== undefined) sanitized.amount = assertPositiveMoney(payload.amount);
	if (payload.type !== undefined) {
		if (payload.type !== 'income' && payload.type !== 'expense') {
			throw new Error('Recurring transaction type must be income or expense.');
		}
		sanitized.type = payload.type;
	}
	if (payload.mode !== undefined) {
		if (payload.mode !== 'template' && payload.mode !== 'scheduled') {
			throw new Error('Recurring mode is invalid.');
		}
		sanitized.mode = payload.mode;
	}
	if (payload.frequency !== undefined) {
		if (!['daily', 'weekly', 'monthly', 'yearly'].includes(payload.frequency)) {
			throw new Error('Recurring frequency is invalid.');
		}
		sanitized.frequency = payload.frequency;
	} else if (
		allowFieldDelete &&
		Object.prototype.hasOwnProperty.call(payload, 'frequency')
	) {
		sanitized.frequency = deleteField();
	}
	if (payload.accountId !== undefined) {
		sanitized.accountId = normalizeRequiredText(
			payload.accountId,
			'Account',
			TEXT_LIMITS.documentId
		);
	} else if (
		allowFieldDelete &&
		Object.prototype.hasOwnProperty.call(payload, 'accountId')
	) {
		sanitized.accountId = deleteField();
	}
	if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
		const description = normalizeOptionalText(
			payload.description,
			'Description',
			TEXT_LIMITS.description
		);
		if (description) sanitized.description = description;
		else if (allowFieldDelete) sanitized.description = deleteField();
	}
	if (payload.expectedDate !== undefined) {
		if (
			Number.isInteger(payload.expectedDate) &&
			payload.expectedDate >= 1 &&
			payload.expectedDate <= 31
		) {
			sanitized.expectedDate = payload.expectedDate;
		} else {
			throw new Error('Expected date must be a day between 1 and 31.');
		}
	}
	for (const field of ['startDate', 'endDate', 'futureAmountDate'] as const) {
		if (Object.prototype.hasOwnProperty.call(payload, field)) {
			const value = payload[field];
			if (value === undefined || value === '') {
				if (allowFieldDelete) sanitized[field] = deleteField();
			} else if (parseLocalDateKey(value)) sanitized[field] = value;
			else throw new Error(`${field} must be a valid date.`);
		}
	}
	if (Object.prototype.hasOwnProperty.call(payload, 'futureAmount')) {
		if (payload.futureAmount === undefined) {
			if (allowFieldDelete) sanitized.futureAmount = deleteField();
		} else sanitized.futureAmount = assertPositiveMoney(payload.futureAmount, 'Future amount');
	}
	if (payload.startDate && payload.endDate && payload.endDate < payload.startDate) {
		throw new Error('End date must be on or after start date.');
	}
	if (Boolean(payload.futureAmount) !== Boolean(payload.futureAmountDate)) {
		throw new Error('Future amount and effective date must be provided together.');
	}
	if (payload.displayOrder !== undefined) {
		if (!Number.isInteger(payload.displayOrder) || payload.displayOrder < 0) {
			throw new Error('Recurring transaction order must be a non-negative integer.');
		}
		sanitized.displayOrder = payload.displayOrder;
	}
	if (
		allowFieldDelete &&
		Object.prototype.hasOwnProperty.call(payload, 'expectedDate') &&
		payload.expectedDate === undefined
	) {
		sanitized.expectedDate = deleteField();
	}
	if (payload.category !== undefined) {
		sanitized.category = normalizeRequiredText(
			payload.category,
			'Category',
			TEXT_LIMITS.category
		);
	}
	if (Object.prototype.hasOwnProperty.call(payload, 'subcategory')) {
		const subcategory = normalizeOptionalText(
			payload.subcategory,
			'Subcategory',
			TEXT_LIMITS.subcategory
		);
		if (subcategory) sanitized.subcategory = subcategory;
		else if (allowFieldDelete) sanitized.subcategory = deleteField();
	}
	if (payload.mode === 'scheduled') {
		if (payload.frequency !== 'monthly' || payload.expectedDate === undefined) {
			throw new Error('Monthly reminders need a monthly frequency and day of month.');
		}
	}
	if (payload.mode === 'template' && (payload.frequency !== undefined || payload.expectedDate !== undefined)) {
		throw new Error('Template-only items cannot include a frequency or reminder date.');
	}

	return sanitized;
};

export const useRecurringTransactions = () => {
	const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const { user, authReady } = useAuthUser();

	useEffect(() => {
		if (!authReady) return;
		if (!user) {
			setRecurringTransactions([]);
			setLoading(false);
			setError(null);
			return;
		}

		setLoading(true);
		setError(null);
		const col = collection(db, 'users', user.uid, 'recurringTransactions');
		const q = query(col);

		const unsubscribe = onSnapshot(
			q,
			(querySnapshot) => {
				const fetched = querySnapshot.docs.map((d) => ({
					id: d.id,
					...d.data(),
				}));
				setRecurringTransactions(normalizeRecurringTransactions(fetched));
				setLoading(false);
				setError(null);
			},
			(error) => {
				console.error('Error fetching recurring transactions:', error);
				setError('Recurring commitments could not be loaded.');
				setLoading(false);
			}
		);

		return () => unsubscribe();
	}, [user, authReady]);

	const addRecurringTransaction = async (
		transaction: Omit<RecurringTransaction, 'id' | 'createdAt' | 'userId'>
	) => {
		if (!user) throw new Error('User not authenticated');

		const col = collection(db, 'users', user.uid, 'recurringTransactions');
		await addDoc(col, {
			...sanitizeRecurringPayload(transaction, false),
			createdAt: Timestamp.now(),
			userId: user.uid,
		});
	};

	const deleteRecurringTransaction = async (id: string) => {
		if (!user) throw new Error('User not authenticated');
		await deleteDoc(doc(db, 'users', user.uid, 'recurringTransactions', id));
	};

	const updateRecurringTransaction = async (
		id: string,
		updates: Partial<RecurringTransaction>
	) => {
		if (!user) throw new Error('User not authenticated');

		const ref = doc(db, 'users', user.uid, 'recurringTransactions', id);
		await updateDoc(
			ref,
			sanitizeRecurringPayload(updates, true) as UpdateData<RecurringTransaction>
		);
	};

	const reorderRecurringTransactions = async (orderedIds: string[]) => {
		if (!user) throw new Error('User not authenticated');
		if (new Set(orderedIds).size !== orderedIds.length) {
			throw new Error('Recurring transaction order contains duplicate entries.');
		}
		const batch = writeBatch(db);
		const updatedAt = Timestamp.now();
		orderedIds.forEach((id, displayOrder) => {
			batch.update(doc(db, 'users', user.uid, 'recurringTransactions', id), { displayOrder, updatedAt });
		});
		await batch.commit();
	};

	return {
		recurringTransactions,
		addRecurringTransaction,
		deleteRecurringTransaction,
		updateRecurringTransaction,
		reorderRecurringTransactions,
		loading,
		error,
	};
};
