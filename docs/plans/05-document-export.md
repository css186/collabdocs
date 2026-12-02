# 05 — Document Export Plan (Optional Stretch: Markdown & PDF)

## 1. Objective

Add lightweight, zero-risk document export to **Markdown (`.md`)** and **PDF** directly from the collaborative editor toolbar, complementing the `.md` import workflow without introducing backend complexity or endangering core functionality.

---

## 2. Design & Technical Choices

1. **Client-Side JSON-to-Markdown Serialization:**
   - Serialize Tiptap's structured ProseMirror JSON (`editor.getJSON()`) rather than regex-stripping HTML, preserving `h1`–`h3`, `bold` (`**`), `italic` (`*`), `underline` (`<u>` inline HTML for lossless round-tripping with the Markdown importer), and nested `bulletList` / `orderedList` items.
   - Derive the downloaded `.md` filename from the active document title (sanitized for filesystem safety).
2. **Print-to-PDF via Dedicated `@media print` Styles:**
   - Use browser-native `window.print()` paired with `@media print` CSS rules that hide navigation chrome, formatting toolbars, and live collaboration cursors while stripping card borders and shadows for clean paper output.
   - Temporarily set `document.title` to the sanitized document title during printing so exported PDF filenames match the document name.
3. **Zero-Risk Scope Boundary:**
   - No new database tables, migrations, server-side headless browsers (e.g., Puppeteer), or WebSocket changes are required.

---

## 3. Execution Steps

1. **Export Utility:** Create `frontend/src/utils/exportDocument.ts` implementing `tiptapJsonToMarkdown`, `downloadMarkdown`, and `exportPdf`.
2. **Print Stylesheet:** Update `frontend/src/index.css` with `@media print` rules hiding `.no-print` chrome and `.collaboration-cursor__*` overlays.
3. **Toolbar & Editor Integration:** Add `.md` and `PDF` export buttons to `frontend/src/components/EditorToolbar.tsx` and pass the live document title plus print-friendly canvas classes from `frontend/src/pages/DocumentEditorPage.tsx`.

---

## 4. Verification

- `cd frontend && npm run build` (`tsc -b && vite build`) passes.
- Export `.md` downloads a valid Markdown file matching the document title and rich-text structure; re-importing that `.md` file restores formatting cleanly.
- Export `PDF` opens a clean print preview without header, toolbar, or remote collaborator cursors.
