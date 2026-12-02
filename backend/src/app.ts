import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyInstance } from "fastify";
import { createHocuspocusServer, disconnectUserFromDocument } from "./collab/hocuspocus.js";
import { getCorsOrigins, getEnv } from "./config.js";
import { getPool } from "./db/index.js";
import { registerDocumentRoutes } from "./routes/documents.js";
import { DocumentService, documentService } from "./services/documentService.js";
import { MAX_UPLOAD_BYTES } from "./services/importerService.js";
import { AppError } from "./utils/errors.js";
import { errorResponse } from "./utils/response.js";

export interface BuildAppOptions {
  docService?: DocumentService;
  checkDb?: () => Promise<boolean>;
  enableHocuspocus?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const env = getEnv();
  const docService = options.docService ?? documentService;
  const checkDb =
    options.checkDb ??
    (async () => {
      await getPool().query("SELECT 1");
      return true;
    });

  const app = Fastify({
    logger: env.NODE_ENV !== "test",
  });

  await app.register(cors, {
    origin: getCorsOrigins(env),
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-User-Id"],
  });

  await app.register(multipart, {
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: 1,
    },
  });

  await app.register(websocket);

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send(errorResponse(error.code, error.message));
    }

    const fastifyErr = error as { statusCode?: number; code?: string; message?: string };
    if (fastifyErr.code === "FST_REQ_FILE_TOO_LARGE" || fastifyErr.statusCode === 413) {
      return reply
        .status(413)
        .send(errorResponse("PAYLOAD_TOO_LARGE", "File exceeds the 2 MB size limit"));
    }

    if (fastifyErr.statusCode && fastifyErr.statusCode >= 400 && fastifyErr.statusCode < 500) {
      return reply
        .status(fastifyErr.statusCode)
        .send(errorResponse("BAD_REQUEST", fastifyErr.message ?? "Bad request"));
    }

    app.log.error(error);
    return reply.status(500).send(errorResponse("INTERNAL_ERROR", "Internal server error"));
  });

  app.get("/api/health", async (_request, reply) => {
    try {
      await checkDb();
      return {
        status: "healthy",
        database: "ok",
        environment: env.NODE_ENV,
      };
    } catch {
      return reply.status(503).send({
        status: "unhealthy",
        database: "error",
        environment: env.NODE_ENV,
      });
    }
  });

  const hocuspocus =
    options.enableHocuspocus !== false ? createHocuspocusServer(docService) : null;

  await registerDocumentRoutes(app, docService, {
    onShareRevoked: (docId, userId) => disconnectUserFromDocument(hocuspocus, docId, userId),
  });

  if (hocuspocus) {
    app.get("/ws", { websocket: true }, (socket, request) => {
      hocuspocus.handleConnection(socket, request.raw);
    });

    app.get("/ws/*", { websocket: true }, (socket, request) => {
      hocuspocus.handleConnection(socket, request.raw);
    });

    app.addHook("onClose", async () => {
      await hocuspocus.destroy();
    });
  }

  return app;
}
