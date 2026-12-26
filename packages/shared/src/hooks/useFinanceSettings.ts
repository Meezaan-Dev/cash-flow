import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { useAuthUser } from '../auth/AuthContext';
import { db } from '../services/firebase';
import {
	DEFAULT_FINANCE_SETTINGS,
	normalizeFinanceSettings,
	type FinanceSettings,
} from '../finance/FinanceSettings';
import { assertFiniteMoney } from '../validation';

export const useFinanceSettings = () => {
	const { user, authReady } = useAuthUser();
	const [settings, setSettings] = useState<FinanceSettings>(DEFAULT_FINANCE_SETTINGS);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!authReady) return;
		if (!user) {
			setSettings(DEFAULT_FINANCE_SETTINGS);
			setLoading(false);
			return;
		}
		setLoading(true);
		const unsubscribe = onSnapshot(doc(db, 'users', user.uid, 'financeSettings', 'default'),
			(snapshot) => {
				setSettings(normalizeFinanceSettings(snapshot.data() as Partial<FinanceSettings> | undefined));
				setError(null);
				setLoading(false);
			},
			() => {
				// Preferences are optional. Older deployments may not have the new
				// collection rules yet, so keep the Plan usable with defaults.
				setSettings(DEFAULT_FINANCE_SETTINGS);
				setError(null);
				setLoading(false);
			});
		// Do not block the Plan surface while an optional preferences document loads.
		setLoading(false);
		return unsubscribe;
	}, [authReady, user]);

	const saveSettings = async (next: FinanceSettings) => {
		if (!user) throw new Error('User not authenticated');
		if (!Number.isInteger(next.paydayDay) || next.paydayDay! < 1 || next.paydayDay! > 31) {
			throw new Error('Payday must be a day from 1 to 31.');
		}
		if (next.minimumBuffer === undefined || assertFiniteMoney(next.minimumBuffer, 'Minimum buffer') < 0) {
			throw new Error('Minimum buffer cannot be negative.');
		}
		if (next.monthlySavings === undefined || assertFiniteMoney(next.monthlySavings, 'Monthly savings') < 0) {
			throw new Error('Monthly savings cannot be negative.');
		}
		if (!Number.isInteger(next.staleAfterDays) || next.staleAfterDays < 1 || next.staleAfterDays > 365) {
			throw new Error('Balance freshness period must be 1 to 365 days.');
		}
		await setDoc(doc(db, 'users', user.uid, 'financeSettings', 'default'), {
			...next,
			userId: user.uid,
		});
	};

	return { settings, loading, error, saveSettings };
};
