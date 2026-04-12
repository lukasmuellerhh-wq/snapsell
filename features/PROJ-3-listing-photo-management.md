# PROJ-3: Listing Photo Management

## Status: Deployed
**Created:** 2026-04-11
**Last Updated:** 2026-04-12

## Implementation Notes (Backend)
- Migrated from Dexie/IndexedDB blob storage to MinIO (S3-compatible object storage).
- `POST /api/items/[id]/photos` — accepts `multipart/form-data` with `file` field; compresses via client before upload; stores in MinIO at `userId/itemId/photoId.jpg`; appends UUID to `photo_keys[]`; returns `{ id, url }`
- `DELETE /api/items/[id]/photos/[photoId]` — removes from MinIO, filters out UUID from `photo_keys[]`
- `PUT /api/items/[id]/photos/order` — accepts `{ photoKeys: string[] }` (must be permutation of existing keys); validates before writing
- `src/lib/storage.ts`: added `photoKey(userId, itemId, photoId)` helper to construct MinIO key from UUID parts
- `src/components/PhotoGallery.tsx`: fully rewritten — Dexie blob storage/thumbnails replaced with API upload + pre-signed URL display; drag-and-drop reorder persisted via `PUT .../photos/order`; delete via `DELETE .../photos/[photoId]`
- `src/components/PublishSection.tsx`: removed `db` import; `updateItem` from db replaced with `fetch(PUT /api/items/[id])`; photos now sent as `photoKeys` to server (server fetches from MinIO)

## Dependencies
- Requires: PROJ-2 (Item Inventory) — photos belong to an item

## User Stories
- As a casual seller, I want to add up to 10 photos to an item's listing so that buyers can see the item from multiple angles
- As a casual seller, I want to reorder photos by dragging so that the most attractive photo is first (used as cover)
- As a casual seller, I want to delete individual photos from a listing so that I can remove bad shots
- As a casual seller, I want to add more photos after the initial AI analysis so that I can provide extra angles for the listing without re-running AI analysis
- As a casual seller, I want the first photo to be used as the listing thumbnail so that my item looks good in the overview

## Acceptance Criteria
- [ ] User can add photos to an item from camera or gallery (on mobile) or file picker (on desktop)
- [ ] Maximum 10 photos per item — adding more is blocked with a clear message
- [ ] Photos are displayed in a reorderable grid; user can drag-and-drop to reorder (desktop) or use up/down buttons (mobile)
- [ ] The first photo in the list is designated as the cover/thumbnail
- [ ] User can tap/click a photo to preview it full-size
- [ ] User can delete any photo with a single tap (with confirmation for the last remaining photo)
- [ ] Photos added after AI analysis do NOT trigger a new AI analysis — they are listing-only photos
- [ ] Photos for AI analysis (PROJ-1) are a separate selection step: user picks 1–3 from their device specifically for analysis
- [ ] All listing photos stored in IndexedDB as Blobs
- [ ] Total photo storage per item should be shown if approaching device limits

## Edge Cases
- **Duplicate photo added:** Detect duplicates by file hash; warn user but allow if they confirm
- **Unsupported file type:** Only accept JPEG, PNG, HEIC/HEIF, WebP — show error for other formats
- **Very large photo (> 20MB):** Auto-compress to < 5MB before storing; notify user
- **No photos:** Item can exist with zero photos; listing can be published with zero photos (platform permitting)
- **Photo storage failure:** Show error, do not silently drop the photo

## Technical Requirements
- Image thumbnails generated client-side (canvas resize) for display in grid — avoid loading full-res images in overview
- HEIC/HEIF conversion to JPEG on iOS where needed (browser may handle this natively)
- Drag-and-drop reorder using a library (e.g. dnd-kit) on desktop; simpler button-based reorder on mobile
- Photos stored as Blobs in IndexedDB, referenced by ID from the item record
- Cover photo = first photo in the ordered array

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)

