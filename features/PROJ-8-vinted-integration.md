# PROJ-8: Vinted Integration

## Status: Planned
**Created:** 2026-04-11
**Last Updated:** 2026-04-11

## Dependencies
- Requires: PROJ-2 (Item Inventory)
- Requires: PROJ-3 (Listing Photo Management)
- Requires: PROJ-5 (Kleinanzeigen Publishing) — establishes the publishing pattern to reuse

## User Stories
- As a casual seller, I want to publish clothing and accessories to Vinted so that I can reach fashion-focused buyers
- As a casual seller, I want the app to map my item to the correct Vinted category (brand, size, color) so that I don't have to fill in those fields manually
- As a casual seller, I want to set my Vinted shipping preferences once so that they apply to all listings
- As a casual seller, I want to see a link to my live Vinted listing after publishing

## Acceptance Criteria
- [ ] "Publish to Vinted" button shown on item detail screen (visible only when category is clothing/accessories/shoes)
- [ ] User authenticates with Vinted (OAuth or credential-based, depending on API availability)
- [ ] App pre-fills Vinted-specific fields from AI analysis: brand (if detected), size (if detectable), color, condition
- [ ] User can review and edit Vinted-specific fields before publishing
- [ ] Listing published with: photos (up to 20 on Vinted), title, description, price, brand, size, color, condition, category
- [ ] On success: link to live Vinted listing shown; item status set to Published (PROJ-6)
- [ ] User can configure default shipping method in settings (applies to all Vinted listings)

## Edge Cases
- **Non-clothing item:** Vinted button hidden — Vinted is primarily for fashion
- **Brand not detectable by AI:** User prompted to enter brand manually or select "No Brand"
- **Size not detectable:** User selects from standard size dropdown (XS–XXL or numeric)
- **Vinted has no public API:** Fallback to clipboard + browser deep-link, same pattern as Kleinanzeigen fallback
- **Account not connected:** Prompt login flow
- **Photos exceed 20:** Only first 20 photos uploaded

## Technical Requirements
- Vinted API availability to be confirmed during architecture phase (Vinted does not have an official public API as of 2025 — may require unofficial API or web automation)
- Vinted-specific taxonomy: brand, size chart, color palette must be maintained as local lookup tables
- Shipping options stored in app settings

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)
_To be added by /architecture_

## QA Test Results
_To be added by /qa_

## Deployment
_To be added by /deploy_
