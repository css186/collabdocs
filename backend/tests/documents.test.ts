import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import {
  type DocumentDetail,
  DocumentService,
  type DocumentSummary,
  renameDocumentSchema,
} from "../src/services/documentService.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";

class InMemoryDocumentService extends DocumentService {
  private readonly store = new Map<
    string,
    { id: string; title: string; contentHtml: string; ydocState: Buffer | null; createdAt: Date; updatedAt: Date }
  >();

  override async listDocuments(): Promise<DocumentSummary[]> {
    return Array.from(this.store.values())
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map((doc) => ({
        id: doc.id,
        title: doc.title,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      }));
  }

  override async createDocument(rawTitle?: string): Promise<DocumentDetail> {
    const title = rawTitle?.trim() || "Untitled Document";
    if (rawTitle !== undefined && rawTitle.trim().length === 0) {
      throw new ValidationError("Document title cannot be empty");
    }
    const now = new Date();
    const doc = {
      id: randomUUID(),
      title,
      contentHtml: "",
      ydocState: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(doc.id, doc);
    return {
      id: doc.id,
      title: doc.title,
      contentHtml: doc.contentHtml,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  override async getDocumentById(id: string): Promise<DocumentDetail> {
    const doc = this.store.get(id);
    if (!doc) {
      throw new NotFoundError("Document not found");
    }
    return {
      id: doc.id,
      title: doc.title,
      contentHtml: doc.contentHtml,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  override async renameDocument(id: string, rawTitle: string): Promise<DocumentSummary> {
    const parsed = renameDocumentSchema.safeParse({ title: rawTitle });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid document title");
    }
    const doc = this.store.get(id);
    if (!doc) {
      throw new NotFoundError("Document not found");
    }
    doc.title = parsed.data.title;
    doc.updatedAt = new Date();
    return {
      id: doc.id,
      title: doc.title,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  override async deleteDocument(id: string): Promise<void> {
    if (!this.store.delete(id)) {
      throw new NotFoundError("Document not found");
    }
  }
}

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
      payload: {},
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().data as DocumentDetail;
    expect(created.title).toBe("Untitled Document");

    // List documents
    const listRes = await app.inject({ method: "GET", url: "/api/documents" });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data).toHaveLength(1);

    // Rename document
    const renameRes = await app.inject({
      method: "PATCH",
      url: `/api/documents/${created.id}`,
      payload: { title: "Q4 Architecture Notes" },
    });
    expect(renameRes.statusCode).toBe(200);
    expect(renameRes.json().data.title).toBe("Q4 Architecture Notes");

    // Reject empty title
    const emptyRenameRes = await app.inject({
      method: "PATCH",
      url: `/api/documents/${created.id}`,
      payload: { title: "   " },
    });
    expect(emptyRenameRes.statusCode).toBe(422);

    // Get document
    const getRes = await app.inject({ method: "GET", url: `/api/documents/${created.id}` });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().data.title).toBe("Q4 Architecture Notes");

    // Delete document
    const deleteRes = await app.inject({ method: "DELETE", url: `/api/documents/${created.id}` });
    expect(deleteRes.statusCode).toBe(200);

    // 404 after delete
    const missingRes = await app.inject({ method: "GET", url: `/api/documents/${created.id}` });
    expect(missingRes.statusCode).toBe(404);

    await app.close();
  });
});
