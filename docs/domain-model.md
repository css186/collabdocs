# CollabDocs Domain Model

## 1. Overview

CollabDocs models collaborative rich-text editing around three core entities—**User**, **Document**, and **DocumentShare**—enforcing single-owner authority, explicit collaborator sharing, and CRDT-backed real-time persistence.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    users {
        uuid id PK
        varchar name
        varchar email UK
        varchar color
        timestamptz created_at
    }

    documents {
        uuid id PK
        uuid owner_id FK
        varchar title
        bytea ydoc_state
        text content_html
        timestamptz created_at
        timestamptz updated_at
    }

    document_shares {
        uuid id PK
        uuid document_id FK
        uuid user_id FK
        varchar role
        timestamptz created_at
    }

    users ||--o{ documents : "owns"
    users ||--o{ document_shares : "is shared on"
    documents ||--o{ document_shares : "grants access via"
```

---

## 3. Entities & Schema Notes

### `users`
- **`id` (`uuid`, PK):** Deterministic UUIDs for seeded demo users (`Alice Chen`, `Bob Lin`, `Carol Wang`) so local/hosted environments share reproducible identities.
- **`name` (`varchar(120)`, NOT NULL):** Display name shown in the User Switcher, share modal, document ownership labels, and live collaboration cursors.
- **`email` (`varchar(255)`, UNIQUE, NOT NULL):** Lookup key used when sharing a document with another user.
- **`color` (`varchar(16)`, NOT NULL):** Hex accent color assigned to each user's live collaborative cursor and presence badge.
- **`created_at` (`timestamptz`, NOT NULL):** Account creation timestamp.

### `documents`
- **`id` (`uuid`, PK):** Document identifier and Hocuspocus collaboration room name.
- **`owner_id` (`uuid`, FK -> `users.id` ON DELETE CASCADE, NOT NULL, INDEXED):** Authoritative owner of the document.
- **`title` (`varchar(255)`, NOT NULL):** Non-empty document title.
- **`ydoc_state` (`bytea`, NULLABLE):** Authoritative Yjs CRDT binary state persisted by Hocuspocus (`onStoreDocument`) and file import.
- **`content_html` (`text`, NOT NULL, DEFAULT `""`):** HTML snapshot populated on import/updates.
- **`created_at` / `updated_at` (`timestamptz`, NOT NULL, `updated_at` INDEXED):** Lifecycle timestamps used for sorting.

### `document_shares`
- **`id` (`uuid`, PK):** Share record identifier.
- **`document_id` (`uuid`, FK -> `documents.id` ON DELETE CASCADE, NOT NULL):** Target document.
- **`user_id` (`uuid`, FK -> `users.id` ON DELETE CASCADE, NOT NULL):** Invited collaborator.
- **`role` (`varchar(32)`, NOT NULL, DEFAULT `'editor'`):** Access level granted to the collaborator.
- **`created_at` (`timestamptz`, NOT NULL):** Timestamp when access was granted.
- **Constraints:** Unique index on `(document_id, user_id)` to prevent duplicate shares; index on `user_id` for fast **"Shared with me"** lookups.

---

## 4. Access Control & Domain Invariants

| Capability | Owner (`owner_id`) | Shared Collaborator (`document_shares`) | Other Users |
| :--- | :---: | :---: | :---: |
| Read document metadata & content | Allowed | Allowed | `403 Forbidden` |
| Edit via Yjs WebSocket | Allowed | Allowed | Rejected (`onAuthenticate`) |
| Rename document (`PATCH`) | Allowed | Allowed | `403 Forbidden` |
| Delete document (`DELETE`) | Allowed | `403 Forbidden` | `403 Forbidden` |
| View / Add / Revoke shares | Allowed | `403 Forbidden` | `403 Forbidden` |

### Key Invariants
1. **Single Owner:** Every document must belong to exactly one user (`owner_id NOT NULL`).
2. **No Self-Sharing:** A document owner cannot share a document with themselves (`400 Bad Request`).
3. **Valid Target User:** Sharing requires an existing user matching the provided email (`404 Not Found` otherwise).
4. **Authenticated Context:** Protected REST endpoints require a valid user context via `X-User-Id` (`401 Unauthorized` if missing or unknown); Hocuspocus connections validate the user `token` in `onAuthenticate`.
