import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  DocumentService,
  documentService,
  type UserProfile,
} from "../services/documentService.js";
import { parseUploadedFile } from "../services/importerService.js";
import {
  BadRequestError,
  PayloadTooLargeError,
  UnauthorizedError,
  ValidationError,
} from "../utils/errors.js";
import { successResponse } from "../utils/response.js";

const createBodySchema = z
  .object({
    title: z.string().optional(),
  })
  .optional();

const renameBodySchema = z.object({
  title: z.string({ required_error: "Document title is required" }),
});

const shareBodySchema = z.object({
  email: z.string({ required_error: "Email is required" }),
});

export interface RegisterDocumentRoutesOptions {
  onShareRevoked?: (docId: string, userId: string) => void;
}

async function requireUser(
  request: FastifyRequest,
  service: DocumentService
): Promise<UserProfile> {
  const header = request.headers["x-user-id"];
  const userId = typeof header === "string" ? header.trim() : "";
  if (!userId) {
    throw new UnauthorizedError("X-User-Id header is required");
  }

  const user = await service.getUserById(userId);
  if (!user) {
    throw new UnauthorizedError("Invalid or unknown user");
  }

  return user;
}

export async function registerDocumentRoutes(
  app: FastifyInstance,
  service: DocumentService = documentService,
  options: RegisterDocumentRoutesOptions = {}
): Promise<void> {
  app.get("/api/users", async () => {
    const users = await service.listUsers();
    return successResponse(users);
  });

  app.get("/api/documents", async (request) => {
    const user = await requireUser(request, service);
    const docs = await service.listDocumentsForUser(user.id);
    return successResponse(docs);
  });

  app.post("/api/documents", async (request, reply) => {
    const user = await requireUser(request, service);
    const parsed = createBodySchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid request body");
    }

    const created = await service.createDocument(user.id, parsed.data?.title);
    return reply.status(201).send(successResponse(created, "Document created"));
  });

  app.post("/api/documents/upload", async (request, reply) => {
    const user = await requireUser(request, service);

    if (!request.isMultipart()) {
      throw new BadRequestError("Request must be multipart/form-data");
    }

    const file = await request.file();
    if (!file) {
      throw new BadRequestError("No file provided");
    }

    const buffer = await file.toBuffer();
    if (file.file.truncated) {
      throw new PayloadTooLargeError("File exceeds the 2 MB size limit");
    }

    const imported = await parseUploadedFile({
      filename: file.filename,
      buffer,
    });

    const created = await service.createImportedDocument({
      ...imported,
      ownerId: user.id,
    });
    return reply.status(201).send(successResponse(created, "File imported as document"));
  });

  app.get<{ Params: { id: string } }>("/api/documents/:id", async (request) => {
    const user = await requireUser(request, service);
    const doc = await service.getDocumentById(request.params.id, user.id);
    return successResponse(doc);
  });

  app.patch<{ Params: { id: string } }>("/api/documents/:id", async (request) => {
    const user = await requireUser(request, service);
    const parsed = renameBodySchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid request body");
    }

    const updated = await service.renameDocument(request.params.id, user.id, parsed.data.title);
    return successResponse(updated, "Document renamed");
  });

  app.delete<{ Params: { id: string } }>("/api/documents/:id", async (request, reply) => {
    const user = await requireUser(request, service);
    await service.deleteDocument(request.params.id, user.id);
    return reply.status(200).send(successResponse(null, "Document deleted"));
  });

  app.get<{ Params: { id: string } }>("/api/documents/:id/shares", async (request) => {
    const user = await requireUser(request, service);
    const shares = await service.listShares(request.params.id, user.id);
    return successResponse(shares);
  });

  app.post<{ Params: { id: string } }>("/api/documents/:id/shares", async (request, reply) => {
    const user = await requireUser(request, service);
    const parsed = shareBodySchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid request body");
    }

    const share = await service.addShare(request.params.id, user.id, parsed.data.email);
    return reply.status(201).send(successResponse(share, "Document shared"));
  });

  app.delete<{ Params: { id: string; userId: string } }>(
    "/api/documents/:id/shares/:userId",
    async (request, reply) => {
      const user = await requireUser(request, service);
      await service.removeShare(request.params.id, user.id, request.params.userId);
      options.onShareRevoked?.(request.params.id, request.params.userId);
      return reply.status(200).send(successResponse(null, "Access removed"));
    }
  );
}
