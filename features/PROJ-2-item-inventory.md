# PROJ-2: Item Inventory (Local CRUD)

## Status: In Progress
**Created:** 2026-04-11
**Last Updated:** 2026-04-11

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
_To be added by /qa_

## Deployment
_To be added by /deploy_
