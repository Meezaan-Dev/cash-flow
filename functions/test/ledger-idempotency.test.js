const { test } = require('node:test');
const { strictEqual } = require('node:assert');

test('confirming one recurring occurrence twice applies one balance change', async () => {
	const firebasePath = require.resolve('../lib/firebase');
	const ledgerPath = require.resolve('../lib/ledger');
	const originalFirebase = require.cache[firebasePath];
	const originalLedger = require.cache[ledgerPath];
	const records = new Map();
	let balanceChanges = 0;
	const ref = (path) => ({ path, collection: (name) => ref(`${path}/${name}`),
		doc: (id = 'random-id') => ref(`${path}/${id}`), id: path.split('/').at(-1) });
	const transaction = {
		get: async (document) => ({ exists: document.path.endsWith('/account-1') || records.has(document.path),
			data: () => records.get(document.path) }),
		set: (document, data) => records.set(document.path, data),
		update: () => { balanceChanges += 1; },
	};
	require.cache[firebasePath] = { id: firebasePath, filename: firebasePath, loaded: true,
		exports: {
			db: { collection: (name) => ref(name), runTransaction: async (callback) => callback(transaction) },
			FieldValue: { increment: (amount) => amount },
			Timestamp: { now: () => new Date() },
		} };
	delete require.cache[ledgerPath];
	try {
		const { addLedgerTransaction } = require(ledgerPath);
		const input = { type: 'expense', accountId: 'account-1', title: 'Rent', category: 'housing',
			amount: 800, recurringTransactionId: 'rent', recurringOccurrenceDate: '2027-02-24' };
		const first = await addLedgerTransaction('alice', input);
		const second = await addLedgerTransaction('alice', input);
		strictEqual(first, second);
		strictEqual(balanceChanges, 1);
		strictEqual(records.size, 1);
	} finally {
		if (originalFirebase) require.cache[firebasePath] = originalFirebase;
		else delete require.cache[firebasePath];
		if (originalLedger) require.cache[ledgerPath] = originalLedger;
		else delete require.cache[ledgerPath];
	}
});
