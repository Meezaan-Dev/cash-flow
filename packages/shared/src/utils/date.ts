export const parseDbDateOrNull = (dateInput: unknown): Date | null => {
	if (dateInput instanceof Date) return dateInput;

	if (
		typeof dateInput === 'object' &&
		dateInput !== null &&
		'toDate' in dateInput
	) {
		return (dateInput as { toDate: () => Date }).toDate();
	}

	if (typeof dateInput === 'string') {
		// Handle potential specific string formats if needed, matching current logic:
		const dateOnly = dateInput.split(' at ')[0];
		const parsed = new Date(dateOnly);
		if (!isNaN(parsed.getTime())) return parsed;
	}

	return null;
};

export const toLocalDateKey = (date: Date): string =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const toLocalMonthKey = (date: Date): string => toLocalDateKey(date).slice(0, 7);

export const parseLocalDateKey = (key: string): Date | null => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
	const [year, month, day] = key.split('-').map(Number);
	const date = new Date(year, month - 1, day, 12);
	return toLocalDateKey(date) === key ? date : null;
};

export const parseDbDate = (dateInput: unknown): Date => {
	return parseDbDateOrNull(dateInput) ?? new Date();
};

export const getTransactionDateOrEpoch = (
	dateInput: unknown,
	fallbackInput?: unknown
): Date => {
	return parseDbDateOrNull(dateInput) ?? parseDbDateOrNull(fallbackInput) ?? new Date(0);
};

export const compareTransactionsByDateDesc = <
	T extends { date?: unknown; createdAt?: unknown },
>(
	left: T,
	right: T
): number => {
	const leftDate = getTransactionDateOrEpoch(left.date, left.createdAt).getTime();
	const rightDate = getTransactionDateOrEpoch(right.date, right.createdAt).getTime();
	const diff = rightDate - leftDate;
	if (diff !== 0) return diff;

	const leftCreated = parseDbDateOrNull(left.createdAt)?.getTime() ?? 0;
	const rightCreated = parseDbDateOrNull(right.createdAt)?.getTime() ?? 0;
	return rightCreated - leftCreated;
};
