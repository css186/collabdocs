import { FileText, FileUp, Loader2, Plus, RefreshCw, Share2, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import {
  COLD_START_MAX_ATTEMPTS,
  COLD_START_RETRY_DELAY_MS,
  createDocument,
  deleteDocument,
  type DocumentSummary,
  isTransientStartupError,
  listDocuments,
  type UserProfile,
} from "../api/documents.ts";
import { ShareModal } from "../components/ShareModal.tsx";
import { UploadModal } from "../components/UploadModal.tsx";
import { UserSwitcher } from "../components/UserSwitcher.tsx";

interface DashboardPageProps {
  users: UserProfile[];
  currentUser: UserProfile;
  onSwitchUser: (user: UserProfile) => void;
  onOpenDocument: (id: string) => void;
}

export function DashboardPage({
  users,
  currentUser,
  onSwitchUser,
  onOpenDocument,
}: DashboardPageProps) {
  const [ownedDocs, setOwnedDocs] = useState<DocumentSummary[]>([]);
  const [sharedDocs, setSharedDocs] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [wakingUp, setWakingUp] = useState<{ attempt: number; maxAttempts: number } | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [creating, setCreating] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<{ id: string; title: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;

    setLoading(true);
    setError(null);
    setWakingUp(null);

    const fetchAttempt = async (attempt: number) => {
      try {
        const data = await listDocuments(currentUser.id);
        if (cancelled) return;
        setOwnedDocs(data.owned);
        setSharedDocs(data.shared);
        setWakingUp(null);
        setError(null);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        if (isTransientStartupError(err) && attempt < COLD_START_MAX_ATTEMPTS) {
          setWakingUp({ attempt, maxAttempts: COLD_START_MAX_ATTEMPTS });
          setLoading(false);
          retryTimer = window.setTimeout(() => {
            void fetchAttempt(attempt + 1);
          }, COLD_START_RETRY_DELAY_MS);
          return;
        }

        setWakingUp(null);
        setError(err instanceof Error ? err.message : "Failed to load documents");
        setLoading(false);
      }
    };

    void fetchAttempt(1);

    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [currentUser.id, reloadNonce]);

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const created = await createDocument(undefined, currentUser.id);
      onOpenDocument(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create document");
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    setError(null);
    try {
      await deleteDocument(id, currentUser.id);
      setOwnedDocs((prev) => prev.filter((doc) => doc.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to delete "${title}"`);
    }
  };

  const formatTimestamp = (iso: string) =>
    new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const isWaitingForBackend = loading || wakingUp !== null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold tracking-tight">CollabDocs</span>
          </div>

          <div className="flex items-center gap-2.5">
            <UserSwitcher
              users={users}
              currentUser={currentUser}
              onChangeUser={onSwitchUser}
            />

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4" />
              <span className="hidden sm:inline">Import File</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">
                {creating ? "Creating..." : "New Document"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6">
        {wakingUp && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
              <div>
                <p className="font-medium">Waking up backend server...</p>
                <p className="text-xs text-blue-700">
                  Free-tier hosting can take 30–50 seconds on first load. Retrying automatically (attempt {wakingUp.attempt}/{wakingUp.maxAttempts}).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry now
            </button>
          </div>
        )}

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-lg font-semibold text-slate-800">Owned by me</h1>
            <span className="text-sm text-slate-500">
              {ownedDocs.length} {ownedDocs.length === 1 ? "document" : "documents"}
            </span>
          </div>

          {isWaitingForBackend ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              {wakingUp ? "Waiting for backend server to wake up..." : "Loading documents..."}
            </div>
          ) : ownedDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" />
              <h2 className="text-base font-medium text-slate-800">No owned documents yet</h2>
              <p className="mt-1 text-sm text-slate-500">
                Create a blank document or import a .txt, .md, or .docx file (max 2 MB).
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <FileUp className="h-4 w-4" />
                  Import File
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreate()}
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  New Document
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <ul className="divide-y divide-slate-200">
                {ownedDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDocument(doc.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <FileText className="h-5 w-5 shrink-0 text-blue-600" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{doc.title}</p>
                        <p className="text-xs text-slate-500">
                          Updated {formatTimestamp(doc.updatedAt)}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Share ${doc.title}`}
                        title="Share document"
                        onClick={() => setShareTarget({ id: doc.id, title: doc.title })}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Share</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete ${doc.title}`}
                        title="Delete document"
                        onClick={() => void handleDelete(doc.id, doc.title)}
                        className="rounded-md p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-800">
              <Users className="h-4 w-4 text-slate-500" />
              Shared with me
            </h2>
            <span className="text-sm text-slate-500">
              {sharedDocs.length} {sharedDocs.length === 1 ? "document" : "documents"}
            </span>
          </div>

          {isWaitingForBackend ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              {wakingUp ? "Waiting for backend server to wake up..." : "Loading shared documents..."}
            </div>
          ) : sharedDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Documents shared with {currentUser.name} will appear here.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <ul className="divide-y divide-slate-200">
                {sharedDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDocument(doc.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <FileText className="h-5 w-5 shrink-0 text-emerald-600" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{doc.title}</p>
                        <p className="text-xs text-slate-500">
                          Shared by {doc.owner.name} · Updated {formatTimestamp(doc.updatedAt)}
                        </p>
                      </div>
                    </button>

                    <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      Editor
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onImported={(docId) => {
          setUploadOpen(false);
          onOpenDocument(docId);
        }}
      />

      <ShareModal
        open={shareTarget !== null}
        docId={shareTarget?.id ?? null}
        docTitle={shareTarget?.title ?? ""}
        currentUser={currentUser}
        users={users}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
