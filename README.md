# Quorent

Quorent compares what a contract allows you to bill, what was delivered and accepted, and what was invoiced. It reports the differences with quotations from the source documents, and a person decides on each one.

This is a local validation build for one operator. It has no sign-in and must not be exposed to a network. See [production readiness](docs/PRODUCTION_READINESS.md).

## Start

Requires Node.js 22.18 or later.

```
npm install
npm run dev
```

Open http://127.0.0.1:3000 and choose **Explore the demo**. No API key or configuration is needed. The database is created on first use in `data/`.

For a faster production build, run `npm run build` and then `npm start`.

## Demo project

The demo is a fictional engagement in `demo/acme`: a contract, four change orders, a delivery log, acceptance emails and two invoice exports. The files go through the same parsers, checks and reconciliation as real files. Only the model call is replaced by prepared results, and the review decisions already made are attributed to a simulated reviewer.

| | |
| --- | --- |
| Contract $100,000 plus executed changes $18,000 | $118,000 |
| Invoiced, net of a credit | $90,000 |
| M4 accepted, not invoiced | $15,000 |
| CO-2 accepted, not invoiced | $6,000 |
| M2 invoiced below the contract | $2,000 |
| M6 not yet invoiceable | $5,000 |
| **Potentially missed billing** | **$23,000** |

CO-4 ($4,500) has blank signatures and an ambiguous reply, so it is listed as insufficient evidence. A custom analytics export built without a change order is listed as scope exposure. Neither is counted.

To change the demo documents, edit `scripts/build-demo-fixtures.ts` and `src/demo/fixtures.ts`, then run `npm run demo:build`.

## Configuration

Copy `.env.example` to `.env.local` and restart.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `./data` | Database and uploaded files |
| `OPERATOR_NAME` | `Local operator` | Name recorded against decisions |
| `MAX_UPLOAD_MB` | `15` | Size limit for one file |
| `LLM_PROVIDER` | empty | `anthropic` turns on automatic extraction |
| `ANTHROPIC_API_KEY` | empty | Required with the provider |
| `ANTHROPIC_MODEL` | empty | Required with the provider, for example `claude-opus-5-6` |
| `ANTHROPIC_EFFORT` | model default | `low`, `medium`, `high`, `xhigh` or `max` |
| `ANTHROPIC_TIMEOUT_SECONDS` | `600` | Longest wait for one request, from 10 to 3600 |
| `ALLOWED_HOSTS` | empty | Extra hostnames that may reach the app |

### Automatic extraction

With a provider configured, the Documents page lists exactly which files will be sent, and to which provider and model. Each run needs its own authorisation, which is recorded. If the model declines a document, the run reports it. Nothing is rerouted to another model.

Check your provider agreement and data retention terms before sending customer documents. Some models have minimum retention periods: Claude Opus 5.6, for example, requires 30-day retention.

Without a provider, enter obligations and evidence by hand. Reconciliation works the same way.

A mistake in these settings is explained on the Documents page and turns extraction off. The rest of the app keeps working.

## When records change

Any change to documents, obligations, evidence, invoices or coverage makes the findings out of date. Until you run the reconciliation again, findings cannot be decided or exported, and the project is left out of dashboard totals. A reviewed finding reopens, with the reason, if its terms, evidence or invoice lines changed. See [the rules](docs/RECONCILIATION_RULES.md#running-again).

The demo has its own section on the dashboard and never counts towards the totals. Totals are shown per currency.

## Input files

| Type | Notes |
| --- | --- |
| PDF | Needs selectable text. Scans are reported as unreadable because there is no text recognition |
| DOCX | Text, headings and tables. Comments and tracked changes are not read |
| TXT | UTF-8 or Windows-1252 |
| CSV | Invoice exports only |

### Invoice CSV

One row per invoice line, with a header row. Column names can differ, because you confirm the mapping before import.

```csv
invoice_number,invoice_date,type,line_number,line_description,amount,currency,status
INV-2041,2026-03-02,Invoice,1,"Milestone M1: Discovery","15,000.00",USD,Paid
CN-0007,2026-06-22,Credit note,1,"Credit against INV-2063","-1,500.00",USD,Applied
```

- Required: invoice number, date, line description and amount. Use amounts before tax if contract amounts exclude tax.
- Dates can be `2026-03-31`, `03/31/2026` or `31/03/2026`. You choose the format.
- Amounts use a decimal point. Credits can be negative, in parentheses or marked by type.
- Draft and void invoices are imported but not counted as billed.
- An invoice already in the project is skipped. The same number with different lines is refused and reported.

## Data handling

- Files and the database stay in `DATA_DIR`. Uploaded files get generated names and are never served back. The app shows only extracted text.
- Data leaves the machine only when you authorise an extraction.
- Removing a document deletes its file, text and every record taken from it. Deleting a project deletes everything, including its audit log. SQLite overwrites deleted content. Your own backups, disk snapshots and the model provider's copies are not affected.
- Files are not encrypted by Quorent. Use full-disk encryption.
- Logs contain error types, never document content.
- New databases are named `quorent.db`. A `revenuelens.db` file, from before the product was renamed, is still used where it is.

## Tests

| Command | Covers |
| --- | --- |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Browser tests at desktop and mobile sizes. Run `npm run build` first, and `npx playwright install chromium` once |
| `npm run eval` | Offline check of the extraction evaluation. Uses no model |
| `npm run check` | All of the above |

`npm run dev` and the tests need no network access. To retake the review screenshots, start the app on an empty `DATA_DIR` and run `node scripts/review-screenshots.mjs <address>`. They go to `review/`, which Git ignores.

### Extraction evaluation

| Command | What it does |
| --- | --- |
| `npm run eval:check` | Checks your key and model. Sends no documents |
| `npm run eval:live` | Sends the synthetic documents to the configured provider and scores the results. Billed to your account |

Reports go to `evaluation/results/`, which Git ignores. See [extraction evaluation](docs/EVALUATION.md).

No test makes an external request. The Anthropic integration is tested with the real SDK against a local stand-in, so **extraction quality with a live model has not been measured**. See [testing live extraction](docs/LIVE_EXTRACTION_TEST.md) before using it.

## Known limitations

- Fixed amounts only. Time and materials, retainers, usage fees, rate cards and expenses are not modelled.
- One currency per project, with no conversion and no tax handling.
- Obligation amounts count as billable in full once their condition is met. Percentage completion is not modelled.
- Text layout is lost in parsing, so complex PDF tables may need manual correction.
- An invoice's lines share one status.
- Extraction runs inside the app. Stopping the app interrupts it, and you need to start it again.
- Invoice completeness rests on your attestation. Quorent cannot check it.

## More

- [Pilot operator guide](docs/PILOT_GUIDE.md)
- [Reconciliation rules](docs/RECONCILIATION_RULES.md)
- [Architecture, including extraction](docs/ARCHITECTURE.md)
- [Pilot results template](docs/PILOT_RESULTS_TEMPLATE.md)
- [Extraction evaluation](docs/EVALUATION.md)
- [Testing live extraction](docs/LIVE_EXTRACTION_TEST.md)
- [Brand and interface](docs/BRAND.md)
- [Production readiness](docs/PRODUCTION_READINESS.md)
