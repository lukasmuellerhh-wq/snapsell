# PROJ-1: AI Item Analysis from Photos

## Status: In Progress
**Created:** 2026-04-11
**Last Updated:** 2026-04-11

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
_To be added by /qa_

## Deployment
_To be added by /deploy_
