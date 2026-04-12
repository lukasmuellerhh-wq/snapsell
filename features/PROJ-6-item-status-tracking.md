# PROJ-6: Item Status Tracking (Draft / Published / Sold)

## Status: Planned
**Created:** 2026-04-11
**Last Updated:** 2026-04-11

## Dependencies
- Requires: PROJ-2 (Item Inventory) — status field lives on the item
- Requires: PROJ-5 (Kleinanzeigen Publishing) — publishing triggers status change

## User Stories
- As a casual seller, I want to see at a glance which items are still drafts, which are live, and which are sold so that I don't lose track
- As a casual seller, I want to mark an item as sold so that I know it's done and can archive it
- As a casual seller, I want to filter my item list by status so that I can focus on active listings
- As a casual seller, I want sold items to move to an archive so that my active list stays clean

## Acceptance Criteria
- [ ] Each item has a status: Draft, Published, Sold
- [ ] Status badge is shown on the item card in the list view
- [ ] When an item is successfully published to Kleinanzeigen (PROJ-5), its status automatically changes to Published
- [ ] User can manually mark any item as Sold from the item detail screen
- [ ] Sold items are moved to an "Archive" section, hidden from the main list by default
- [ ] User can toggle to show/hide archived items
- [ ] User can filter the main list by status: All / Draft / Published
- [ ] Sold date is recorded on the item (sold_at timestamp)

## Edge Cases
- **User marks item as sold before publishing:** Allowed — user may have sold it outside the app
- **User wants to re-list a sold item:** Allow status to be reset to Draft manually
- **Published item that didn't sell:** No automatic status change — user must mark sold manually (no API polling in MVP)
- **Bulk marking as sold:** Not in scope for MVP

## Technical Requirements
- Status field already present on item data model (PROJ-2 must include it)
- No server-side status sync — status is local only
- Status transitions: Draft ↔ Published ↔ Sold (bidirectional for manual overrides)
- Archive = filter, not a separate data store

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)
_To be added by /architecture_

## QA Test Results
_To be added by /qa_

## Deployment
_To be added by /deploy_
