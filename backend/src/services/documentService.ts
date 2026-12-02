import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { type Database, getDb } from "../db/index.js";
import { documents } from "../db/schema.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";

export interface DocumentSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  contentHtml: string;
}

export interface CreateImportedDocumentInput {
  title: string;
  contentHtml: string;
  ydocState: Buffer;
}

const uuidSchema = z.string().uuid();

export const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Document title cannot be empty")
    .max(255, "Document title must be 255 characters or fewer")
    .optional(),
});

export const renameDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Document title cannot be empty")
    .max(255, "Document title must be 255 characters or fewer"),
});

function assertValidUuid(id: string): void {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throw new NotFoundError("Document not found");
  }
}

export class DocumentService {
  constructor(private readonly dbProvider: () => Database = getDb) {}

  async listDocuments(): Promise<DocumentSummary[]> {
    const db = this.dbProvider();
    const rows = await db
      .select({
        id: documents.id,
        title: documents.title,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      })
      .from(documents)
      .orderBy(desc(documents.updatedAt));

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async createDocument(rawTitle?: string): Promise<DocumentDetail> {
    const parsed = createDocumentSchema.safeParse({ title: rawTitle });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid document title");
    }

    const title = parsed.data.title ?? "Untitled Document";
    const db = this.dbProvider();
    const [created] = await db
      .insert(documents)
      .values({ title })
      .returning({
        id: documents.id,
        title: documents.title,
        contentHtml: documents.contentHtml,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      });

    return {
      id: created.id,
      title: created.title,
      contentHtml: created.contentHtml,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async createImportedDocument(input: CreateImportedDocumentInput): Promise<DocumentDetail> {
    const db = this.dbProvider();
    const [created] = await db
      .insert(documents)
      .values({
        title: input.title,
        contentHtml: input.contentHtml,
        ydocState: input.ydocState,
      })
      .returning({
        id: documents.id,
        title: documents.title,
        contentHtml: documents.contentHtml,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      });

    return {
      id: created.id,
      title: created.title,
      contentHtml: created.contentHtml,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async getDocumentById(id: string): Promise<DocumentDetail> {
    assertValidUuid(id);
    const db = this.dbProvider();
    const [row] = await db
      .select({
        id: documents.id,
        title: documents.title,
        contentHtml: documents.contentHtml,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      })
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundError("Document not found");
    }

    return {
      id: row.id,
      title: row.title,
      contentHtml: row.contentHtml,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async renameDocument(id: string, rawTitle: string): Promise<DocumentSummary> {
    assertValidUuid(id);
    const parsed = renameDocumentSchema.safeParse({ title: rawTitle });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid document title");
    }

    const db = this.dbProvider();
    const [updated] = await db
      .update(documents)
      .set({
        title: parsed.data.title,
        updatedAt: new Date(),
      })
      .where(eq(documents.id, id))
      .returning({
        id: documents.id,
        title: documents.title,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      });

    if (!updated) {
      throw new NotFoundError("Document not found");
    }

    return {
      id: updated.id,
      title: updated.title,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteDocument(id: string): Promise<void> {
    assertValidUuid(id);
    const db = this.dbProvider();
    const deleted = await db
      .delete(documents)
      .where(eq(documents.id, id))
      .returning({ id: documents.id });

    if (deleted.length === 0) {
      throw new NotFoundError("Document not found");
    }
  }

  async loadYDocState(id: string): Promise<Buffer | null> {
    assertValidUuid(id);
    const db = this.dbProvider();
    const [row] = await db
      .select({
        id: documents.id,
        ydocState: documents.ydocState,
      })
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundError("Document not found");
    }

    return row.ydocState ?? null;
  }

  async saveYDocState(id: string, state: Buffer): Promise<void> {
    assertValidUuid(id);
    const db = this.dbProvider();
    await db
      .update(documents)
      .set({
        ydocState: state,
        updatedAt: new Date(),
      })
      .where(eq(documents.id, id));
  }
}

export const documentService = new DocumentService();
