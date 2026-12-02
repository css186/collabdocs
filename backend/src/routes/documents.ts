import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { DocumentService, documentService } from "../services/documentService.js";
import { parseUploadedFile } from "../services/importerService.js";
import { BadRequestError, PayloadTooLargeError, ValidationError } from "../utils/errors.js";
import { successResponse } from "../utils/response.js";

const createBodySchema = z
  .object({
    title: z.string().optional(),
  })
  .optional();

const renameBodySchema = z.object({
  title: z.string({ required_error: "Document title is required" }),
});

export async function registerDocumentRoutes(
  app: FastifyInstance,
  service: DocumentService = documentService
): Promise<void> {
  app.get("/api/documents", async () => {
    const docs = await service.listDocuments();
    return successResponse(docs);
  });

  app.post("/api/documents", async (request, reply) => {
    const parsed = createBodySchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid request body");
    }

    const created = await service.createDocument(parsed.data?.title);
    return reply.status(201).send(successResponse(created, "Document created"));
  });

  app.post("/api/documents/upload", async (request, reply) => {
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

    const created = await service.createImportedDocument(imported);
    return reply.status(201).send(successResponse(created, "File imported as document"));
  });

  app.get<{ Params: { id: string } }>("/api/documents/:id", async (request) => {
    const doc = await service.getDocumentById(request.params.id);
    return successResponse(doc);
  });

  app.patch<{ Params: { id: string } }>("/api/documents/:id", async (request) => {
    const parsed = renameBodySchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid request body");
    }

    const updated = await service.renameDocument(request.params.id, parsed.data.title);
    return successResponse(updated, "Document renamed");
  });

  app.delete<{ Params: { id: string } }>("/api/documents/:id", async (request, reply) => {
    await service.deleteDocument(request.params.id);
    return reply.status(200).send(successResponse(null, "Document deleted"));
  });
}
