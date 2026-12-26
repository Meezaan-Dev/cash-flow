import { fromCents, toCents } from '../utils/money';
import type { ForecastEvent } from './paydayForecast';

export interface AnnualMonth {
	month: string;
	income: number;
	commitments: number;
	savings: number;
	endingCash: number;
}

export const buildAnnualMonths = (startingCash: number, events: ForecastEvent[], startKey: string, endKey: string): AnnualMonth[] => {
	const months: AnnualMonth[] = [];
	let balance = toCents(startingCash);
	const byMonth = new Map<string, ForecastEvent[]>();
	for (const event of events) {
		if (event.date < startKey || event.date > endKey) continue;
		const month = event.date.slice(0, 7);
		byMonth.set(month, [...(byMonth.get(month) ?? []), event]);
	}
	const [year, month] = startKey.slice(0, 7).split('-').map(Number);
	for (let index = 0; index < 12; index += 1) {
		const date = new Date(year, month - 1 + index, 1, 12);
		const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
		const monthEvents = byMonth.get(key) ?? [];
		const income = monthEvents.filter((event) => event.amount > 0)
			.reduce((sum, event) => sum + toCents(event.amount), 0);
		const savings = monthEvents.filter((event) => event.source === 'savings')
			.reduce((sum, event) => sum - toCents(event.amount), 0);
		const commitments = monthEvents.filter((event) => event.amount < 0 && event.source !== 'savings')
			.reduce((sum, event) => sum - toCents(event.amount), 0);
		balance += income - commitments - savings;
		months.push({ month: key, income: fromCents(income), commitments: fromCents(commitments),
			savings: fromCents(savings), endingCash: fromCents(balance) });
	}
	return months;
};
