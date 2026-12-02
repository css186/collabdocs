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

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export const COLD_START_RETRY_DELAY_MS = 4000;
export const COLD_START_MAX_ATTEMPTS = 12;

export function isTransientStartupError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 502 || err.status === 503 || err.status === 504;
  }
  return err instanceof Error;
}

interface ApiEnvelope<T> {
  code: string;
  message: string | null;
  data: T | null;
}

export const DEFAULT_USER_ID = "00000000-0000-4000-8000-000000000001";
const ACTIVE_USER_STORAGE_KEY = "collabdocs_active_user_id";

export const FALLBACK_USERS: UserProfile[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Alice Chen",
    email: "alice@collabdocs.demo",
    color: "#2563eb",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Bob Lin",
    email: "bob@collabdocs.demo",
    color: "#059669",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Carol Wang",
    email: "carol@collabdocs.demo",
    color: "#d97706",
  },
];

export function getStoredUserId(): string {
  try {
    return window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY) ?? DEFAULT_USER_ID;
  } catch {
    return DEFAULT_USER_ID;
  }
}

export function setStoredUserId(userId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
  } catch {
    // Ignore storage errors in restricted contexts
  }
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

async function request<T>(
  path: string,
  init?: RequestInit & { userId?: string; skipUserHeader?: boolean }
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!init?.skipUserHeader && !headers.has("X-User-Id")) {
    headers.set("X-User-Id", init?.userId ?? getStoredUserId());
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!response.ok) {
    throw new ApiError(
      payload?.message ?? `Request failed (${response.status})`,
      response.status,
      payload?.code ?? "API_ERROR"
    );
  }

  if (!payload || payload.data === undefined) {
    throw new ApiError("Invalid server response", response.status);
  }

  return payload.data as T;
}

export function listUsers(): Promise<UserProfile[]> {
  return request<UserProfile[]>("/api/users", { skipUserHeader: true });
}

export function listDocuments(userId?: string): Promise<DocumentListResult> {
  return request<DocumentListResult>("/api/documents", { userId });
}

export function createDocument(title?: string, userId?: string): Promise<DocumentDetail> {
  return request<DocumentDetail>("/api/documents", {
    method: "POST",
    userId,
    body: JSON.stringify(title ? { title } : {}),
  });
}

export function uploadDocument(file: File, userId?: string): Promise<DocumentDetail> {
  const formData = new FormData();
  formData.append("file", file);
  return request<DocumentDetail>("/api/documents/upload", {
    method: "POST",
    userId,
    body: formData,
  });
}

export function getDocument(id: string, userId?: string): Promise<DocumentDetail> {
  return request<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}`, { userId });
}

export function renameDocument(
  id: string,
  title: string,
  userId?: string
): Promise<DocumentSummary> {
  return request<DocumentSummary>(`/api/documents/${encodeURIComponent(id)}`, {
    method: "PATCH",
    userId,
    body: JSON.stringify({ title }),
  });
}

export async function deleteDocument(id: string, userId?: string): Promise<void> {
  await request<null>(`/api/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
    userId,
  });
}

export function listShares(docId: string, userId?: string): Promise<DocumentShareInfo[]> {
  return request<DocumentShareInfo[]>(`/api/documents/${encodeURIComponent(docId)}/shares`, {
    userId,
  });
}

export function addShare(
  docId: string,
  email: string,
  userId?: string
): Promise<DocumentShareInfo> {
  return request<DocumentShareInfo>(`/api/documents/${encodeURIComponent(docId)}/shares`, {
    method: "POST",
    userId,
    body: JSON.stringify({ email }),
  });
}

export async function removeShare(
  docId: string,
  targetUserId: string,
  userId?: string
): Promise<void> {
  await request<null>(
    `/api/documents/${encodeURIComponent(docId)}/shares/${encodeURIComponent(targetUserId)}`,
    {
      method: "DELETE",
      userId,
    }
  );
}
