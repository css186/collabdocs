# 03 — File Upload Integration Plan (FR-2)

## 1. Objective

Enable users to upload `.txt`, `.md`, or `.docx` files and convert them directly into new collaborative, editable documents persisted as both `ydoc_state` and `content_html`, with explicit format/size communication in the UI and graceful validation error handling.

---

## 2. Design & Technical Choices

1. **Product Flow:**
   - Users click **Import File** on the Dashboard, select or drop a `.txt`, `.md`, or `.docx` file (max `2 MB`), and are redirected straight to the newly created editable document in the collaborative editor.
   - Initial document title is derived from the uploaded filename (extension stripped, falling back to `"Imported Document"`).
2. **Server-Side Conversion to Yjs (`ydoc_state`):**
   - **`.txt`**: Escaped line/paragraph conversion to `<p>` tags.
   - **`.md`**: Parsed with `marked`.
   - **`.docx`**: Extracted to HTML with `mammoth`.
   - **Sanitization**: Cleaned via `sanitize-html` allowing only supported editor formatting tags (`p`, `br`, `h1`–`h3`, `strong`, `b`, `em`, `i`, `u`, `ul`, `ol`, `li`).
   - **Yjs Binary Generation**: Converted into ProseMirror JSON (`@tiptap/html`) and encoded into `Y.Doc` (`@hocuspocus/transformer` + `yjs`) on the server so collaborative sessions load immediately without client-side seeding races.
3. **Validation & Error Handling:**
   - Enforce a `2 MB` size limit (`413`), supported extensions/MIME validation (`400`), empty-file rejection (`400`), and malformed file error handling (`400`) with clear UI feedback.

---

## 3. Execution Steps

1. **Backend Packages:** Install `@fastify/multipart`, `marked`, `mammoth`, `sanitize-html`, `@hocuspocus/transformer`, `@tiptap/html`, `@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/extension-underline`, and `@tiptap/pm`.
2. **Importer Service:** Implement `backend/src/services/importerService.ts` handling `.txt`, `.md`, and `.docx` parsing, sanitization, validation, and YDoc encoding.
3. **Upload Endpoint:** Register `@fastify/multipart` (`2 MB` cap) in `app.ts` and add `POST /api/documents/upload` returning `201` with the created document.
4. **Backend Tests:** Add Vitest coverage for `.txt` and `.md` conversion as well as unsupported extension, empty file, and oversized payload rejection.
5. **Frontend Upload UX:** Add `uploadDocument()` in `frontend/src/api/documents.ts`, build `UploadModal.tsx` (communicating supported formats and `2 MB` limit clearly), and wire **Import File** into `DashboardPage.tsx`.

---

## 4. Verification

- `cd backend && npm run typecheck && npm run lint && npm test && npm run build` passes.
- `cd frontend && npm run build` passes.
