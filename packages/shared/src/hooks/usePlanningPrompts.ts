import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { useAuthUser } from '../auth/AuthContext';
import { db } from '../services/firebase';

export type PromptDecision = 'applicable' | 'covered' | 'deferred' | 'irrelevant';
export const IRREGULAR_COST_PROMPTS = [
	{ id: 'annual-insurance', label: 'Annual insurance or policy renewals' },
	{ id: 'vehicle-maintenance', label: 'Vehicle maintenance or registration' },
	{ id: 'health-costs', label: 'Medical, dental, or optical costs' },
	{ id: 'gifts', label: 'Gifts or celebrations' },
	{ id: 'travel', label: 'Travel or time away' },
] as const;

export const usePlanningPrompts = () => {
	const { user, authReady } = useAuthUser();
	const [decisions, setDecisions] = useState<Record<string, PromptDecision>>({});
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => {
		if (!authReady) return;
		if (!user) {
			setDecisions({});
			setLoading(false);
			setError(null);
			return;
		}
		setLoading(true);
		const unsubscribe = onSnapshot(collection(db, 'users', user.uid, 'planningPrompts'), (snapshot) => {
			const next: Record<string, PromptDecision> = {};
			for (const item of snapshot.docs) {
				const decision = item.data().decision;
				if (decision === 'applicable' || decision === 'covered' ||
					decision === 'deferred' || decision === 'irrelevant') next[item.id] = decision;
			}
			setDecisions(next);
			setError(null);
			setLoading(false);
		}, () => {
			// The checklist is optional and may not exist in older deployments.
			setDecisions({});
			setError(null);
			setLoading(false);
		});
		setLoading(false);
		return unsubscribe;
	}, [authReady, user]);
	const saveDecision = async (id: string, decision: PromptDecision) => {
		if (!user) throw new Error('User not authenticated');
		if (!IRREGULAR_COST_PROMPTS.some((prompt) => prompt.id === id)) throw new Error('Unknown checklist item.');
		await setDoc(doc(db, 'users', user.uid, 'planningPrompts', id), { userId: user.uid, decision });
	};
	return { decisions, loading, error, saveDecision };
};
