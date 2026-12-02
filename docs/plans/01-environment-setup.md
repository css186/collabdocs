# 01 — Environment Setup Plan

## 1. Objective

Set up a performance-first, production-ready foundation split into independent `backend/` and `frontend/` TypeScript services, containerized with Docker and structured for separated deployment:

- **Frontend:** `frontend/` deployed on **Vercel**
- **Backend:** `backend/` deployed as a Docker container on **Render**
- **Database:** **Neon** (managed PostgreSQL)
- **Container Orchestration:** `docker-compose.yml` for multi-container execution (`db`, `backend`, `frontend`)

---

## 2. Tech Stack & Rationale

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Runtime & Language** | **Node.js 22 (LTS) + TypeScript** | Event-loop concurrency ideal for real-time WebSockets, unified language across frontend/backend, and deterministic `node:22-alpine` container parity. |
| **Backend HTTP & Collaboration** | **Fastify + `@hocuspocus/server` (`Yjs`)** | High-throughput HTTP framework paired with Tiptap's official CRDT WebSocket server for sub-10ms delta sync, debounced persistence, and native HTML-to-YDoc conversion. |
| **ORM, Driver & Migrations** | **Drizzle ORM + `pg` + `drizzle-kit`** | Zero-overhead SQL compilation, fast cold starts, lean container footprint, and version-controlled schema migrations. |
| **Validation, Testing & Lint** | **Zod + Vitest + ESLint** | Strict runtime schema validation, fast automated test execution, and consistent code quality checks. |
| **Frontend Stack** | **React + TypeScript + Vite + Tailwind CSS + Tiptap (`Yjs`)** | Native CRDT rich-text editing without React keystroke re-render bottlenecks, fast production bundling, and zero-cold-start Vercel hosting. |
| **Containerization & Proxy** | **Docker, Docker Compose, Nginx, PostgreSQL 16** | Independent `backend` and `frontend` containers with Nginx serving static assets and proxying both `/api` HTTP and `/ws` WebSocket traffic. |
| **Cloud Infrastructure** | **Vercel + Render + Neon** | Zero-cost production hosting combining CDN-backed frontend delivery, containerized Node/WebSocket backend, and serverless managed PostgreSQL. |

---

## 3. Execution Steps

1. **Repository Hygiene & Env Templates:** Configure `.gitignore`, `.dockerignore`, and `.env.example` for clean version control, container builds, and environment configuration (`DATABASE_URL`, `CORS_ORIGINS`, `VITE_API_BASE_URL`, `VITE_WS_URL`).
2. **Backend Environment Setup:** Initialize `backend/` with `package.json`, `tsconfig.json`, and lockfile (`package-lock.json`) covering Fastify, Hocuspocus, Yjs, Drizzle ORM, `pg`, Zod, Vitest, and ESLint.
3. **Database & Migration Tooling:** Configure `drizzle.config.ts` and initialize the `drizzle/` migrations directory.
4. **Frontend Environment Setup:** Initialize `frontend/` with Vite, React, TypeScript, Tailwind CSS, Tiptap/Yjs packages, and Vercel SPA routing configuration.
5. **Containerization:** Create independent `backend/Dockerfile` and `frontend/Dockerfile` (`nginx.conf` proxying `/api` and WebSocket `/ws`), along with root `docker-compose.yml` (`db`, `backend`, `frontend`).
6. **Build & Config Verification:** Verify TypeScript compilation, Vite production bundling, and Docker Compose build configuration.

---

## 4. Verification

- `cd backend && npm run typecheck && npm run build` passes.
- `cd frontend && npm run build` succeeds.
- `docker compose config --quiet` passes.
- `docker compose build` builds both `backend` and `frontend` images cleanly.
