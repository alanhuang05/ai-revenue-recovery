# Reconciliation rules

Implemented in `src/lib/reconcile.ts`, a pure function with no database or model access. Tests are in `tests/reconcile.test.ts`.

## Order of work

1. **Apply amendments.** Only those confirmed as executed, with confirmed terms and a clear effect, change anything.
2. **Allocate invoice lines.** Draft, void, excluded and foreign-currency lines are ignored. Credits are negative. A line covering several obligations needs explicit amounts.
3. **Check the billing condition** for each obligation.
4. **Compare** the expected amount with the net invoiced amount.
5. **Check what would undermine the result.** Any blocker turns it into insufficient evidence.

## Findings

| Type | When | Counted |
| --- | --- | --- |
| Missed milestone invoice | Condition met, no matching invoice line, original agreement | Yes |
| Unbilled approved amendment | The same, for an executed amendment | Yes |
| Underbilled obligation | Condition met, matching lines net to less than the amount | Yes |
| Insufficient evidence | A shortfall exists but at least one blocker applies, or an amendment's status is not established | No |
| Scope exposure | Work flagged as outside scope and not linked to an obligation, or linked only to an amendment marked not executed | No, and no amount is shown |

An amount never exceeds the contractual amount. Over-invoicing is shown in the statement, not as a finding.

## When a billing condition is met

| Trigger | Met when |
| --- | --- |
| Customer acceptance | A linked record shows unconditional acceptance within the period, with no later rejection |
| Delivery completed | A linked record shows completion within the period |
| Calendar date | The date falls within the period |
| Agreement executed | The document is confirmed as executed |

If there is no evidence and the target date has not passed, the obligation is *not yet invoiceable* and produces no finding. If the work appears finished or overdue without acceptance, the result is insufficient evidence.

## Blockers

- The agreement is not confirmed as executed, or its terms are not confirmed.
- The amount, currency, trigger or condition date is unknown.
- A pending or ambiguous amendment may change the obligation.
- The export is not attested as complete, does not cover the date, or has failed rows not dealt with.
- An unmatched invoice line has the same amount or names the obligation.
- An invoice line is shared without a valid split.
- The supporting quotation was not found in its source and no one has confirmed the record.

## Totals

- **Potential:** counted findings awaiting a decision, including deferred ones.
- **Confirmed:** confirmed by a person and not yet resolved.
- **Resolved:** confirmed, then invoiced or settled.
- Dismissed and no-longer-detected findings are excluded.

The statement always balances:

contracted = invoiced against obligations + potentially missed + needs evidence + not yet invoiceable − over-invoiced

## Running again

Every change to a reconciliation input raises the project's version number. Results from an earlier version are out of date: they cannot be decided, exported or counted in dashboard totals, and a printed report is marked on every page. The services enforce this, not only the screens.

Each finding is tied to one obligation or one scope record, so a re-run updates it. If it is no longer detected, it is kept as history and not counted. A resolved finding stays resolved once its invoice appears.

Each run also stores what the finding rests on. A reviewed finding goes back to needs review when any of this changes, even if the amount is the same:

| Reopens the finding | Does not reopen it |
| --- | --- |
| Type, amount, or state of the billing condition | The same records, run again |
| Contract terms: amount, trigger, condition, due date, quotation, execution status | References, descriptions, clause numbers, titles and notes |
| Delivery or acceptance evidence added, removed or changed | The same evidence uploaded again |
| Invoice lines or their allocation | Unrelated documents and invoices |
| A confirmed record, link or quotation that no longer is | A record or link that gains confirmation |
| A shorter attested coverage period | A longer one |
| The finding disappeared and came back | |

The earlier decision stays in the history, followed by an entry that gives the reason. Decisions made before this was stored reopen if any record has changed since.

## Gaps that stop a claim

- If only part of an invoice line is allocated, the rest may cover another obligation. An amount that matches it becomes insufficient evidence.
- A fee that is billable on signature is not eligible until a person confirms execution.
- An executed amendment with no recorded terms is reported as a limitation, and beside every missed amount.
