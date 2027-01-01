# Pilot operator guide

How to run a retrospective revenue assessment for a software consulting firm.

## Before you start

- Agree in writing what you will review, who sees the results, and when you will delete the data.
- If you plan to use automatic extraction, complete the [live extraction test](LIVE_EXTRACTION_TEST.md) with synthetic documents first.
- Get explicit permission before sending documents to a model provider. If you do not have it, leave the provider unconfigured and enter records by hand.
- Choose one finished or mature fixed-fee project with milestones and at least one change order. Avoid time and materials work.
- Use an encrypted machine that only you can access.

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
9. **Run the reconciliation**, then work through insufficient evidence first. Resolving it often changes the other findings.

## Review with the customer

- Go through potential findings with the finance lead and the project lead together. Finance knows about discounts, and delivery knows about informal agreements.
- Confirm only what they agree was billable and not invoiced. Dismiss with a reason. Defer if someone needs to check.
- Say "potentially missed billing", not "lost revenue". Invoiced does not mean paid, and a finding is not a legal claim.
- Present scope exposure as a process observation, not as money owed.
- The customer decides whether to invoice. Quorent does not contact anyone or create invoices.

## Record for each pilot

- Hours spent, by step.
- Findings confirmed and dismissed, and why.
- Extraction errors: missed obligations, wrong amounts, wrong links.
- Amounts later invoiced.

The share of findings confirmed and the time spent are the main evidence for whether the product works.

## Finish

Save the report as PDF and export the CSV. Delete the project when the agreed period ends, and remove any copies you made.
