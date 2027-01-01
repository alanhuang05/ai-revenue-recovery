# Production readiness

Assessed on 31 December 2026.

| Use | Ready? |
| --- | --- |
| Demonstrating with synthetic documents | Yes |
| A supervised pilot with records entered by hand | Yes, on one trusted machine, with the customer's written permission |
| A pilot with automatic extraction | Not yet. Extraction has not been run against a live model. Complete [the live test](LIVE_EXTRACTION_TEST.md) first |
| Hosting, or several users | No |

## In place

- Listens on 127.0.0.1 only, rejects unknown hostnames, and blocks cross-site uploads and actions.
- Checks file type by content, limits size, and stores files under generated names outside any served folder.
- Shows documents as plain text. Nothing in them is executed.
- Treats document text as untrusted in prompts, validates responses against strict schemas, and checks quotations against the source. This reduces the effect of hostile text but cannot rule it out, which is why every record needs review.
- Refuses decisions and exports when results are out of date, and reopens decisions whose support changed.
- Keeps demonstration data out of business totals and labels it in exports.
- Scopes every read and write to one project, with tests.

## Not protected

- No sign-in. Anyone who can use the computer account can read everything.
- Files and the database are not encrypted by Quorent.
- The reviewer's name comes from a setting, so it is not proof of who decided.
- The audit log can be edited by anyone with access to the database file, and is deleted with the project.
- No independent security review has been done.

## Required before hosting

| Area | Work |
| --- | --- |
| Authentication | Sign-in with multi-factor and single sign-on, session management |
| Authorisation | Roles for operator, reviewer and read-only. Reviewer identity taken from the session, not from a setting |
| Tenant isolation | A tenant on every table, enforced by PostgreSQL row-level security as well as the services |
| Storage | Encrypted object storage with a key per tenant, short-lived access, malware scanning |
| Database | PostgreSQL, encryption at rest, tested migrations |
| Background work | A durable queue for parsing and extraction, with retries. Parsing in an isolated process with time and memory limits |
| Backups | Encrypted backups, restore tests, and deletion that reaches backups |
| Monitoring | Error tracking without customer content, uptime alerts, model cost and failure tracking |
| Audit | Tamper-evident log stored separately. It is currently deleted with the project |
| Abuse limits | Rate limits and quotas per user and tenant |
| Model provider | Data processing agreement, retention terms, regional processing, consent per tenant |
| Compliance | Privacy review, subprocessor list, incident response, independent penetration test |
| Web security | A nonce-based content security policy to replace inline script permission |

## Recommended order

1. Run three to five pilots locally and measure extraction accuracy on real contracts.
2. Extend the synthetic [evaluation](EVALUATION.md) with cases modelled on those pilots before changing prompts or models.
3. Add the billing models the pilots actually need. Time and materials is the likely first.
4. Add authentication, tenancy and PostgreSQL together, then host.
5. Add accounting integrations. They replace the coverage attestation with a direct check.
