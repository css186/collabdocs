# AI-Native Engineering Workflow

## 1. Development Philosophy

I approached this assignment through a human-led, interactive AI-assisted engineering workflow. Rather than treating AI as an autonomous code generator, I structured every milestone around an explicit **discuss → review tradeoffs → approve plan → implement → verify** loop.

This workflow let me capture the execution speed of AI while retaining full ownership of product direction, system architecture, UX quality, and engineering tradeoffs.

---

## 2. AI Tools Used & How They Accelerated Delivery

I paired two complementary AI tools across the product lifecycle:

- **Gemini 4 Hydrogen (AI Coding Collaborator):** Used iteratively in every phase to evaluate architectural tradeoffs, draft numbered implementation plans under `docs/plans/`, co-write TypeScript backend/frontend code, generate Drizzle SQL migrations, author Vitest suites, and troubleshoot integration issues. Every stage required explicit discussion and my approval of the plan and tradeoffs before implementation began.
- **ChatGPT (GPT-6.2):** Used for early requirements decomposition, product scope brainstorming, and editorial refinement of written technical documentation.

Where AI materially sped up my work:
- **Rapid Stack Evaluation & Re-scaffolding:** Comparing Python/FastAPI vs. TypeScript/Fastify/Hocuspocus collaboration ecosystems and cleanly rebuilding the workspace once the architecture decision was finalized.
- **Full-Stack Boilerplate & Schema Evolution:** Accelerating Fastify routing, Zod validation schemas, Drizzle ORM migrations (`0000`, `0001`), React/Tiptap components, and Docker + Nginx reverse-proxy configuration.
- **Test Authoring & Diagnostics:** Writing in-memory service doubles and Vitest specs for CRUD, file parsing edge cases, and access-control matrices, plus rapidly diagnosing TypeScript/ESM and third-party library quirks (`@tiptap/html` v3 server extensions, `@hocuspocus/provider` event signatures).

---

## 3. Interactive Tradeoffs & What I Changed or Rejected

Throughout development, I actively reviewed AI proposals, challenged assumptions, and adjusted or rejected outputs whenever product clarity, reliability, or time constraints demanded a better path:

1. **Architecture Pivot from Python/FastAPI to Full-Stack TypeScript:**
   - I initially leaned toward Python/FastAPI based on prior production familiarity. After discussing real-time Yjs CRDT synchronization and server-side `.docx`/`.md` conversion tradeoffs with Gemini 4 Hydrogen, I rejected keeping the early Python scaffold, reset the branches cleanly, and pivoted to **Node.js + Fastify + Hocuspocus + Tiptap**. Sharing one TypeScript schema pipeline eliminated Tiptap/Yjs conversion drift—even though it meant rebuilding the initial environment.
2. **Stage-by-Stage Plan Approval & Feature Branch Discipline:**
   - Before writing code for each area (`01-environment-setup` through `05-document-export`), I reviewed the proposed scope and tradeoffs, enforced isolated feature branches off `dev`, and kept verification fast during feature build-out so core milestones stayed on schedule.
3. **Expanding Collaborator Permissions (`docs/domain-model.md`):**
   - The initial access-control proposal restricted document renaming strictly to the owner. Reviewing the UX of shared workflows, I updated the business rule so **shared collaborators are also permitted to rename documents**, while keeping deletion and share management strictly owner-only. I required all schema and permission changes to be captured visually in `docs/domain-model.md` and covered by automated tests.
4. **Rejecting High-Risk Stretch Scope Late in the Timebox:**
   - With ~1.5 hours remaining after core features were complete, I evaluated optional stretch items against delivery risk. I explicitly rejected implementing **Commenting/Suggestion Mode** or **Document Version History**—both of which would have required new database tables and CRDT/snapshot edge-case testing—and instead approved a zero-risk, client-side **Markdown & Print-to-PDF Export** that pairs naturally with `.md` file import.
5. **Targeted Technical & Infrastructure Corrections:**
   - Resolved React 19 StrictMode `HocuspocusProvider` lifecycle and `unsyncedChanges` listener typing mismatches.
   - Removed a duplicate `Underline` extension registration on the server (`@tiptap/starter-kit` v3 already bundles `Underline`).
   - Audited the Docker Nginx reverse proxy (`frontend/nginx.conf`) and raised `client_max_body_size` from Nginx's `1m` default to `3m` so valid 1–2 MB multipart uploads reach Fastify cleanly rather than failing at the proxy layer.

---

## 4. Verification: Correctness, UX Quality, and Reliability

I combined automated static checks, unit/integration tests, and hands-on UX inspection across every layer:

- **Correctness & Reliability:**
  - Enforced TypeScript strict typechecking (`tsc --noEmit` / `tsc -b`), ESLint (`eslint src`), and Vitest integration suites (`app.inject()`) covering CRUD validation, `.txt`/`.md`/`.docx` parsing and rejection (`400` / `413`), and multi-user access control (`401` / `403` / `404`, self-share `400`, collaborator rename allowed, delete/share management restricted).
  - Verified cross-layer consistency between Drizzle migrations (`0000` + `0001` with deterministic user seeding and safe `owner_id` backfill), Fastify limits (`2 MB`), and Nginx proxy limits (`3m`).
- **UX Quality:**
  - Verified explicit `.tiptap` CSS typography rules so Tailwind CSS Preflight resets do not strip visual hierarchy for `H1`–`H3` headings or bulleted/numbered lists.
  - Designed frictionless evaluation flows: zero-signup seeded demo accounts with a persistent **User Switcher**, clear separation between **Owned by me** and **Shared with me**, live sync indicators (`Connecting...`, `Syncing...`, `Saved`, `Reconnecting...`), colored collaborator cursors, graceful `403 Access Denied` states when switching users inside a restricted document, and `@media print` rules that hide toolbars and remote cursors during PDF export.

---

## 5. Engineering Accountability

Gemini 4 Hydrogen and GPT-6.2 served as high-leverage collaborators for execution, analysis, and prose refinement, while every architectural decision, scope boundary, business rule, and verification check was driven and approved by me. The result is an intentionally scoped, maintainable collaborative editor built for reliability over feature bloat.