### Scope
PROJ-3 is the **photo management section of the Item Detail screen** (`/items/[id]`). It handles listing photos only — not the 1–3 AI analysis photos (those belong to PROJ-1's wizard flow).

### Component Structure
```
/items/[id]  →  PhotoSection
├── PhotoGrid (reorderable)
│   └── PhotoTile (repeated, up to 10)
│       ├── ThumbnailImage — loaded from IndexedDB thumbnailBlob
│       ├── CoverBadge — "Cover" label on first tile only
│       ├── DeleteButton — single tap, confirm if last photo
│       └── DragHandle — shown on desktop hover
├── AddPhotoButton — file picker (desktop) / camera+gallery sheet (mobile)
│   └── Enforces 10-photo limit with inline message
└── FullscreenPreview (Dialog) — opens on tile tap, shows full-res blob
```

### Data Flow
```
User taps "Add Photo"
    ↓
Browser File API (accepts: image/jpeg, image/png, image/webp, image/heic)
    ↓
Client: browser-image-compression
  → Full-res stored copy: max 5MB
  → Thumbnail copy: max 200px, for grid display
    ↓
Hash computed (SHA-256 of ArrayBuffer) → duplicate check against existing photos
    ↓
Both blobs written to Dexie `photos` table with itemId
    ↓
item.photoIds array updated (append new id)
    ↓
PhotoGrid re-renders via useLiveQuery (automatic)

Drag-to-reorder (desktop) / Move buttons (mobile):
    ↓
item.photoIds array reordered in Dexie
    ↓
First photoId = cover (shown in ItemCard thumbnail on home screen)
```

### Mobile vs Desktop Reorder
- **Desktop:** dnd-kit drag-and-drop (mouse + trackpad)
- **Mobile (iPhone):** Up/Down arrow buttons on each tile — simpler, reliable on touch

Both approaches update the same `item.photoIds` array in Dexie. No separate logic needed.

### Key Tech Decisions
- **Why thumbnails stored separately?** Loading 10 full-res blobs for a grid would be slow and memory-heavy; thumbnails are generated once at upload time and reused forever
- **Why SHA-256 hash?** Detects when user accidentally picks the same file twice without reading pixel data
- **Why dnd-kit over react-beautiful-dnd?** dnd-kit is actively maintained, has first-class touch support, and is lighter weight

### Dependencies
- `@dnd-kit/core` + `@dnd-kit/sortable` — drag-and-drop reorder
- `browser-image-compression` — shared with PROJ-1, already in the project

## QA Test Results

**Tested:** 2026-04-12
**Environment:** localhost:3000, Docker stack running (postgres, minio, redis)
**Unit tests:** 26/26 passed
**E2E tests (Chromium):** 9/9 passed

---

### Acceptance Criteria Results

| # | Criterion | Result | Notes |
|---|-----------|--------|-------|
| 1 | Add photos from camera/gallery/file picker | ✅ PASS | File input with capture="environment" on mobile; API upload to MinIO |
| 2 | Maximum 10 photos — blocked with message | ✅ PASS | API returns 422 on 11th upload; UI shows warning |
| 3 | Reorderable grid; drag-and-drop (desktop) | ✅ PASS | dnd-kit + PUT /photos/order; permutation validated server-side |
| 4 | First photo = cover/thumbnail | ✅ PASS | `photo_keys[0]` used for coverUrl in list; "Titelbild" badge shown |
| 5 | Tap photo to preview full-size | ✅ PASS | Dialog with full-res MinIO URL opens on click |
| 6 | Delete with confirmation for last photo | ✅ PASS | AlertDialog for last; direct delete for others |
| 7 | Photos after AI analysis don't trigger new AI analysis | ✅ PASS | Listing photos are entirely separate from /api/analyze flow |
| 8 | AI analysis = separate selection step | ✅ PASS | Step 1 (capture) is distinct from item detail PhotoGallery |
| 9 | Photos stored in MinIO with per-user path isolation | ✅ PASS | Key format: `userId/itemId/photoId.jpg` enforced server-side |
| 10 | Total photo storage shown if approaching limits | ⚠️ N/A | Spec was written for local Dexie storage; not applicable for cloud MinIO |

---

### Bugs Found

#### Bug #1 — LOW: No duplicate photo detection
- **Severity:** Low
- **Details:** The SHA-256 duplicate check from the old Dexie layer was not ported to the MinIO upload API. The same photo can be uploaded multiple times.
- **Fix (shared with PROJ-2 Bug #2):** Hash check at upload time before writing to MinIO.

#### Bug #2 — MEDIUM: No mobile-specific up/down reorder buttons ✅ FIXED
- **Severity:** Medium
- **Details:** The tech design specified "Left/Right arrow buttons on mobile" as an alternative to drag-and-drop. The current PhotoGallery only had dnd-kit drag-and-drop. On mobile touch, drag-and-drop may be unreliable.
- **Fix applied:** Added `ChevronLeft` / `ChevronRight` buttons visible on mobile viewports (< 768px) via `window.matchMedia('(max-width: 767px)')` hook. Desktop continues to use dnd-kit drag handles. Delete button is always-visible (opacity-100) on mobile. Each move button calls `PUT /api/items/${itemId}/photos/order`.

---

### Security Audit

| Check | Result |
|---|---|
| Unauthenticated photo upload | ✅ PASS — 307 proxy redirect + route 401 |
| Cross-user photo upload to another item | ✅ PASS — `WHERE id = $itemId AND user_id = $userId` ownership check |
| Cross-user photo deletion | ✅ PASS — same ownership check before MinIO delete |
| Unsupported file type upload | ✅ PASS — API returns 415 for non-image types |
| Photo key spoofing (invalid UUID in order) | ✅ PASS — permutation validation rejects unknown keys (422) |

---

### Test Files
- E2E tests: `tests/PROJ-3-photo-management.spec.ts` (9 tests — all pass)

---

### Production-Ready Decision: ✅ APPROVED

No Critical or High bugs. Medium bug (mobile reorder buttons) fixed post-QA. One Low bug (duplicate detection) shared with PROJ-2 remains non-blocking.

## Deployment

**Deployed:** 2026-04-12
**Environment:** Local Docker stack (localhost:3000)
**Services:** MinIO running in Docker Compose; Next.js via `npm run dev`
**Storage:** MinIO `photos` bucket, key format `userId/itemId/photoId.jpg`
**Mobile fix deployed:** Left/Right reorder buttons active on viewports < 768px
