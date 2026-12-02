import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";
import { DocumentService, documentService } from "../services/documentService.js";

export function createHocuspocusServer(service: DocumentService = documentService): Hocuspocus {
  const hocuspocus = new Hocuspocus({
    quiet: true,
    debounce: 600,
    maxDebounce: 3000,
    async onAuthenticate(data) {
      const userId = typeof data.token === "string" ? data.token.trim() : "";
      if (!userId) {
        throw new Error("Authentication required");
      }

      const user = await service.getUserById(userId);
      if (!user) {
        throw new Error("Invalid user");
      }

      const allowed = await service.canAccessDocument(data.documentName, user.id);
      if (!allowed) {
        throw new Error("Access denied");
      }

      return { userId: user.id };
    },
    async onLoadDocument(data) {
      const state = await service.loadYDocState(data.documentName);
      if (state && state.length > 0) {
        Y.applyUpdate(data.document, new Uint8Array(state));
      }
      return data.document;
    },
    async onStoreDocument(data) {
      const encoded = Buffer.from(Y.encodeStateAsUpdate(data.document));
      await service.saveYDocState(data.documentName, encoded);
    },
    async onStateless(data) {
      if (data.payload === "flush") {
        const encoded = Buffer.from(Y.encodeStateAsUpdate(data.document));
        await service.saveYDocState(data.documentName, encoded);
        data.connection.sendStateless("flushed");
      }
    },
  });

  return hocuspocus;
}

export function disconnectUserFromDocument(
  hocuspocus: Hocuspocus | null | undefined,
  docId: string,
  userId: string
): void {
  if (!hocuspocus) return;
  const doc = hocuspocus.documents.get(docId);
  if (!doc) return;

  for (const entry of doc.connections.values()) {
    const context = entry.connection.context as { userId?: string } | undefined;
    if (context?.userId === userId) {
      entry.connection.close({ code: 4403, reason: "Access revoked" });
    }
  }
}
