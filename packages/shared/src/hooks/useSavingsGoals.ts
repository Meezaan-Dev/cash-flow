import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useAuthUser } from '../auth/AuthContext';
import { db } from '../services/firebase';
import { assertFiniteMoney, assertPositiveMoney, normalizeRequiredText, TEXT_LIMITS } from '../validation';
import { parseLocalDateKey } from '../utils/date';
import type { SavingsGoal } from '../finance/SavingsGoal';

type GoalInput = Omit<SavingsGoal, 'id' | 'userId'>;

export const useSavingsGoals = () => {
	const { user, authReady } = useAuthUser();
	const [goals, setGoals] = useState<SavingsGoal[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!authReady) return;
		if (!user) {
			setGoals([]);
			setLoading(false);
			setError(null);
			return;
		}
		setLoading(true);
		const unsubscribe = onSnapshot(collection(db, 'users', user.uid, 'savingsGoals'), (snapshot) => {
			setGoals(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as SavingsGoal)));
			setError(null);
			setLoading(false);
		}, () => {
			// Goals are optional and may not exist in older deployments.
			setGoals([]);
			setError(null);
			setLoading(false);
		});
		setLoading(false);
		return unsubscribe;
	}, [authReady, user]);

	const sanitize = (input: GoalInput): GoalInput => {
		const targetAmount = assertPositiveMoney(input.targetAmount, 'Goal target');
		const allocatedAmount = assertFiniteMoney(input.allocatedAmount, 'Allocated amount');
		if (allocatedAmount < 0) throw new Error('Allocated amount cannot be negative.');
		if (input.targetDate && !parseLocalDateKey(input.targetDate)) throw new Error('Target date is invalid.');
		return {
			name: normalizeRequiredText(input.name, 'Goal name', TEXT_LIMITS.title),
			accountId: normalizeRequiredText(input.accountId, 'Savings account', TEXT_LIMITS.documentId),
			targetAmount,
			allocatedAmount,
			...(input.targetDate ? { targetDate: input.targetDate } : {}),
		};
	};
	const addGoal = async (input: GoalInput) => {
		if (!user) throw new Error('User not authenticated');
		await addDoc(collection(db, 'users', user.uid, 'savingsGoals'), { ...sanitize(input), userId: user.uid });
	};
	const updateGoal = async (id: string, input: GoalInput) => {
		if (!user) throw new Error('User not authenticated');
		await updateDoc(doc(db, 'users', user.uid, 'savingsGoals', id), sanitize(input));
	};
	const deleteGoal = async (id: string) => {
		if (!user) throw new Error('User not authenticated');
		await deleteDoc(doc(db, 'users', user.uid, 'savingsGoals', id));
	};
	return { goals, loading, error, addGoal, updateGoal, deleteGoal };
};
