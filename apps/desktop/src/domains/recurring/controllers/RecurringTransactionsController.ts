import {
	useRecurringTransactions,
	type RecurringTransaction,
} from '@cash-flow/shared';

interface RecurringTransactionsControllerReturn {
// Data
recurringTransactions: RecurringTransaction[];
loading: boolean;
error: string | null;

// CRUD operations
addRecurringTransaction: (transaction: Omit<RecurringTransaction, 'id' | 'createdAt' | 'userId'>) => Promise<void>;
updateRecurringTransaction: (id: string, updates: Partial<RecurringTransaction>) => Promise<void>;
deleteRecurringTransaction: (id: string) => Promise<void>;
reorderRecurringTransactions: (orderedIds: string[]) => Promise<void>;
}

export const useRecurringTransactionsController = (): RecurringTransactionsControllerReturn => {
const {
recurringTransactions,
addRecurringTransaction,
updateRecurringTransaction,
deleteRecurringTransaction,
reorderRecurringTransactions,
loading,
error,
} = useRecurringTransactions();

return {
// Data
recurringTransactions,
loading,
error,

// CRUD operations
addRecurringTransaction,
updateRecurringTransaction,
deleteRecurringTransaction,
reorderRecurringTransactions,
};
};
