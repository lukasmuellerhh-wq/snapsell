# Feature Index

> Central tracking for all features. Updated by skills automatically.

## Status Legend
- **Planned** - `/requirements` done, spec written, architecture not yet designed
- **Architected** - `/architecture` done, tech design approved, ready to build
- **In Progress** - `/frontend` or `/backend` active or completed, not yet in QA
- **In Review** - `/qa` active, testing in progress
- **Approved** - `/qa` passed, no critical/high bugs, ready to deploy
- **Deployed** - `/deploy` done, live in production

## Features

| ID | Feature | Status | Spec | Created |
|----|---------|--------|------|---------|
| PROJ-1 | AI Item Analysis from Photos | Deployed | [PROJ-1-ai-item-analysis.md](PROJ-1-ai-item-analysis.md) | 2026-04-11 |
| PROJ-2 | Item Inventory (Cloud CRUD) | Deployed | [PROJ-2-item-inventory.md](PROJ-2-item-inventory.md) | 2026-04-11 |
| PROJ-3 | Listing Photo Management (Cloud Storage) | Deployed | [PROJ-3-listing-photo-management.md](PROJ-3-listing-photo-management.md) | 2026-04-11 |
| PROJ-4 | AI Price Suggestion (Live Web Search) | Deployed | [PROJ-4-ai-price-suggestion.md](PROJ-4-ai-price-suggestion.md) | 2026-04-11 |
| PROJ-5 | Kleinanzeigen.de Publishing | In Review | [PROJ-5-kleinanzeigen-publishing.md](PROJ-5-kleinanzeigen-publishing.md) | 2026-04-11 |
| PROJ-9 | User Authentication & Cloud Backend | Deployed | [PROJ-9-user-auth-cloud-backend.md](PROJ-9-user-auth-cloud-backend.md) | 2026-04-11 |
| PROJ-6 | Item Status Tracking | Planned | [PROJ-6-item-status-tracking.md](PROJ-6-item-status-tracking.md) | 2026-04-11 |
| PROJ-7 | eBay Integration | Planned | [PROJ-7-ebay-integration.md](PROJ-7-ebay-integration.md) | 2026-04-11 |
| PROJ-8 | Vinted Integration | Deployed | [PROJ-8-vinted-integration.md](PROJ-8-vinted-integration.md) | 2026-04-11 |

<!-- Add features above this line -->

| PROJ-10 | Structured Logging & Debug Access | Deployed | [PROJ-10-logging-debug-access.md](PROJ-10-logging-debug-access.md) | 2026-04-21 |

## Next Available ID: PROJ-11

## Bug Backlog

> Bugs found during testing or use. To add: "add to bug backlog: ...". To fix: "fix bug BUG-X".

| ID | Related Feature | Bug | Severity | Status |
|----|----------------|-----|----------|--------|
| BUG-1 | PROJ-5 (Kleinanzeigen Publishing) | On iPhone Safari, saving Kleinanzeigen credentials fails with "Fehler beim Speichern der Zugangsdaten" — crypto.subtle unavailable on non-HTTPS origins | Medium | Fixed |

| BUG-2 | PROJ-3 (Photo Management) | Photos not visible on iPhone Safari — MinIO presigned URLs use localhost which resolves to the phone, not the server | High | Fixed |

| BUG-3 | PROJ-10 (Structured Logging) | Dozzle v8+ (`latest`) no longer supports `DOZZLE_USERNAME`/`DOZZLE_PASSWORD` env vars for `simple` auth — requires `users.yml`. Dozzle would start without authentication, exposing logs on LAN. | Medium | Fixed |
| BUG-4 | PROJ-8 (Vinted Integration) | `VintedFieldsSheet` size dropdown: `SelectItem value=""` for section headers conflicts with initial empty state — Radix UI Select may show header text instead of "Größe wählen…" placeholder | Medium | Fixed |
| BUG-5 | PROJ-8 (Vinted Integration) | `VintedFieldsSheet` stale state on re-open — `useState` only initializes from props once; saved brand/size/color won't reflect in sheet if reopened after first publish | Medium | Fixed |
| BUG-6 | PROJ-8 (Vinted Integration) | No clipboard/deep-link fallback in Vinted failure state — spec requires same pattern as Kleinanzeigen "Manuell öffnen" option | Low | Backlog |
| BUG-7 | PROJ-5 (Kleinanzeigen Publishing) | `publish.test.ts` "service unreachable" test is flaky — relies on port 9999 being unreachable, but something on the machine responds there, causing the test to receive 400 instead of 503. Fix: mock fetch instead of relying on port availability. | Low | Backlog |

<!-- Next Available Bug ID: BUG-8 -->

## Improvements Backlog

> Small improvements to existing features. To add: "add improvement to backlog: ...". To implement: "implement improvement IMPR-X".

| ID | Related Feature | Improvement | Status |
|----|----------------|-------------|--------|
| IMPR-1 | PROJ-1 (AI Item Analysis) | Generate more natural-sounding descriptions — casual tone like "Hey, ich verkaufe xy..." with a fixed closing sentence that this is a private sale (e.g. "Privatverkauf, keine Garantie oder Rücknahme.") | Done |
| IMPR-2 | PROJ-4 (AI Price Suggestion) | Links to the price analysis sources persist and are shown in the item overview, so the user can revisit comparable listings | Done |
| IMPR-3 | PROJ-1 + PROJ-4 (AI Analysis) | Switch AI model to Haiku for both item description generation and price analysis to reduce API costs | Done |
| IMPR-4 | PROJ-4 (AI Price Suggestion) | Cache price analysis result per item indefinitely — only re-fetch when user explicitly clicks "Refresh" | Done |

| IMPR-5 | PROJ-1 (AI Item Analysis) | Generate 3 title options after AI analysis; user picks one with a single tap in the analyze result step. Title remains editable afterwards. | Done |
| IMPR-6 | PROJ-1 + PROJ-4 (AI Analysis) | Switch AI model back to Sonnet for both item description generation and price analysis — Haiku quality too low | Done |

| IMPR-7 | PROJ-1 (AI Item Analysis) | Shorter, fact-focused descriptions in 2–3 paragraphs — no marketing phrases like "perfect for", no filler text | Done |

<!-- Next Available ID: IMPR-8 -->
