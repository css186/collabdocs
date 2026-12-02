import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";
import { DocumentService, documentService } from "../services/documentService.js";

export function createHocuspocusServer(service: DocumentService = documentService): Hocuspocus {
  const hocuspocus = new Hocuspocus({
    quiet: true,
    debounce: 600,
    maxDebounce: 3000,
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
