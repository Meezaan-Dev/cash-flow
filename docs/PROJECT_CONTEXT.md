# Cash Flow Project Context

## Purpose

Cash Flow is a personal finance tracker for simple, private use. It runs on one server with `/dashboard` for desktop management and `/mobisite` for mobile-first transaction capture.

## Core MVP

The core app flow is:

1. Sign in.
2. Create at least one account.
3. Add income, expense, or transfer transactions.
4. Review dashboard totals and transaction history.
5. Use the Plan hub for category budgets and upcoming spending.
6. Import or export data when moving between files and the app.

Core features:

- Auth
- Accounts
- Transactions
- Transfers
- Dashboard
- Plan hub
- Import/export
- Categories and subcategories

Supporting features:

- Recurring transactions
- Wishlist bookmarks and payment-plan progress
- Reports
- Random private notes
- Filter preferences
- Privacy mode
- Marketing website components

## Product Shape

The friendly first-run path is:

1. Sign in.
2. Create at least one account in desktop admin.
3. Choose a main account for new transactions.
4. Add income/expense transactions from desktop or `/mobisite`.
5. Use saved recurring templates as quick-fill options, with monthly reminders only when a due prompt is wanted.
6. Review transaction history, balances, plans, recurring items, and reports from desktop.

Core capabilities include Firebase auth, multi-account management for debit/credit/savings/cash, optional credit limits, atomic income and expense writes, linked transfer records, confirmed balance updates through adjustment transactions, desktop dashboard/admin views, mobile transaction capture, planning projections, wishlist bookmarks, payment-plan progress, optional monthly due prompts, import/export, category management, filter preferences, reports, settings, privacy mode, and random notes.

The Plan hub presents category and optional subcategory budgets beside real spending and planned items. Draft budgets remain available for review and activation. Planned expenses and payment plans remain separate from real transactions: they feed projections and progress views, but real balances change only through transactions.

## Architecture Map

The app now follows an app-flow structure with domain logic separated from pages and shared app services:

- `apps/desktop/src/app/`: host app shell concerns such as routes, theme, and privacy mode.
- `apps/desktop/src/pages/`: route-level screens and page-specific dashboard, account, marketing, and mobisite components.
- `apps/desktop/src/domains/`: desktop domain logic, views, hooks, models, controllers, and contexts for accounts, transactions, budgets, planning, categories, recurring transactions, reports, and auth.
- `apps/desktop/src/shared/`: app-local shared logic such as filter preferences that are reused across multiple pages.
- `apps/mobisite/src/`: small mobile app mounted inside the host router at `/mobisite`.
- `packages/shared/src/`: Firebase, shared types, models, hooks, and date/currency/category utilities used across app shells.
- `packages/ui/src/`: shared UI package placeholder for reusable primitives as they are extracted.

Firebase data is scoped under `users/{userId}/` subcollections for accounts, transactions, budgets, planned expenses, payment plans, categories, recurring transaction templates, finance settings, savings goals, planning prompts, and random notes. Security rules validate ownership, allowed fields, enums, timestamps, money bounds, transfer metadata, budget lifecycle fields, planning fields, category shape, and random note length.

There is only one deployed SPA. `apps/mobisite` is internal separation, not a second server or separate deployment.

## Important Rules

- Accounts come before transactions in the user flow.
- Transaction writes that change balances must stay atomic through the Cloud Function ledger's Firestore transactions and `increment()`.
- Budget reorder writes must stay atomic so every document receives a consistent `displayOrder`.
- Planned expenses and payment plans must not mutate account balances directly; convert or link them through real expense transactions.
- Transfers are represented as two linked transaction records and two account balance updates.
- Transfer records must keep shared `transferId` and opposite `transferDirection` metadata.
- Recurring confirmations should store `recurringTransactionId` and `recurringOccurrenceDate`.
- Recurring confirmations use a deterministic server document ID so repeat requests for the same occurrence do not post twice.
- Liquid cash excludes credit capacity. Payday and affordability estimates are separate from actual balances and depend on entered commitments.
- Template-only recurring items omit frequency and expected date; new scheduled reminders are monthly.
- Balance corrections must use the normal atomic transaction write, never a direct balance overwrite.
- Keep data normalization in domain models and Firebase behavior in domain hooks.
- Use shared types from `apps/desktop/src/types/` or `packages/shared/src/` instead of redefining domain shapes in UI components.
- Keep the UI friendly and direct; do not turn the app into a marketing surface.
- Keep `/mobisite` intentionally small: add income/expense, quick-fill from recurring templates, and view the simple list.
- Use the route split to separate concerns: desktop manages the system; mobisite captures transactions quickly.

## Where To Start

- Run locally: `npm install`, then `npm run dev`.
- Understand the app shape: read [README.md](../README.md), then [flow.md](flow.md).
- Understand current engineering priorities: read [CODING_STANDARDS.md](CODING_STANDARDS.md).
- Check known test gaps and manual checks: read [TESTING.md](TESTING.md).
- Deploy safely: read [DEPLOYMENT.md](DEPLOYMENT.md).

## Future Work Bias

Prefer small changes that preserve the current feel of the app. When improving user experience, make the next useful action obvious before adding new features. When improving code, keep behavior stable and add tests around account balances, transaction history, import/export, and delete flows.
