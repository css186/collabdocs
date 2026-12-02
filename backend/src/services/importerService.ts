import path from "node:path";
import { TiptapTransformer } from "@hocuspocus/transformer";
import { generateJSON } from "@tiptap/html/server";
import StarterKit from "@tiptap/starter-kit";
import mammoth from "mammoth";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";
import * as Y from "yjs";
import { BadRequestError, PayloadTooLargeError } from "../utils/errors.js";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const SUPPORTED_EXTENSIONS = [".txt", ".md", ".docx"] as const;

const SERVER_EXTENSIONS = [StarterKit];

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "h1",
    "h2",
    "h3",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "ul",
    "ol",
    "li",
  ],
  allowedAttributes: {},
  transformTags: {
    h4: "h3",
    h5: "h3",
    h6: "h3",
  },
};

export interface ImportedDocumentPayload {
  title: string;
  contentHtml: string;
  ydocState: Buffer;
}

export function deriveTitleFromFilename(filename: string): string {
  const baseName = path.basename(filename).replace(/\.[^/.]+$/, "").trim();
  if (!baseName) {
    return "Imported Document";
  }
  return baseName.slice(0, 255);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function textToHtml(rawText: string): string {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  return lines
    .map((line) => (line.trim() === "" ? "<p></p>" : `<p>${escapeHtml(line)}</p>`))
    .join("");
}

function decodeUtf8Strict(buffer: Buffer): string {
  if (buffer.includes(0)) {
    throw new BadRequestError("Uploaded file appears to be binary or malformed");
  }
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    return decoder.decode(buffer).replace(/^\uFEFF/, "");
  } catch {
    throw new BadRequestError("Uploaded file must be valid UTF-8 text");
  }
}

export async function parseUploadedFile(input: {
  filename: string;
  buffer: Buffer;
}): Promise<ImportedDocumentPayload> {
  const ext = path.extname(input.filename).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(ext as (typeof SUPPORTED_EXTENSIONS)[number])) {
    throw new BadRequestError(
      `Unsupported file type "${ext || "unknown"}". Supported formats: .txt, .md, .docx`
    );
  }

  if (input.buffer.length === 0) {
    throw new BadRequestError("Uploaded file is empty");
  }

  if (input.buffer.length > MAX_UPLOAD_BYTES) {
    throw new PayloadTooLargeError("File exceeds the 2 MB size limit");
  }

  let rawHtml = "";

  if (ext === ".txt") {
    const text = decodeUtf8Strict(input.buffer);
    if (!text.trim()) {
      throw new BadRequestError("Uploaded file contains no readable text");
    }
    rawHtml = textToHtml(text);
  } else if (ext === ".md") {
    const markdownText = decodeUtf8Strict(input.buffer);
    if (!markdownText.trim()) {
      throw new BadRequestError("Uploaded file contains no readable text");
    }
    rawHtml = marked.parse(markdownText, { async: false });
  } else if (ext === ".docx") {
    try {
      const result = await mammoth.convertToHtml({ buffer: input.buffer });
      rawHtml = result.value;
    } catch {
      throw new BadRequestError("Invalid or corrupted .docx file");
    }
  }

  const contentHtml = sanitizeHtml(rawHtml, SANITIZE_OPTIONS).trim();
  const plainText = sanitizeHtml(contentHtml, { allowedTags: [], allowedAttributes: {} }).trim();
  if (!plainText) {
    throw new BadRequestError("Uploaded file contains no readable text");
  }

  const tiptapJson = generateJSON(contentHtml, SERVER_EXTENSIONS);
  const ydoc = TiptapTransformer.toYdoc(tiptapJson, "default", SERVER_EXTENSIONS);
  try {
    const ydocState = Buffer.from(Y.encodeStateAsUpdate(ydoc));
    return {
      title: deriveTitleFromFilename(input.filename),
      contentHtml,
      ydocState,
    };
  } finally {
    ydoc.destroy();
  }
}
