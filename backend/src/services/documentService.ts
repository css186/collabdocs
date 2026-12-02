import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { type Database, getDb } from "../db/index.js";
import { documents, documentShares, users } from "../db/schema.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";

export type AccessRole = "owner" | "editor";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  color: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  ownerId: string;
  owner: UserProfile;
  accessRole: AccessRole;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  contentHtml: string;
}

export interface DocumentListResult {
  owned: DocumentSummary[];
  shared: DocumentSummary[];
}

export interface DocumentShareInfo {
  id: string;
  documentId: string;
  user: UserProfile;
  role: "editor";
  createdAt: string;
}

export interface CreateImportedDocumentInput {
  ownerId: string;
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

export const addShareSchema = z.object({
  email: z.string().trim().email("A valid user email is required"),
});

function assertValidUuid(id: string): void {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throw new NotFoundError("Document not found");
  }
}

export class DocumentService {
  constructor(private readonly dbProvider: () => Database = getDb) {}

  async listUsers(): Promise<UserProfile[]> {
    const db = this.dbProvider();
    return db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        color: users.color,
      })
      .from(users)
      .orderBy(asc(users.email));
  }

  async getUserById(userId: string): Promise<UserProfile | null> {
    if (!uuidSchema.safeParse(userId).success) {
      return null;
    }

    const db = this.dbProvider();
    const [row] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        color: users.color,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row ?? null;
  }

  async listDocumentsForUser(userId: string): Promise<DocumentListResult> {
    const db = this.dbProvider();

    const ownedRows = await db
      .select({
        id: documents.id,
        title: documents.title,
        ownerId: documents.ownerId,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        ownerName: users.name,
        ownerEmail: users.email,
        ownerColor: users.color,
      })
      .from(documents)
      .innerJoin(users, eq(documents.ownerId, users.id))
      .where(eq(documents.ownerId, userId))
      .orderBy(desc(documents.updatedAt));

    const sharedRows = await db
      .select({
        id: documents.id,
        title: documents.title,
        ownerId: documents.ownerId,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        ownerName: users.name,
        ownerEmail: users.email,
        ownerColor: users.color,
      })
      .from(documentShares)
      .innerJoin(documents, eq(documentShares.documentId, documents.id))
      .innerJoin(users, eq(documents.ownerId, users.id))
      .where(eq(documentShares.userId, userId))
      .orderBy(desc(documents.updatedAt));

    const owned: DocumentSummary[] = ownedRows.map((row) => ({
      id: row.id,
      title: row.title,
      ownerId: row.ownerId,
      owner: {
        id: row.ownerId,
        name: row.ownerName,
        email: row.ownerEmail,
        color: row.ownerColor,
      },
      accessRole: "owner",
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    const shared: DocumentSummary[] = sharedRows.map((row) => ({
      id: row.id,
      title: row.title,
      ownerId: row.ownerId,
      owner: {
        id: row.ownerId,
        name: row.ownerName,
        email: row.ownerEmail,
        color: row.ownerColor,
      },
      accessRole: "editor",
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    return { owned, shared };
  }

  async createDocument(ownerId: string, rawTitle?: string): Promise<DocumentDetail> {
    const parsed = createDocumentSchema.safeParse({ title: rawTitle });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid document title");
    }

    const owner = await this.getUserById(ownerId);
    if (!owner) {
      throw new NotFoundError("Owner user not found");
    }

    const title = parsed.data.title ?? "Untitled Document";
    const db = this.dbProvider();
    const [created] = await db
      .insert(documents)
      .values({ ownerId, title })
      .returning({
        id: documents.id,
        title: documents.title,
        ownerId: documents.ownerId,
        contentHtml: documents.contentHtml,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      });

    return {
      id: created.id,
      title: created.title,
      ownerId: created.ownerId,
      owner,
      accessRole: "owner",
      contentHtml: created.contentHtml,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async createImportedDocument(input: CreateImportedDocumentInput): Promise<DocumentDetail> {
    const owner = await this.getUserById(input.ownerId);
    if (!owner) {
      throw new NotFoundError("Owner user not found");
    }

    const db = this.dbProvider();
    const [created] = await db
      .insert(documents)
      .values({
        ownerId: input.ownerId,
        title: input.title,
        contentHtml: input.contentHtml,
        ydocState: input.ydocState,
      })
      .returning({
        id: documents.id,
        title: documents.title,
        ownerId: documents.ownerId,
        contentHtml: documents.contentHtml,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      });

    return {
      id: created.id,
      title: created.title,
      ownerId: created.ownerId,
      owner,
      accessRole: "owner",
      contentHtml: created.contentHtml,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  private async resolveDocumentAccess(
    docId: string,
    userId: string
  ): Promise<{
    id: string;
    title: string;
    ownerId: string;
    owner: UserProfile;
    contentHtml: string;
    createdAt: Date;
    updatedAt: Date;
    accessRole: AccessRole;
  }> {
    assertValidUuid(docId);
    const db = this.dbProvider();
    const [row] = await db
      .select({
        id: documents.id,
        title: documents.title,
        ownerId: documents.ownerId,
        contentHtml: documents.contentHtml,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        ownerName: users.name,
        ownerEmail: users.email,
        ownerColor: users.color,
      })
      .from(documents)
      .innerJoin(users, eq(documents.ownerId, users.id))
      .where(eq(documents.id, docId))
      .limit(1);

    if (!row) {
      throw new NotFoundError("Document not found");
    }

    const owner: UserProfile = {
      id: row.ownerId,
      name: row.ownerName,
      email: row.ownerEmail,
      color: row.ownerColor,
    };

    if (row.ownerId === userId) {
      return {
        id: row.id,
        title: row.title,
        ownerId: row.ownerId,
        owner,
        contentHtml: row.contentHtml,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        accessRole: "owner",
      };
    }

    const [share] = await db
      .select({ id: documentShares.id })
      .from(documentShares)
      .where(and(eq(documentShares.documentId, docId), eq(documentShares.userId, userId)))
      .limit(1);

    if (!share) {
      throw new ForbiddenError("You do not have permission to access this document");
    }

    return {
      id: row.id,
      title: row.title,
      ownerId: row.ownerId,
      owner,
      contentHtml: row.contentHtml,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      accessRole: "editor",
    };
  }

  private async assertDocumentOwner(docId: string, userId: string): Promise<{ id: string; ownerId: string }> {
    assertValidUuid(docId);
    const db = this.dbProvider();
    const [doc] = await db
      .select({
        id: documents.id,
        ownerId: documents.ownerId,
      })
      .from(documents)
      .where(eq(documents.id, docId))
      .limit(1);

    if (!doc) {
      throw new NotFoundError("Document not found");
    }

    if (doc.ownerId !== userId) {
      throw new ForbiddenError("Only the document owner can perform this action");
    }

    return doc;
  }

  async canAccessDocument(docId: string, userId: string): Promise<boolean> {
    if (!uuidSchema.safeParse(docId).success || !uuidSchema.safeParse(userId).success) {
      return false;
    }

    try {
      await this.resolveDocumentAccess(docId, userId);
      return true;
    } catch {
      return false;
    }
  }

  async getDocumentById(id: string, userId: string): Promise<DocumentDetail> {
    const access = await this.resolveDocumentAccess(id, userId);
    return {
      id: access.id,
      title: access.title,
      ownerId: access.ownerId,
      owner: access.owner,
      accessRole: access.accessRole,
      contentHtml: access.contentHtml,
      createdAt: access.createdAt.toISOString(),
      updatedAt: access.updatedAt.toISOString(),
    };
  }

  async renameDocument(id: string, userId: string, rawTitle: string): Promise<DocumentSummary> {
    const access = await this.resolveDocumentAccess(id, userId);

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
        ownerId: documents.ownerId,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
      });

    if (!updated) {
      throw new NotFoundError("Document not found");
    }

    return {
      id: updated.id,
      title: updated.title,
      ownerId: updated.ownerId,
      owner: access.owner,
      accessRole: access.accessRole,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteDocument(id: string, userId: string): Promise<void> {
    await this.assertDocumentOwner(id, userId);

    const db = this.dbProvider();
    const deleted = await db
      .delete(documents)
      .where(eq(documents.id, id))
      .returning({ id: documents.id });

    if (deleted.length === 0) {
      throw new NotFoundError("Document not found");
    }
  }

  async listShares(docId: string, userId: string): Promise<DocumentShareInfo[]> {
    await this.assertDocumentOwner(docId, userId);

    const db = this.dbProvider();
    const rows = await db
      .select({
        id: documentShares.id,
        documentId: documentShares.documentId,
        role: documentShares.role,
        createdAt: documentShares.createdAt,
        userId: users.id,
        userName: users.name,
        userEmail: users.email,
        userColor: users.color,
      })
      .from(documentShares)
      .innerJoin(users, eq(documentShares.userId, users.id))
      .where(eq(documentShares.documentId, docId))
      .orderBy(asc(documentShares.createdAt));

    return rows.map((row) => ({
      id: row.id,
      documentId: row.documentId,
      role: "editor",
      user: {
        id: row.userId,
        name: row.userName,
        email: row.userEmail,
        color: row.userColor,
      },
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async addShare(docId: string, ownerId: string, rawEmail: string): Promise<DocumentShareInfo> {
    await this.assertDocumentOwner(docId, ownerId);

    const parsed = addShareSchema.safeParse({ email: rawEmail });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Valid email is required");
    }

    const email = parsed.data.email.toLowerCase();
    const db = this.dbProvider();
    const [targetUser] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        color: users.color,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!targetUser) {
      throw new NotFoundError("No user found with that email address");
    }

    if (targetUser.id === ownerId) {
      throw new BadRequestError("Cannot share a document with its owner");
    }

    const [existing] = await db
      .select({
        id: documentShares.id,
        documentId: documentShares.documentId,
        createdAt: documentShares.createdAt,
      })
      .from(documentShares)
      .where(and(eq(documentShares.documentId, docId), eq(documentShares.userId, targetUser.id)))
      .limit(1);

    if (existing) {
      return {
        id: existing.id,
        documentId: existing.documentId,
        user: targetUser,
        role: "editor",
        createdAt: existing.createdAt.toISOString(),
      };
    }

    const [created] = await db
      .insert(documentShares)
      .values({
        documentId: docId,
        userId: targetUser.id,
        role: "editor",
      })
      .returning({
        id: documentShares.id,
        documentId: documentShares.documentId,
        createdAt: documentShares.createdAt,
      });

    return {
      id: created.id,
      documentId: created.documentId,
      user: targetUser,
      role: "editor",
      createdAt: created.createdAt.toISOString(),
    };
  }

  async removeShare(docId: string, ownerId: string, targetUserId: string): Promise<void> {
    await this.assertDocumentOwner(docId, ownerId);

    if (!uuidSchema.safeParse(targetUserId).success) {
      throw new NotFoundError("Share not found");
    }

    const db = this.dbProvider();
    const deleted = await db
      .delete(documentShares)
      .where(and(eq(documentShares.documentId, docId), eq(documentShares.userId, targetUserId)))
      .returning({ id: documentShares.id });

    if (deleted.length === 0) {
      throw new NotFoundError("Share not found");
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
