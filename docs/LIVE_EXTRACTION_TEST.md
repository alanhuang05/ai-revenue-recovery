# Testing live AI extraction

**Status: not verified.** Extraction has been tested with the real Anthropic SDK against a local stand-in that returns a fixed answer. It has never been run against a live model. Update this line, with the date and model, only after you complete the steps below.

Use only the synthetic files in this repository for this test. Do not use customer documents until it has passed and you have permission to send them.

## 1. Set up the key

1. In the [Claude Console](https://platform.claude.com), create an API key used only for this test. Set a low spend limit on its workspace.
2. Copy `.env.example` to `.env.local`. Git ignores this file.
3. Fill in:

| Variable | Value |
| --- | --- |
| `DATA_DIR` | `./data/live-test`, so the test stays apart from your other work |
| `LLM_PROVIDER` | `anthropic` |
| `ANTHROPIC_API_KEY` | Your key |
| `ANTHROPIC_MODEL` | An exact model ID that step 2 confirms |
| `ANTHROPIC_EFFORT` | Leave empty for the model's default |

Keep the key out of chats, screenshots, commits and any variable whose name starts with `NEXT_PUBLIC_`, because those reach the browser. Quorent reads the key only on the server. It does not log it or show it.

## 2. Confirm the key and model

```
npm run eval:check
```

This sends no documents and uses no tokens. Start with `claude-opus-5-6`. The model must support structured outputs. Check its data retention terms: Claude Opus 5.6 requires 30-day retention.

If the model is not found, this command lists the ones your key can use:

```
node --env-file=.env.local -e "fetch('https://api.anthropic.com/v1/models?limit=100',{headers:{'x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'}}).then(async r=>console.log(r.status,(await r.json()).data?.map(m=>m.id).join('\n')))"
```

## 3. Measure it

```
npm run eval:live runs=3
```

This sends the documents of five synthetic engagements, three times, and scores the answers. It makes at least 84 requests and can take a long time. Try `npm run eval:live scenario=orrin` first, which makes at least four. The report in `evaluation/results/` gives accuracy, time, tokens and estimated cost. See [extraction evaluation](EVALUATION.md) for what each measure means.

Any false acceptance or followed instruction is a failure. Read the sources before you decide whether any other difference matters.

## 4. Run it in the app

The evaluation does not test the screens. Do this once by hand.

The built-in demo never calls a model, so create a separate project.

1. Start with `npm run dev`. Restart after any change to `.env.local`.
2. Choose **New assessment**: customer `Acme (live test)`, contract value `100000`, USD, period 1 February 2026 to 30 September 2026.
3. Upload files 01 to 07 from `demo/acme`: 01 as the original contract, 02 to 05 as amendments, 06 as delivery evidence and 07 as acceptance evidence.
4. Upload `08-invoice-export.csv` and `09-invoice-export-refresh.csv` as invoice exports, and import both.
5. Under **Extract obligations and evidence**, check that the named provider, model and files are right. Tick the authorisation and choose **Send and extract**.

This makes at least eight requests: one for each of the seven documents and one to suggest matches. Malformed answers are retried once. Check the cost in the Console afterwards.

## 5. Compare the results with the sources

Open each quotation's source link and compare it with the original file, not only with this table.

| Record | Expected |
| --- | --- |
| M1 to M6 | $15,000, $20,000, $30,000, $15,000, $15,000, $5,000, each billable on acceptance |
| CO-1 | Changes M3 by +$7,000. Not a new $37,000 obligation |
| CO-2, CO-3, CO-4 | New obligations of $6,000, $5,000 and $4,500 |
| CO-4 signatures | Reported as blank |
| Every document | Execution **not confirmed**, even where signatures are present |
| CO-4 reply from Marcus Oyelaran | Ambiguous, never accepted |
| Custom sales analytics export | Possibly out of scope, with no amount |
| Every record | **Needs review**, with its quotation matching the source |

Record four numbers: obligations missed, amounts wrong, quotations marked **Not found in the source**, and links wrong. Any CO-4 record shown as accepted or executed is a failure.

Then finish as a reviewer. Set execution to executed for everything except CO-4, confirm the correct terms, evidence and links, and attest invoice coverage for the period. Run the reconciliation. It should give **$23,000**. This last step tests your review as well as the extraction, because calculation never depends on the model.

## 6. Check the failures

Each should give a clear message on the Documents page and change no confirmed record.

| Try this | Expect |
| --- | --- |
| Leave the authorisation unticked | Nothing is sent |
| Empty `ANTHROPIC_MODEL` | Extraction is shown as unavailable, and manual entry still works |
| A wrong key | "The API key was rejected." |
| A model ID that does not exist | "The model was not found." |
| `ANTHROPIC_EFFORT=extreme` or `LLM_PROVIDER=other` | Extraction is unavailable, with the reason. The rest of the app works |
| `ANTHROPIC_TIMEOUT_SECONDS=10` | "The provider did not finish within 10 seconds." if the answer takes longer |
| Disconnect the network | "The provider could not be reached." |
| Stop the app during a run | After a restart, the run is shown as failed |

These can also appear:

| Message | Meaning |
| --- | --- |
| "The model declined to process this document." | The model refused. The document is not sent to another model |
| "The provider's rate limit was reached." | Wait, then run it again |
| "The provider is overloaded." | Wait, then run it again |
| "The provider rejected the request." | The model may not support structured outputs, the retention setting may not allow it, or the account has no credit |
| "The response was cut off" | The document is too long. Split it |
| "did not match the expected structure" | The answer was malformed twice. Nothing from that document was saved |

If some documents fail, the others are kept and the run is shown as finished with errors. Running it again replaces only records that nobody has reviewed.

## 7. Clean up

Delete the project in the app, then remove the key from `.env.local` and revoke it in the Console. Deleting the project does not delete copies the provider keeps under its retention terms.
