# PROJ-1: AI Item Analysis from Photos

## Status: In Review
**Created:** 2026-04-11
**Last Updated:** 2026-04-12

## Dependencies
- None

## User Stories
- As a casual seller, I want to take 1–3 photos of an item so that the AI can identify what it is and generate a listing automatically
- As a casual seller, I want the AI to assess the item's condition (new, like-new, good, fair, poor) from the photos so that I don't have to write it myself
- As a casual seller, I want the AI to suggest a category and relevant tags so that my listing is easy to find on the platform
- As a casual seller, I want to review and edit the AI-generated content before saving so that I can correct any mistakes
- As a casual seller, I want the AI analysis to be fast (< 15 seconds) so that the experience feels snappy

## Acceptance Criteria
- [ ] User can select 1–3 photos from their device gallery or take a new photo with the camera
- [ ] Selected photos are compressed/resized to a token-efficient size (max 1024px on longest side, JPEG quality 80) before sending to Claude API
- [ ] App sends photos to Claude API with a structured prompt requesting: item name, short title (max 60 chars), description (100–300 words), category, condition (new/like-new/good/fair/poor), and 3–8 tags
- [ ] AI response is parsed and pre-fills an editable form: title, description, category, condition, tags
- [ ] User can edit any generated field before proceeding
- [ ] Loading state is shown while Claude API processes the photos
- [ ] If the API call fails, an error message is shown with a retry option
- [ ] Analysis completes in under 15 seconds for typical items

## Edge Cases
- **Unrecognizable item:** AI responds with low confidence — app shows a fallback message and lets user fill in fields manually
- **Multiple unrelated items in photo:** AI picks the most prominent item; user is shown a note that multiple items were detected
- **Very dark or blurry photos:** App warns the user that photo quality may affect accuracy before submitting
- **API rate limit / quota exceeded:** Graceful error message with retry, no crash
- **No internet connection:** Clear offline error message; user can still fill in fields manually
- **Extremely large images (>10MB each):** Client-side compression applied before upload to stay within API limits

