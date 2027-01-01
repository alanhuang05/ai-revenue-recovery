# Production readiness

RevenueLens is ready to demonstrate and to run supervised pilots on one trusted machine. It is not ready to host.

## In place

- Listens on 127.0.0.1 only, rejects unknown hostnames, and blocks cross-site uploads and actions.
- Checks file type by content, limits size, and stores files under generated names outside any served folder.
- Shows documents as plain text. Nothing in them is executed.
- Treats document text as untrusted in prompts, validates responses against strict schemas, and checks quotations against the source. This reduces the effect of hostile text but cannot rule it out, which is why every record needs review.
- Scopes every read and write to one project, with tests.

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
2. Build a labelled evaluation set from those pilots, with permission, before changing prompts or models.
3. Add the billing models the pilots actually need. Time and materials is the likely first.
4. Add authentication, tenancy and PostgreSQL together, then host.
5. Add accounting integrations. They replace the coverage attestation with a direct check.
