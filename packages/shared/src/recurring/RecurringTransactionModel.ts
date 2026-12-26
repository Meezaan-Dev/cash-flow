export interface RecurringTransaction {
	id?: string;
	userId?: string;
	accountId?: string;
	title: string;
	amount: number;
	type?: 'income' | 'expense';
	category: string;
	subcategory?: string;
	description?: string;
	mode?: 'template' | 'scheduled';
	frequency?: 'daily' | 'weekly' | 'monthly' | 'yearly';
	expectedDate?: number;
	startDate?: string;
	endDate?: string;
	futureAmount?: number;
	futureAmountDate?: string;
	displayOrder?: number;
	createdAt?: Date | { toDate: () => Date };
}

type RecurringDoc = {
	id?: string;
	userId?: string;
	accountId?: string;
	title?: string;
	amount?: number;
	type?: string;
	category?: string;
	subcategory?: string;
	description?: string;
	mode?: string;
	frequency?: string;
	expectedDate?: unknown;
	startDate?: unknown;
	endDate?: unknown;
	futureAmount?: unknown;
	futureAmountDate?: unknown;
	displayOrder?: unknown;
	createdAt?: unknown;
};

const normalizeExpectedDate = (value: unknown): number | undefined => {
	if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 31) {
		return value;
	}

	if (typeof value === 'string') {
		const parsed = Number.parseInt(value, 10);
		if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 31) {
			return parsed;
		}
	}

	return undefined;
};

const dateKey = (value: unknown): string | undefined =>
	typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;

export const normalizeRecurringTransaction = (doc: RecurringDoc): RecurringTransaction => {
	const recurringTransaction: RecurringTransaction = {
		id: doc.id,
		userId: doc.userId,
		accountId: doc.accountId,
		title: doc.title ?? '',
		amount: doc.amount ?? 0,
		type: (doc.type as RecurringTransaction['type']) ?? 'expense',
		category: doc.category ?? '',
		subcategory: doc.subcategory || undefined,
		description: doc.description,
		mode:
			doc.mode === 'scheduled' || doc.mode === 'template'
				? doc.mode
				: normalizeExpectedDate(doc.expectedDate)
					? 'scheduled'
					: 'template',
		frequency: doc.frequency as RecurringTransaction['frequency'],
		expectedDate: normalizeExpectedDate(doc.expectedDate),
		startDate: dateKey(doc.startDate),
		endDate: dateKey(doc.endDate),
		futureAmount: typeof doc.futureAmount === 'number' && Number.isFinite(doc.futureAmount) && doc.futureAmount > 0
			? doc.futureAmount : undefined,
		futureAmountDate: dateKey(doc.futureAmountDate),
		displayOrder:
			typeof doc.displayOrder === 'number' && Number.isInteger(doc.displayOrder) && doc.displayOrder >= 0
				? doc.displayOrder
				: undefined,
	};

	if (doc.createdAt) {
		if (typeof doc.createdAt === 'object' && 'toDate' in doc.createdAt) {
			recurringTransaction.createdAt = (doc.createdAt as { toDate: () => Date }).toDate();
		} else if (doc.createdAt instanceof Date) {
			recurringTransaction.createdAt = doc.createdAt;
		} else {
			recurringTransaction.createdAt = new Date(doc.createdAt as string | number);
		}
	}

	return recurringTransaction;
};

export const normalizeRecurringTransactions = (docs: RecurringDoc[]): RecurringTransaction[] =>
	docs.map(normalizeRecurringTransaction);

export const validateRecurringTransaction = (transaction: Partial<RecurringTransaction>): string[] => {
	const errors: string[] = [];

	if (!transaction.title || transaction.title.trim() === '') {
		errors.push('Title is required');
	}

	if (
		transaction.amount === undefined ||
		transaction.amount === null ||
		!Number.isFinite(transaction.amount) ||
		transaction.amount <= 0
	) {
		errors.push('Amount must be greater than 0');
	}

	if (!transaction.category || transaction.category.trim() === '') {
		errors.push('Category is required');
	}

	if (
		transaction.mode &&
		!['template', 'scheduled'].includes(transaction.mode)
	) {
		errors.push('Mode must be template or scheduled');
	}

	if (
		transaction.frequency &&
		!['daily', 'weekly', 'monthly', 'yearly'].includes(transaction.frequency)
	) {
		errors.push('Frequency must be daily, weekly, monthly, or yearly');
	}

	if (transaction.mode === 'scheduled' && transaction.expectedDate === undefined) {
		errors.push('Monthly reminders need an expected day');
	}
	if (transaction.mode === 'scheduled' && transaction.frequency !== 'monthly') {
		errors.push('Scheduled reminders must be monthly');
	}
	if (
		transaction.mode === 'template' &&
		(transaction.frequency !== undefined || transaction.expectedDate !== undefined)
	) {
		errors.push('Template-only items cannot have a schedule');
	}

	if (
		transaction.expectedDate !== undefined &&
		(!Number.isInteger(transaction.expectedDate) ||
			transaction.expectedDate < 1 ||
			transaction.expectedDate > 31)
	) {
		errors.push('Expected date must be a day between 1 and 31');
	}
	if (transaction.startDate && transaction.endDate && transaction.endDate < transaction.startDate) {
		errors.push('End date must be on or after start date');
	}
	if (Boolean(transaction.futureAmount) !== Boolean(transaction.futureAmountDate)) {
		errors.push('A future amount needs an effective date');
	}

	return errors;
};
