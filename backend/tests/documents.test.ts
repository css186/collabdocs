import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { DEFAULT_DEMO_USER_ID } from "../src/db/seed.js";
import type { DocumentDetail } from "../src/services/documentService.js";
import { InMemoryDocumentService } from "./inMemoryDocService.js";

const ALICE_HEADERS = { "x-user-id": DEFAULT_DEMO_USER_ID };

describe("Document API", () => {
  it("returns healthy status on /api/health", async () => {
    const app = await buildApp({
      docService: new InMemoryDocumentService(),
      checkDb: async () => true,
      enableHocuspocus: false,
    });

    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: "healthy", database: "ok" });
    await app.close();
  });

  it("supports create, list, get, rename, validation, and delete", async () => {
    const app = await buildApp({
      docService: new InMemoryDocumentService(),
      checkDb: async () => true,
      enableHocuspocus: false,
    });

    // Create blank document
    const createRes = await app.inject({
      method: "POST",
      url: "/api/documents",
      headers: ALICE_HEADERS,
      payload: {},
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().data as DocumentDetail;
    expect(created.title).toBe("Untitled Document");
    expect(created.ownerId).toBe(DEFAULT_DEMO_USER_ID);
    expect(created.accessRole).toBe("owner");

    // List documents
    const listRes = await app.inject({
      method: "GET",
      url: "/api/documents",
      headers: ALICE_HEADERS,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.owned).toHaveLength(1);
    expect(listRes.json().data.shared).toHaveLength(0);

    // Rename document
    const renameRes = await app.inject({
      method: "PATCH",
      url: `/api/documents/${created.id}`,
      headers: ALICE_HEADERS,
      payload: { title: "Q4 Architecture Notes" },
    });
    expect(renameRes.statusCode).toBe(200);
    expect(renameRes.json().data.title).toBe("Q4 Architecture Notes");

    // Reject empty title
    const emptyRenameRes = await app.inject({
      method: "PATCH",
      url: `/api/documents/${created.id}`,
      headers: ALICE_HEADERS,
      payload: { title: "   " },
    });
    expect(emptyRenameRes.statusCode).toBe(422);

    // Get document
    const getRes = await app.inject({
      method: "GET",
      url: `/api/documents/${created.id}`,
      headers: ALICE_HEADERS,
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().data.title).toBe("Q4 Architecture Notes");

    // Delete document
    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/api/documents/${created.id}`,
      headers: ALICE_HEADERS,
    });
    expect(deleteRes.statusCode).toBe(200);

    // 404 after delete
    const missingRes = await app.inject({
      method: "GET",
      url: `/api/documents/${created.id}`,
      headers: ALICE_HEADERS,
    });
    expect(missingRes.statusCode).toBe(404);

    await app.close();
  });
});
