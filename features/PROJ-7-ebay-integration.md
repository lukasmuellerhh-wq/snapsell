# PROJ-7: eBay Integration

## Status: Planned
**Created:** 2026-04-11
**Last Updated:** 2026-04-11

## Dependencies
- Requires: PROJ-2 (Item Inventory)
- Requires: PROJ-3 (Listing Photo Management)
- Requires: PROJ-5 (Kleinanzeigen Publishing) — establishes the publishing pattern to reuse

## User Stories
- As a casual seller, I want to publish my item to eBay (fixed-price or auction) with one tap so that I can reach a wider audience
- As a casual seller, I want to set a Buy It Now price and optionally a starting auction bid so that I have flexibility on pricing
- As a casual seller, I want the app to map my item to the correct eBay category automatically so that my listing is discoverable
- As a casual seller, I want to see a link to my live eBay listing after publishing so that I can share it

## Acceptance Criteria
- [ ] "Publish to eBay" button shown on item detail screen
- [ ] User authenticates with eBay via OAuth (eBay REST API)
- [ ] User selects listing type: Fixed Price or Auction
- [ ] For auction: user sets starting bid and optional reserve price
- [ ] App maps item category to eBay category ID using eBay's category taxonomy API
- [ ] Listing published via eBay Sell API with: title, description, photos, price, condition, category, shipping options
- [ ] On success: link to live eBay listing shown; item status set to Published (PROJ-6)
- [ ] Listing duration: 30 days (fixed price) or 7 days (auction) by default

## Edge Cases
- **eBay account not connected:** Prompt OAuth flow; store token securely
- **OAuth token expiry:** Re-authenticate silently or prompt user
- **Category not mappable:** User manually selects from eBay category tree
- **eBay listing limits reached:** Show clear error message
- **Photos exceed eBay limits (12 photos max, 7MB each):** Auto-resize; drop photos beyond 12 with notification

## Technical Requirements
- eBay REST Sell API (Production + Sandbox for testing)
- OAuth 2.0 authorization code flow
- eBay category taxonomy API for auto-mapping
- Token stored securely in device storage

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)
_To be added by /architecture_

## QA Test Results
_To be added by /qa_

## Deployment
_To be added by /deploy_
