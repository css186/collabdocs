export interface DocumentSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  contentHtml: string;
}

interface ApiEnvelope<T> {
  code: string;
  message: string | null;
  data: T | null;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export function getWsUrl(): string {
  const configured = (import.meta.env.VITE_WS_URL ?? "").trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!response.ok) {
    throw new Error(payload?.message ?? `Request failed (${response.status})`);
  }

  if (!payload || payload.data === undefined) {
    throw new Error("Invalid server response");
  }

  return payload.data as T;
}

export function listDocuments(): Promise<DocumentSummary[]> {
  return request<DocumentSummary[]>("/api/documents");
}

export function createDocument(title?: string): Promise<DocumentDetail> {
  return request<DocumentDetail>("/api/documents", {
    method: "POST",
    body: JSON.stringify(title ? { title } : {}),
  });
}

export function uploadDocument(file: File): Promise<DocumentDetail> {
  const formData = new FormData();
  formData.append("file", file);
  return request<DocumentDetail>("/api/documents/upload", {
    method: "POST",
    body: formData,
  });
}

export function getDocument(id: string): Promise<DocumentDetail> {
  return request<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}`);
}

export function renameDocument(id: string, title: string): Promise<DocumentSummary> {
  return request<DocumentSummary>(`/api/documents/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function deleteDocument(id: string): Promise<void> {
  await request<null>(`/api/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
