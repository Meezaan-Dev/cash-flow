/** Financial calculations use integer cents while persisted amounts remain rand. */
export const toCents = (amount: number): number => Math.round(amount * 100);

export const fromCents = (cents: number): number => cents / 100;

export const sumMoney = (amounts: number[]): number =>
	fromCents(amounts.reduce((sum, amount) => sum + toCents(amount), 0));

export const hasCentPrecision = (amount: number): boolean =>
	Number.isFinite(amount) && Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-7;
