# Product Requirements Document

## Vision

SnapSell is an AI-powered second-hand selling app for casual sellers who have items lying around at home and want to list them online with minimal effort. Users take one or a few photos of an item; the AI automatically generates a polished title, description, category, condition assessment, and tags, and then suggests a market-based price by searching live listings. The user reviews, optionally edits, and publishes directly to Kleinanzeigen.de (and other platforms in future iterations) — all in under 2 minutes per item.

## Target Users

**Casual Home Seller** — Someone with 5–50 items to declutter (old electronics, clothes, furniture, toys). They are not professional resellers. Their main pain point is the time and effort required to write listings from scratch. They use an iPhone 17 Pro and/or Chrome on desktop. They want a frictionless, "snap and sell" experience.

## Core Features (Roadmap)

| Priority | Feature | Status |
|----------|---------|--------|
| P0 (MVP) | User Authentication & Cloud Backend (containerised) | Planned |
| P0 (MVP) | AI Item Analysis from Photos | In Progress |
| P0 (MVP) | Item Inventory (cloud CRUD) | In Progress |
| P0 (MVP) | Listing Photo Management (cloud storage) | In Progress |
| P0 (MVP) | AI Price Suggestion (live web search) | In Progress |
| P0 (MVP) | Kleinanzeigen.de Publishing | In Progress |
| P1 | Item Status Tracking (Draft/Published/Sold) | Planned |
| P1 | eBay Integration | Planned |
| P1 | Vinted Integration | Planned |

## Success Metrics

- **Time to first published listing:** < 2 minutes from opening the app to a live listing
- **AI content acceptance rate:** > 70% of AI-generated titles/descriptions accepted without major edits
- **Price suggestion accuracy:** Suggested price within 20% of final sale price
- **Listings published per session:** Average > 3 items per session
- **User retention:** > 60% of users return to list a second item within 30 days

## Constraints

- **Containerised backend:** All services run in Docker containers (PostgreSQL, MinIO, Redis, ka-automation) orchestrated with Docker Compose. No managed cloud database dependency.
- **AI API costs:** Claude API calls must be token-efficient. Only 1–3 photos per item sent for analysis. Images are resized/compressed before sending.
- **Platform API limitations:** Kleinanzeigen.de does not offer a public posting API. Integration may require browser automation, OAuth if available, or a guided deep-link / copy-paste fallback.
- **Single developer, indie project:** Scope must be achievable by one person. No complex infrastructure.
- **Target devices:** iPhone 17 Pro (iOS Safari/PWA) and Chrome desktop. Responsive design required.

## Non-Goals

- No real-time chat with buyers
- No payment processing within the app
- No inventory analytics or dashboards (MVP)
- No bulk import / barcode scanning (MVP)
- No real-time collaboration or shared item lists between users
- No Android-specific native app (web-first, PWA)
- No auction-style pricing or bidding
