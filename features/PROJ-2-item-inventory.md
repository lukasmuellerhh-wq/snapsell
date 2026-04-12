# PROJ-2: Item Inventory (Local CRUD)

## Status: Deployed
**Created:** 2026-04-11
**Last Updated:** 2026-04-12

## Implementation Notes (Backend)
- Migrated from Dexie/IndexedDB to PostgreSQL. `items` table was already created by PROJ-9's `001_init.sql`.
- `GET /api/items` — list, scoped to session user, includes `coverUrl` (pre-signed MinIO URL for first photo)
- `POST /api/items` — create, Zod validation, returns 201
- `GET /api/items/[id]` — get with `photoUrls[]` (pre-signed URLs for all photos)
- `PUT /api/items/[id]` — update, ownership check (404 for wrong user)
- `DELETE /api/items/[id]` — deletes item + all MinIO photos via `Promise.allSettled`
- `src/lib/types.ts`: `Item.photoIds` renamed to `Item.photoKeys`; timestamps changed from `number` to `string` (ISO)
- `src/lib/db.ts`: Dexie layer removed; `dexie` and `dexie-react-hooks` packages uninstalled
- `src/app/page.tsx`: `useLiveQuery` replaced with `useEffect + fetch('/api/items')`
- `src/app/items/new/page.tsx`: `createItem()` from db replaced with `POST /api/items`
- `src/app/items/[id]/page.tsx`: all db calls replaced with API fetch
- `src/components/ItemCard.tsx`: Dexie blob thumbnail replaced with `item.coverUrl` (pre-signed URL)
- Tests: `src/app/api/items/items.test.ts` (5 tests), `src/app/api/items/[id]/item.test.ts` (7 tests) — all pass

## Dependencies
- Requires: PROJ-1 (AI Item Analysis) — items are created from AI analysis results

## User Stories
- As a casual seller, I want to see all my items in a list/grid so that I can manage what I'm selling
- As a casual seller, I want to create a new item (manually or via AI analysis) so that I can start a listing
- As a casual seller, I want to edit an item's title, description, price, category, condition, and tags so that I can correct or improve the content
- As a casual seller, I want to delete an item so that I can remove things I no longer want to sell
- As a casual seller, I want my items saved locally so that I don't lose them when I close the app
- As a casual seller, I want to search or filter my items so that I can find a specific one quickly

## Acceptance Criteria
- [ ] Home screen shows a list or grid of all saved items (thumbnail, title, price, status badge)
- [ ] Each item has the fields: id, photos (array), title, description, category, condition, tags, price, currency (EUR default), status (draft), created_at, updated_at
- [ ] User can create a new item — either by starting AI analysis (PROJ-1) or manually filling in fields
- [ ] User can open an item detail/edit screen with all fields editable (title, description, price, category, condition, tags)
- [ ] User can delete an item with a confirmation dialog (cannot undo)
- [ ] All item data is persisted to localStorage or IndexedDB so it survives page refreshes and app restarts
- [ ] Empty state is shown when no items exist, with a clear CTA to add the first item
- [ ] Items are sorted by most recently updated by default
- [ ] User can search items by title keyword

## Edge Cases
- **Storage quota exceeded:** Show user a warning that storage is full; suggest deleting old items
- **Corrupted local data:** If stored data fails to parse, reset gracefully and inform the user (data loss warning)
- **Very long titles/descriptions:** Truncate in list view; show full in detail view
- **Zero price:** Allow €0 as a valid price (free item); show "Free" label in UI
- **Item with no photos:** Allowed; show a placeholder image icon

## Technical Requirements
- Storage: IndexedDB (via a library like idb or Dexie.js) preferred over localStorage for binary photo storage
- Photos stored as Blob/ArrayBuffer in IndexedDB (not base64 strings, to avoid size inflation)
- Data model must be extensible (status field for PROJ-6 later)
- No backend, no network calls — fully offline capable for CRUD operations
- Responsive layout: card grid on desktop, single-column list on mobile

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)

### Scope
PROJ-2 is the **data layer and home screen** of the entire app. All other features read and write items through this layer.

### Component Structure
```
/ (Home — Item Inventory)
├── AppHeader — app name, settings icon (→ /settings)
├── SearchBar — filters ItemGrid by title keyword (client-side)
├── ItemGrid
│   └── ItemCard (repeated)
│       ├── CoverThumbnail — first photo from IndexedDB, or placeholder icon
│       ├── ItemTitle (truncated at 2 lines)
│       ├── PriceLabel — "€12.50" or "Free" for €0
│       └── StatusBadge — Draft / Published / Sold (added in PROJ-6)
├── EmptyState — shown when no items exist
│   └── AddItemButton (primary CTA)
└── AddItemFAB — floating action button (mobile), always visible
```

```
/items/[id]  (Item Detail / Edit)
├── PhotoGallery (PROJ-3)
├── EditForm
│   ├── TitleInput
│   ├── DescriptionTextarea
│   ├── CategorySelect
│   ├── ConditionSelect
│   ├── TagsInput
│   └── PriceInput (€, decimal)
├── PriceWidget (PROJ-4)
├── PublishSection (PROJ-5)
└── DeleteButton → confirmation Dialog → deletes item + photos
```

### Data Model (Dexie / IndexedDB)

