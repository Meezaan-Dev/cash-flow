/**
 * @jest-environment node
 */
import {
	assertFails,
	assertSucceeds,
	initializeTestEnvironment,
	type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
	doc,
	deleteDoc,
	getDoc,
	serverTimestamp,
	setDoc,
	updateDoc,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';

const describeIfEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

describeIfEmulator('Firestore rules ledger boundary', () => {
	let testEnv: RulesTestEnvironment;

	const validAccount = {
		userId: 'alice',
		name: 'Main Account',
		type: 'debit',
		currency: 'ZAR',
		balance: 1000,
		createdAt: serverTimestamp(),
	};

	const validTransaction = {
		userId: 'alice',
		accountId: 'account-1',
		title: 'Groceries',
		amount: 250,
		type: 'expense',
		category: 'food',
		createdAt: serverTimestamp(),
	};

	beforeAll(async () => {
		testEnv = await initializeTestEnvironment({
			projectId: 'cash-flow-rules-test',
			firestore: {
				rules: readFileSync('firestore.rules', 'utf8'),
			},
		});
	});

	beforeEach(async () => {
		await testEnv.clearFirestore();
	});

	afterAll(async () => {
		await testEnv.cleanup();
	});

	const authedDb = (uid: string) => testEnv.authenticatedContext(uid).firestore();

	async function seedAliceLedger() {
		await testEnv.withSecurityRulesDisabled(async (context) => {
			const db = context.firestore();
			await setDoc(doc(db, 'users/alice/accounts/account-1'), validAccount);
			await setDoc(doc(db, 'users/alice/transactions/transaction-1'), validTransaction);
		});
	}

	it('prevents one user from reading another user account', async () => {
		await seedAliceLedger();

		await assertFails(getDoc(doc(authedDb('bob'), 'users/alice/accounts/account-1')));
	});

	it('allows account metadata updates while preserving balance', async () => {
		await seedAliceLedger();

		await assertSucceeds(
			updateDoc(doc(authedDb('alice'), 'users/alice/accounts/account-1'), {
				name: 'Daily Account',
			})
		);
	});

	it('blocks direct browser balance updates', async () => {
		await seedAliceLedger();

		await assertFails(
			updateDoc(doc(authedDb('alice'), 'users/alice/accounts/account-1'), {
				balance: 2000,
			})
		);
	});

	it('blocks direct browser account deletion', async () => {
		await seedAliceLedger();

		await assertFails(
			deleteDoc(doc(authedDb('alice'), 'users/alice/accounts/account-1'))
		);
	});

	it('blocks direct browser transaction creation', async () => {
		await assertFails(
			setDoc(
				doc(authedDb('alice'), 'users/alice/transactions/transaction-2'),
				validTransaction
			)
		);
	});

	it('allows safe transaction categorisation updates only', async () => {
		await seedAliceLedger();

		await assertSucceeds(
			updateDoc(doc(authedDb('alice'), 'users/alice/transactions/transaction-1'), {
				category: 'home',
				subcategory: 'supplies',
			})
		);
		await assertFails(
			updateDoc(doc(authedDb('alice'), 'users/alice/transactions/transaction-1'), {
				amount: 500,
			})
		);
	});

	it('scopes finance settings, goals, and checklist decisions to the owner', async () => {
		await assertSucceeds(setDoc(doc(authedDb('alice'), 'users/alice/financeSettings/default'), {
			userId: 'alice', paydayDay: 24, minimumBuffer: 500, monthlySavings: 100,
			spendableSavingsAccountIds: [], staleAfterDays: 7,
		}));
		await assertSucceeds(setDoc(doc(authedDb('alice'), 'users/alice/savingsGoals/goal-1'), {
			userId: 'alice', name: 'Emergency fund', accountId: 'savings',
			targetAmount: 1000, allocatedAmount: 250,
		}));
		await assertSucceeds(setDoc(doc(authedDb('alice'), 'users/alice/planningPrompts/travel'), {
			userId: 'alice', decision: 'irrelevant',
		}));
		await assertFails(getDoc(doc(authedDb('bob'), 'users/alice/savingsGoals/goal-1')));
		await assertFails(setDoc(doc(authedDb('bob'), 'users/alice/planningPrompts/travel'), {
			userId: 'bob', decision: 'covered',
		}));
	});

	it('validates effective recurring changes and settlement quotes', async () => {
		await assertSucceeds(setDoc(doc(authedDb('alice'), 'users/alice/recurringTransactions/salary'), {
			userId: 'alice', title: 'Salary', amount: 1000, type: 'income', category: 'salary',
			mode: 'scheduled', frequency: 'monthly', expectedDate: 24,
			futureAmount: 1200, futureAmountDate: '2027-01-24', createdAt: serverTimestamp(),
		}));
		await assertFails(setDoc(doc(authedDb('alice'), 'users/alice/recurringTransactions/bad'), {
			userId: 'alice', title: 'Salary', amount: 1000, type: 'income', category: 'salary',
			mode: 'scheduled', frequency: 'monthly', expectedDate: 24,
			futureAmount: 1200, createdAt: serverTimestamp(),
		}));
		await assertSucceeds(setDoc(doc(authedDb('alice'), 'users/alice/paymentPlans/plan-1'), {
			userId: 'alice', itemName: 'Bike', originalTotal: 2000, basePaidAmount: 0,
			linkedTransactionIds: [], status: 'active', createdAt: serverTimestamp(),
			settlementQuoteAmount: 1500, settlementFees: 50, settlementQuoteValidUntil: '2027-01-31',
		}));
	});
});
