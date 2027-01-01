# Pilot operator guide

How to run a retrospective revenue assessment for a software consulting firm.

Quorent suits software consultancies, development agencies and professional services firms that run fixed-fee projects.

## Get permission first

Do not upload anything until the customer has agreed in writing to:

- which documents you will review, and who will see the results
- where they are kept: on one named, encrypted computer
- whether they may be sent to a model provider, which one, and how long it keeps them
- when you will delete everything

Check that the documents may be shared at all. Contracts often restrict it, and emails can contain personal data.

Tell the customer about these limits before they agree. Quorent has no sign-in, does not encrypt files itself, records the reviewer's name from a setting, and has had no independent security review. It holds no security certification.

## Before you start

- Choose one finished or mature fixed-fee project with milestones and at least one change order. Avoid time and materials work.
- Use an encrypted computer that only you can access. Keep Quorent on its local address.
- Without permission for a model provider, leave the provider unconfigured and enter records by hand.
- With permission, complete the [live extraction test](LIVE_EXTRACTION_TEST.md) on synthetic documents first. Until then, treat automatic extraction as unproven.
- Copy the [results template](PILOT_RESULTS_TEMPLATE.md) and start timing.

## Ask for

1. The executed contract or statement of work, and every change order, signed or not.
2. Delivery records, such as release notes, status reports or a milestone tracker.
3. Customer acceptance emails or sign-off forms. Save emails as TXT or PDF.
4. A full export of the customer's invoices **and credit notes**, including drafts and voids, from the project start to today.

Ask finance one question and write down the answer: *does this export contain every invoice and credit for this customer, under every entity and system?*

## Run the assessment

1. **Create the assessment.** Enter the original contract value before amendments. The report warns you if the recorded terms do not add up to it.
2. **Upload documents** and check the extracted text of each contract. Fix unreadable files now.
3. **Import invoices.** Check the date format and deal with failed rows.
4. **Extract**, or enter the records by hand.
5. **Review obligations.** Compare each amount, trigger and quotation with the source. Set execution status only after you have seen the signed copy, and note what you saw. For each change order, check whether it adds, replaces or changes an amount.
6. **Review evidence.** Confirm that each acceptance names the right milestone and is unconditional.
7. **Match invoice lines.** Match or mark as unrelated every line. An unmatched line is the most common cause of a false finding.
8. **Attest coverage** using the answer from finance.
9. **Run the reconciliation.** The overview lists anything still open. Then work through insufficient evidence first. Resolving it often changes the other findings.
10. **Run it again after every change.** Findings cannot be decided, and reports cannot be exported, while they are out of date. If a finding you already decided reopens, read the reason in its history.

If an extracted amendment is wrong, correct it. Rejecting it removes a signed change from the calculation, which can create a false finding.

## Review with the customer

- Go through potential findings with the finance lead and the project lead together. Finance knows about discounts, and delivery knows about informal agreements.
- Confirm only what they agree was billable and not invoiced. Dismiss with a reason. Defer if someone needs to check.
- Say "potentially missed billing", not "lost revenue". Invoiced does not mean paid, and a finding is not a legal claim.
- Present scope exposure as a process observation, not as money owed.
- The customer decides whether to invoice. Quorent does not contact anyone or create invoices.

## Record the results

Fill in the [results template](PILOT_RESULTS_TEMPLATE.md) during the work, not afterwards.

Keep three amounts apart: **confirmed missed billing**, **later invoiced** and **cash received**. A confirmed finding is an agreed discrepancy. It is not recovered money, and the pilot must not be described that way. Ask finance for the other two, usually 60 to 90 days later.

Never combine figures from the demo or the synthetic evaluation with pilot results.

The share of findings confirmed and the time spent are the main evidence for whether the product works.

## Finish

Save the report as PDF and export the CSV. Delete the project when the agreed period ends, and remove any copies you made.
