# Financial planning calculations

The desktop Plan hub has payday, affordability, annual, and savings-goal views. These are estimates over the existing ledger; only actual income, expense, and transfer transactions change account balances. `/mobisite` remains a capture surface.

## Position

- **Liquid cash** includes debit and cash balances. A savings balance is included only when its account is selected as spendable in the payday preferences. Credit limits are displayed separately as credit capacity.
- **Safe to spend** is the lowest projected liquid balance before the next payday, less the user's minimum buffer, floored at zero. It reserves upcoming recurring expenses, planned expenses, remaining published budget allowance, and the unfulfilled savings target. A budget with a dated item in the same category reserves only the greater amount. The calculation is in integer cents.
- The account's `lastConfirmedAt` is set when the user reconciles its balance. Missing or old confirmation marks estimates as stale. Failed data subscriptions block the payday and affordability result rather than showing a valid-looking zero.

## Expected and hypothetical items

Recurring templates can have a start date, end date, and one future amount change. Confirmed occurrences remain real transactions with their recorded amount. The server uses a deterministic ID per recurring template and date to prevent a repeated confirmation from adding a second transaction. Older confirmations with legacy random IDs are not retroactively deduplicated.

Published budgets are allowances, not cash. The long-horizon engine reserves each published budget for its own dated period; it does not assume a single monthly budget repeats forever. Planned items with `planned` status enter the forecast; wishlist items do not. A planned item can explicitly link to the recurring commitment that covers it, preventing a duplicate reserve when that commitment occurs in the forecast window. A considered affordability option stays in memory and is never posted to Firestore. Minimum, expected, and maximum costs use the same baseline. One optional monthly adjustment is tested as explicit dated events.

Savings goals allocate portions of existing savings account balances. They never add assets or increase net worth. A goal allocation can become larger than its account balance after later spending; the UI flags that condition.

The annual view aggregates the same expected events by month. Irregular-cost checklist decisions are saved per user and do not add obligations automatically. A settlement comparison requires an entered official quote, fees, and validity date. The payment plan's remaining scheduled total is not treated as outstanding principal.

## Current limits and data review

Estimates rely on manually maintained balances and commitments. They do not infer an unrecorded salary, bill, credit-card payment, or future budget. The current first-page transaction subscription reflects removals; older pages remain a one-time load. Before making historical money migrations, audit existing fractional-cent values, currencies, credit balance signs, reconciliation frequency, and repayment categorisation. Date input defaults use local calendar days; older stored timestamps retain their existing meaning.