**`items` table**
| Field | Type | Notes |
|-------|------|-------|
| id | string (UUID) | Primary key |
| title | string | Max 60 chars |
| description | string | |
| category | string | |
| condition | string | new/like-new/good/fair/poor |
| tags | string[] | |
| price | number \| null | EUR |
| currency | string | 'EUR' (fixed for MVP) |
| status | string | 'draft' \| 'published' \| 'sold' |
| photoIds | string[] | Ordered; first = cover |
| publishedUrl | string \| null | Set after PROJ-5 publishes |
| created_at | number | Unix timestamp |
| updated_at | number | Unix timestamp |

**`photos` table**
| Field | Type | Notes |
|-------|------|-------|
| id | string (UUID) | Primary key |
| itemId | string | Foreign key → items.id |
| blob | Blob | Full-resolution, max 5MB |
| thumbnailBlob | Blob | ~200px, generated client-side |
| hash | string | MD5/SHA for duplicate detection |
| created_at | number | Unix timestamp |

**App settings** — stored in `localStorage` (not IndexedDB — tiny, no binaries):
- `postcode`, `city`, `ka_email` (encrypted), `ka_password` (encrypted)

### Storage Architecture
```
IndexedDB (via Dexie.js)
├── items      — item metadata, no binary data
└── photos     — binary blobs, separate from items for performance

localStorage
└── settings   — small key-value pairs only
```

Keeping photos in a separate table means loading the item list never touches photo blobs — the home screen stays fast even with 50+ items.

### Key Tech Decisions
- **Why Dexie.js over raw IndexedDB?** Typed schema, auto-migration, and `useLiveQuery` hook — the home screen re-renders automatically when any item changes, with zero manual state management
- **Why separate `photos` table?** Blobs are large; keeping them out of the items table means fast queries for the inventory grid
- **Why no backend?** MVP constraint — zero server cost, zero auth complexity, works offline

### Dependencies
- `dexie` — IndexedDB wrapper with schema versioning
- `dexie-react-hooks` — `useLiveQuery` for reactive UI updates

## QA Test Results

**Tested:** 2026-04-12
**Environment:** localhost:3000, Docker stack running (postgres, minio, redis)
**Unit tests:** 26/26 passed (12 new tests for items API)
**E2E tests (Chromium):** 13/13 passed

---

### Acceptance Criteria Results

| # | Criterion | Result | Notes |
|---|-----------|--------|-------|
| 1 | Home screen shows grid with thumbnail, title, price, status badge | ✅ PASS | coverUrl from MinIO pre-signed URL; status badge rendered |
| 2 | Each item has all required fields | ✅ PASS | All fields present in DB schema and API response |
| 3 | Create new item via AI or manually | ✅ PASS | Both flows tested; manual skip + API POST working |
| 4 | Open item detail/edit screen with all fields editable | ✅ PASS | All fields editable and persisted via PUT API |
| 5 | Delete item with confirmation dialog | ✅ PASS | AlertDialog shown; item removed from DB + MinIO photos |
| 6 | Data persisted (survives page refresh) | ✅ PASS | PostgreSQL persistence verified |
| 7 | Empty state shown when no items | ✅ PASS | Empty state CTA rendered correctly |
| 8 | Items sorted by most recently updated | ✅ PASS | `ORDER BY updated_at DESC` in query |
| 9 | Search by title keyword | ✅ PASS | Client-side filter; "no results" state also tested |

---

### Bugs Found

#### Bug #1 — LOW: No pagination — GET /api/items has a hard LIMIT 200
- **Severity:** Low
- **Details:** The list endpoint returns at most 200 items. Users with more than 200 items will not see older ones.
- **Fix:** Add cursor-based or offset pagination to the list API and frontend.

#### Bug #2 — LOW: Duplicate photo detection removed
- **Severity:** Low
- **Details:** The old Dexie layer detected duplicate photos via SHA-256 hash. The new MinIO upload API has no duplicate detection — uploading the same file twice creates two objects.
- **Fix:** Add a hash field to the photo keys structure or check at upload time.

---

### Security Audit

| Check | Result |
|---|---|
| Unauthenticated GET /api/items | ✅ PASS — proxy redirects 307 to /login; route also returns 401 |
| Unauthenticated POST /api/items | ✅ PASS — same proxy + route double check |
| Unauthenticated DELETE /api/items/[id] | ✅ PASS — 401 from route |
| Cross-user item access | ✅ PASS — queries scoped `AND user_id = $userId`; wrong-user returns 404 |
| SQL injection | ✅ PASS — postgres tagged template literals (parameterized) |
| XSS | ✅ PASS — React escapes all output |
| Authorization on photo upload | ✅ PASS — ownership check before MinIO write |

---

### Test Files
- Unit tests: `src/app/api/items/items.test.ts` (5 tests)
- Unit tests: `src/app/api/items/[id]/item.test.ts` (7 tests)
- E2E tests: `tests/PROJ-2-item-inventory.spec.ts` (13 tests — all pass)

---

### Production-Ready Decision: ✅ APPROVED

No Critical or High bugs. Two Low severity issues (pagination limit, duplicate photos) are non-blocking for MVP.

## Deployment

**Deployed:** 2026-04-12
**Environment:** Local Docker stack (localhost:3000)
**Services:** PostgreSQL + MinIO running in Docker Compose; Next.js via `npm run dev`
**Database:** `items` table in `snapsell` PostgreSQL database (auto-migrated on container start)
**Storage:** MinIO `photos` bucket at localhost:9000
