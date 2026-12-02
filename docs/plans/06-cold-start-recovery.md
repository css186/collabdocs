# 06 — Cold-Start Recovery & Wake-Up UX Plan

## 1. Objective

Provide a resilient, reviewer-friendly loading experience when the backend container wakes from free-tier sleep (~30–50 seconds), replacing raw `Failed to fetch` errors with an informative wake-up notice and automatic retry loop.

---

## 2. Design & Technical Choices

1. **Transient Startup Error Detection:**
   - Retry only on network-level failures (e.g., `fetch` throwing `TypeError` / non-`ApiError` parse errors on proxy warm-up HTML) or transient gateway responses (`502`, `503`, `504`).
   - Never auto-retry client or authorization errors (`400`, `401`, `403`, `404`, `413`, `422`) so invalid inputs and access denials surface immediately.
2. **Automatic Retry with Bounded Window:**
   - Retry every `4` seconds up to `12` attempts (~48 seconds total) on initial Dashboard (`listDocuments`) and direct Editor (`getDocument`) loads.
   - Cleanly cancel pending retry timers whenever the user switches accounts, navigates, or unmounts the page.
3. **Clear Wake-Up UI Feedback:**
   - Display a calm wake-up status banner/card explaining that the free-tier backend is starting (`~30–50s`) along with retry progress and a manual **Retry now** button, transitioning directly into content once the backend responds.

---

## 3. Execution Steps

1. **API Error Classifier:** Export `isTransientStartupError(err)` (plus retry constants) from `frontend/src/api/documents.ts`.
2. **Dashboard Wake-Up Retry:** Update `frontend/src/pages/DashboardPage.tsx` with automatic wake-up retry, cancellation cleanup, status banner, and manual **Retry now** trigger.
3. **Editor Wake-Up Retry:** Update `frontend/src/pages/DocumentEditorPage.tsx` so opening a `/docs/:id` URL directly during cold start waits and recovers smoothly without flashing access or fetch errors.

---

## 4. Verification

- `cd frontend && npm run build` (`tsc -b && vite build`) passes.
- Opening the live URL while the backend is sleeping shows the wake-up banner and automatically loads documents once the backend becomes healthy.