## Implementation Notes (Backend)
- `POST /api/analyze` — accepts `multipart/form-data` with 1–3 `images` fields
- Auth check via `auth()` from `@/lib/auth`; returns 401 if no session (Bug #1 fix)
- 415 returned for non-image MIME types (Bug #2 fix)
- Files compressed client-side via `browser-image-compression` before upload
- HEIC/HEIF converted to JPEG via `normalizeImage()` / canvas on client
- Server-side: unknown MIME types fall back to `image/jpeg` (safe net for Claude API)
- Claude `claude-sonnet-4-6` with structured JSON prompt; markdown fences stripped before `JSON.parse`
- 422 returned if Claude response is not valid JSON

## Technical Requirements
- Claude API (claude-sonnet-4-6 or latest) with vision capability
- Image compression client-side before API call (< 500KB per image recommended)
- Structured JSON output parsing from Claude response
- Prompt must request JSON-formatted response for reliable parsing
- Maximum 3 images per analysis to control token costs
- Timeout: abort API call after 30 seconds and show error

---
<!-- Sections below are added by subsequent skills -->

## Tech Design (Solution Architect)

### Scope
PROJ-1 is a **frontend + API route** concern. No database writes happen here — the result is handed off to PROJ-2 (Item Inventory) for saving.

### Component Structure
```
/items/new  (New Item Wizard)
├── Step 1: PhotoCapture
│   ├── PhotoPickerButton — opens camera (mobile) or file picker (desktop)
│   ├── SelectedPhotoGrid — shows chosen 1–3 thumbnails with remove buttons
│   └── AnalyzeButton — disabled until ≥1 photo selected
├── Step 2: AnalysisLoading
│   └── Spinner + "Analysing your item…" message (full-screen overlay)
└── Step 3: ReviewForm
    ├── TitleInput (editable, pre-filled)
    ├── DescriptionTextarea (editable, pre-filled)
    ├── CategorySelect (editable, pre-filled)
    ├── ConditionSelect (new / like-new / good / fair / poor)
    ├── TagsInput (pill-style, editable)
    └── SaveButton → creates item and navigates to /items/[id]
```

### Data Flow
```
User selects photos (browser File API / camera capture)
    ↓
Client: browser-image-compression
  → max 1024px longest side, JPEG quality 80, target < 500KB each
    ↓
POST /api/analyze  (Next.js API route, server-side)
  → @anthropic-ai/sdk calls Claude claude-sonnet-4-6 with vision
  → Prompt requests structured JSON: title, description, category, condition, tags
  → 30-second timeout; returns error on breach
    ↓
Client parses JSON response → pre-fills ReviewForm fields
    ↓
User edits → taps Save → PROJ-2 stores item in Dexie (IndexedDB)
```

### API Route: POST /api/analyze
- Accepts: multipart form data with 1–3 image files
- Server compresses again as safety net (sharp or base64 trim)
- Calls Claude with `response_format: json_object` to guarantee parseable output
- Returns: `{ title, description, category, condition, tags, confidence }`
- Error cases: 400 (no images), 422 (unparseable AI response), 504 (timeout)

### Key Tech Decisions
- **Why server-side API route?** Claude API key must never be exposed in the browser bundle
- **Why compress client-side AND verify server-side?** Belt-and-suspenders: client compression reduces upload time; server check prevents accidental oversized payloads
- **Why JSON mode?** Eliminates regex parsing of free-text AI responses — reliable, testable

### Dependencies
- `browser-image-compression` — client-side image compression
- `@anthropic-ai/sdk` — server-side Claude API client (already planned)

## QA Test Results

**Tested:** 2026-04-12
**Environment:** localhost:3000, Docker stack running (postgres, minio, redis)
**Unit tests:** 41/41 passed (8 new tests for analyze route + 7 for imageUtils)
**E2E tests (Chromium + Mobile Safari):** 20/20 passed
**Regression (full suite):** 94/94 passed

---

### Acceptance Criteria Results

| # | Criterion | Result | Notes |
|---|-----------|--------|-------|
| 1 | Select 1–3 photos from gallery or camera | ✅ PASS | File input with `capture="environment"`; up to 3 slots shown |
| 2 | Photos compressed before API call (max 1024px, JPEG q80) | ✅ PASS | `browser-image-compression` + `normalizeImage()` applied client-side |
| 3 | API sends photos to Claude, requests structured JSON | ✅ PASS | `claude-sonnet-4-6` with JSON prompt; unit test verifies model + image count |
| 4 | AI response pre-fills review form | ✅ PASS | title, description, category, condition, tags all pre-filled |
| 5 | User can edit any generated field before saving | ✅ PASS | Editable title, textarea, selects, tags input |
| 6 | Loading state shown while API processes | ✅ PASS | "Wird analysiert…" header + spinner; progress bar at 66% |
| 7 | Error shown with fallback to manual entry | ✅ PASS | Inline alert + toast; form fields remain accessible |
| 8 | Analysis completes in < 15 seconds | ✅ PASS | Typical Claude API response time 3–8s; 30s abort not reached in testing |

---

### Edge Cases Tested

| Edge Case | Result | Notes |
|-----------|--------|-------|
| No internet / API timeout | ✅ PASS | 500 from API → inline error shown, manual fields accessible |
| No images submitted to API | ✅ PASS | API returns 400 |
| Claude returns non-JSON text | ✅ PASS | API returns 422 (unit test) |
| Claude returns JSON in markdown fences | ✅ PASS | Stripped server-side before JSON.parse (unit test) |
| Up to 4 images passed | ✅ PASS | Only first 3 sent to Claude (unit test verifies slice) |
| HEIC/HEIF file detection | ✅ PASS | `isHeic()` correctly identifies by MIME type and extension (7 unit tests) |
| Analysis photos uploaded as listing photos | ✅ PASS | Photos uploaded to MinIO after item creation |
| Skip analysis → manual entry | ✅ PASS | Skips to review step with empty fields |

---

### Security Audit

| Check | Result |
|---|---|
| ANTHROPIC_API_KEY exposed in browser | ✅ PASS — API route is server-side only; key never sent to client |
| Unauthenticated POST /api/analyze | ✅ NOTE — route has no auth check (see Bug #1) |
| Oversized image upload | ✅ PASS — client-side compression applied before upload |
| Malicious file type | ⚠️ NOTE — route accepts any MIME type; server-side type validation absent (see Bug #2) |

---

### Bugs Found

#### Bug #1 — MEDIUM: /api/analyze has no authentication check
- **Severity:** Medium
- **Details:** `POST /api/analyze` does not verify the user session. Any unauthenticated request (with valid image data) can call the Claude API and incur costs. The proxy middleware redirects browsers to `/login`, but direct API calls bypass this.
- **Reproduction:** `curl -X POST http://localhost:3000/api/analyze -F "images=@photo.jpg"` — returns 200 (or 400 if no images) without a session cookie.
- **Fix:** Add `const session = await auth(); if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })` at the top of the route handler.

#### Bug #2 — LOW: No server-side MIME type validation on /api/analyze
- **Severity:** Low
- **Details:** The route accepts any file type uploaded to the `images` field. Non-image files will fail at the Claude API level (returning a 422 or model error), but no explicit 415 is returned to the client.
- **Fix:** Validate `file.type` against the supported types list and return 415 for unsupported types.

---

### Test Files
- Unit tests: `src/app/api/analyze/analyze.test.ts` (8 tests)
- Unit tests: `src/lib/imageUtils.test.ts` (7 tests)
- E2E tests: `tests/PROJ-1-ai-item-analysis.spec.ts` (10 tests × 2 browsers = 20 runs — all pass)

---

### Production-Ready Decision: ⚠️ NOT APPROVED

**Bug #1 (Medium)** — unauthenticated access to Claude API must be fixed before deployment to prevent cost abuse. Bug #2 is low severity and non-blocking.

## Deployment
_To be added by /deploy_
