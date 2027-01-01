# Quorent

Local, single-operator app that reconciles contracts, delivery evidence and invoices. Read `docs/ARCHITECTURE.md` first and `docs/RECONCILIATION_RULES.md` before touching the engine. For anything visible, read `docs/BRAND.md`.

## Commands

- `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`
- `npm run build` before `npm run test:e2e`, which tests the production build
- `npm run db:generate` after changing `src/server/db/schema.ts`. Never edit a migration that has been applied
- `npm run brand:build` after changing the logo shapes
- `npm run demo:build` after changing demo documents. Commit the files and `src/demo/manifest.json` together

## Rules

- The model never produces a total, a difference or a finding. Money is calculated only in `src/lib`.
- Money is integer minor units. Parse with `parseMoney`, add with `sumMinor`, never `parseFloat` or `Number` on an amount.
- `src/lib` stays free of database, network and framework imports. ESLint enforces this.
- Every service function takes `projectId` and filters by it. Add an isolation test for new record types.
- Any change to a reconciliation input calls `inputsChanged`, so old results are marked out of date.
- Extraction never sets execution status or confirms a record. Only a person does.
- When evidence is incomplete, return `insufficient_evidence`. Do not widen what counts as missed billing without a test for the false-positive case.
- Never log document text, or put it in audit events or error messages.
- Any new external call needs explicit operator authorisation in the interface.
- The public page takes its figures from `src/demo/showcase.ts`. Never type an amount into it.
- The demo must reconcile to $23,000 in `tests/demo.test.ts`.
