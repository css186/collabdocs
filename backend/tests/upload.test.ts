import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import {
  type CreateImportedDocumentInput,
  type DocumentDetail,
  DocumentService,
} from "../src/services/documentService.js";
import { MAX_UPLOAD_BYTES, parseUploadedFile } from "../src/services/importerService.js";

class UploadTestDocumentService extends DocumentService {
  public readonly stored = new Map<string, CreateImportedDocumentInput & { id: string }>();

  override async createImportedDocument(
    input: CreateImportedDocumentInput
  ): Promise<DocumentDetail> {
    const id = randomUUID();
    this.stored.set(id, { id, ...input });
    const now = new Date().toISOString();
    return {
      id,
      title: input.title,
      contentHtml: input.contentHtml,
      createdAt: now,
      updatedAt: now,
    };
  }
}

function buildMultipartPayload(filename: string, content: Buffer, contentType = "text/plain") {
  const boundary = "----TestBoundary12345";
  const header = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
      `Content-Type: ${contentType}\r\n\r\n`
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    boundary,
    body: Buffer.concat([header, content, footer]),
  };
}

describe("File Importer & Upload API", () => {
  it("parses .md and .txt files into sanitized HTML and YDoc binary", async () => {
    const mdResult = await parseUploadedFile({
      filename: "meeting-notes.md",
      buffer: Buffer.from("# Sprint Sync\n\n- **Bold** item\n- _Italic_ item\n<script>alert(1)</script>"),
    });

    expect(mdResult.title).toBe("meeting-notes");
    expect(mdResult.contentHtml).toContain("<h1>Sprint Sync</h1>");
    expect(mdResult.contentHtml).toContain("<strong>Bold</strong>");
    expect(mdResult.contentHtml).not.toContain("<script>");
    expect(mdResult.ydocState.length).toBeGreaterThan(0);

    const txtResult = await parseUploadedFile({
      filename: "notes.txt",
      buffer: Buffer.from("Line one\nLine two"),
    });
    expect(txtResult.title).toBe("notes");
    expect(txtResult.contentHtml).toBe("<p>Line one</p><p>Line two</p>");
  });

  it("uploads a valid .md file via POST /api/documents/upload", async () => {
    const service = new UploadTestDocumentService();
    const app = await buildApp({
      docService: service,
      checkDb: async () => true,
      enableHocuspocus: false,
    });

    const { boundary, body } = buildMultipartPayload(
      "roadmap.md",
      Buffer.from("## Q1 Goals\n\n1. Ship editor"),
      "text/markdown"
    );

    const res = await app.inject({
      method: "POST",
      url: "/api/documents/upload",
      headers: {
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      payload: body,
    });

    expect(res.statusCode).toBe(201);
    const created = res.json().data as DocumentDetail;
    expect(created.title).toBe("roadmap");
    expect(created.contentHtml).toContain("<h2>Q1 Goals</h2>");
    expect(service.stored.get(created.id)?.ydocState.length).toBeGreaterThan(0);

    await app.close();
  });

  it("rejects unsupported extensions, empty files, corrupted .docx, and oversized payloads", async () => {
    const service = new UploadTestDocumentService();
    const app = await buildApp({
      docService: service,
      checkDb: async () => true,
      enableHocuspocus: false,
    });

    // Unsupported extension
    const pdf = buildMultipartPayload("bad.pdf", Buffer.from("%PDF-1.4"), "application/pdf");
    const pdfRes = await app.inject({
      method: "POST",
      url: "/api/documents/upload",
      headers: { "content-type": `multipart/form-data; boundary=${pdf.boundary}` },
      payload: pdf.body,
    });
    expect(pdfRes.statusCode).toBe(400);

    // Empty file
    const empty = buildMultipartPayload("empty.txt", Buffer.from("   "));
    const emptyRes = await app.inject({
      method: "POST",
      url: "/api/documents/upload",
      headers: { "content-type": `multipart/form-data; boundary=${empty.boundary}` },
      payload: empty.body,
    });
    expect(emptyRes.statusCode).toBe(400);

    // Corrupted .docx
    const badDocx = buildMultipartPayload("broken.docx", Buffer.from("not-a-zip"));
    const badDocxRes = await app.inject({
      method: "POST",
      url: "/api/documents/upload",
      headers: { "content-type": `multipart/form-data; boundary=${badDocx.boundary}` },
      payload: badDocx.body,
    });
    expect(badDocxRes.statusCode).toBe(400);

    // Oversized (> 2MB)
    const big = buildMultipartPayload("huge.txt", Buffer.alloc(MAX_UPLOAD_BYTES + 1024, "a"));
    const bigRes = await app.inject({
      method: "POST",
      url: "/api/documents/upload",
      headers: { "content-type": `multipart/form-data; boundary=${big.boundary}` },
      payload: big.body,
    });
    expect(bigRes.statusCode).toBe(413);

    await app.close();
  });
});
