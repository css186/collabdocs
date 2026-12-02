import { randomUUID } from "node:crypto";
import { DEMO_USERS } from "../src/db/seed.js";
import {
  addShareSchema,
  type CreateImportedDocumentInput,
  type DocumentDetail,
  type DocumentListResult,
  DocumentService,
  type DocumentShareInfo,
  type DocumentSummary,
  renameDocumentSchema,
  type UserProfile,
} from "../src/services/documentService.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../src/utils/errors.js";

interface StoredDoc {
  id: string;
  ownerId: string;
  title: string;
  contentHtml: string;
  ydocState: Buffer | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredShare {
  id: string;
  documentId: string;
  userId: string;
  role: "editor";
  createdAt: Date;
}

export class InMemoryDocumentService extends DocumentService {
  public readonly usersMap = new Map<string, UserProfile>();
  public readonly docs = new Map<string, StoredDoc>();
  public readonly shares: StoredShare[] = [];

  constructor() {
    super();
    for (const user of DEMO_USERS) {
      this.usersMap.set(user.id, { ...user });
    }
  }

  override async listUsers(): Promise<UserProfile[]> {
    return Array.from(this.usersMap.values()).sort((a, b) => a.email.localeCompare(b.email));
  }

  override async getUserById(userId: string): Promise<UserProfile | null> {
    return this.usersMap.get(userId) ?? null;
  }

  private getOwner(ownerId: string): UserProfile {
    const owner = this.usersMap.get(ownerId);
    if (!owner) {
      throw new NotFoundError("Owner user not found");
    }
    return owner;
  }

  private toSummary(doc: StoredDoc, accessRole: "owner" | "editor"): DocumentSummary {
    return {
      id: doc.id,
      title: doc.title,
      ownerId: doc.ownerId,
      owner: this.getOwner(doc.ownerId),
      accessRole,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  private toDetail(doc: StoredDoc, accessRole: "owner" | "editor"): DocumentDetail {
    return {
      ...this.toSummary(doc, accessRole),
      contentHtml: doc.contentHtml,
    };
  }

  override async listDocumentsForUser(userId: string): Promise<DocumentListResult> {
    const owned = Array.from(this.docs.values())
      .filter((doc) => doc.ownerId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map((doc) => this.toSummary(doc, "owner"));

    const sharedDocIds = new Set(
      this.shares.filter((share) => share.userId === userId).map((share) => share.documentId)
    );

    const shared = Array.from(this.docs.values())
      .filter((doc) => sharedDocIds.has(doc.id))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map((doc) => this.toSummary(doc, "editor"));

    return { owned, shared };
  }

  override async createDocument(ownerId: string, rawTitle?: string): Promise<DocumentDetail> {
    this.getOwner(ownerId);
    if (rawTitle !== undefined && rawTitle.trim().length === 0) {
      throw new ValidationError("Document title cannot be empty");
    }

    const title = rawTitle?.trim() || "Untitled Document";
    const now = new Date();
    const doc: StoredDoc = {
      id: randomUUID(),
      ownerId,
      title,
      contentHtml: "",
      ydocState: null,
      createdAt: now,
      updatedAt: now,
    };
    this.docs.set(doc.id, doc);
    return this.toDetail(doc, "owner");
  }

  override async createImportedDocument(
    input: CreateImportedDocumentInput
  ): Promise<DocumentDetail> {
    this.getOwner(input.ownerId);
    const now = new Date();
    const doc: StoredDoc = {
      id: randomUUID(),
      ownerId: input.ownerId,
      title: input.title,
      contentHtml: input.contentHtml,
      ydocState: input.ydocState,
      createdAt: now,
      updatedAt: now,
    };
    this.docs.set(doc.id, doc);
    return this.toDetail(doc, "owner");
  }

  private checkAccess(docId: string, userId: string): { doc: StoredDoc; role: "owner" | "editor" } {
    const doc = this.docs.get(docId);
    if (!doc) {
      throw new NotFoundError("Document not found");
    }
    if (doc.ownerId === userId) {
      return { doc, role: "owner" };
    }
    const shared = this.shares.find((s) => s.documentId === docId && s.userId === userId);
    if (!shared) {
      throw new ForbiddenError("You do not have permission to access this document");
    }
    return { doc, role: "editor" };
  }

  private checkOwner(docId: string, userId: string): StoredDoc {
    const doc = this.docs.get(docId);
    if (!doc) {
      throw new NotFoundError("Document not found");
    }
    if (doc.ownerId !== userId) {
      throw new ForbiddenError("Only the document owner can perform this action");
    }
    return doc;
  }

  override async canAccessDocument(docId: string, userId: string): Promise<boolean> {
    try {
      this.checkAccess(docId, userId);
      return true;
    } catch {
      return false;
    }
  }

  override async getDocumentById(id: string, userId: string): Promise<DocumentDetail> {
    const { doc, role } = this.checkAccess(id, userId);
    return this.toDetail(doc, role);
  }

  override async renameDocument(
    id: string,
    userId: string,
    rawTitle: string
  ): Promise<DocumentSummary> {
    const { doc, role } = this.checkAccess(id, userId);
    const parsed = renameDocumentSchema.safeParse({ title: rawTitle });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid document title");
    }
    doc.title = parsed.data.title;
    doc.updatedAt = new Date();
    return this.toSummary(doc, role);
  }

  override async deleteDocument(id: string, userId: string): Promise<void> {
    this.checkOwner(id, userId);
    this.docs.delete(id);
    for (let i = this.shares.length - 1; i >= 0; i -= 1) {
      if (this.shares[i].documentId === id) {
        this.shares.splice(i, 1);
      }
    }
  }

  override async listShares(docId: string, userId: string): Promise<DocumentShareInfo[]> {
    this.checkOwner(docId, userId);
    return this.shares
      .filter((share) => share.documentId === docId)
      .map((share) => ({
        id: share.id,
        documentId: share.documentId,
        user: this.getOwner(share.userId),
        role: share.role,
        createdAt: share.createdAt.toISOString(),
      }));
  }

  override async addShare(
    docId: string,
    ownerId: string,
    rawEmail: string
  ): Promise<DocumentShareInfo> {
    this.checkOwner(docId, ownerId);
    const parsed = addShareSchema.safeParse({ email: rawEmail });
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Valid email is required");
    }

    const email = parsed.data.email.toLowerCase();
    const targetUser = Array.from(this.usersMap.values()).find((u) => u.email === email);
    if (!targetUser) {
      throw new NotFoundError("No user found with that email address");
    }
    if (targetUser.id === ownerId) {
      throw new BadRequestError("Cannot share a document with its owner");
    }

    const existing = this.shares.find((s) => s.documentId === docId && s.userId === targetUser.id);
    if (existing) {
      return {
        id: existing.id,
        documentId: existing.documentId,
        user: targetUser,
        role: "editor",
        createdAt: existing.createdAt.toISOString(),
      };
    }

    const share: StoredShare = {
      id: randomUUID(),
      documentId: docId,
      userId: targetUser.id,
      role: "editor",
      createdAt: new Date(),
    };
    this.shares.push(share);

    return {
      id: share.id,
      documentId: share.documentId,
      user: targetUser,
      role: "editor",
      createdAt: share.createdAt.toISOString(),
    };
  }

  override async removeShare(docId: string, ownerId: string, targetUserId: string): Promise<void> {
    this.checkOwner(docId, ownerId);
    const idx = this.shares.findIndex(
      (s) => s.documentId === docId && s.userId === targetUserId
    );
    if (idx === -1) {
      throw new NotFoundError("Share not found");
    }
    this.shares.splice(idx, 1);
  }
}
