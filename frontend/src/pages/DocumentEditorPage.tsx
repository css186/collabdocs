import { HocuspocusProvider } from "@hocuspocus/provider";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowLeft, Check, Cloud, Loader2, Lock, RefreshCw, Save, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import {
  ApiError,
  COLD_START_MAX_ATTEMPTS,
  COLD_START_RETRY_DELAY_MS,
  type DocumentDetail,
  getDocument,
  getWsUrl,
  isTransientStartupError,
  renameDocument,
  type UserProfile,
} from "../api/documents.ts";
import { EditorToolbar } from "../components/EditorToolbar.tsx";
import { ShareModal } from "../components/ShareModal.tsx";
import { UserSwitcher } from "../components/UserSwitcher.tsx";

interface DocumentEditorPageProps {
  docId: string;
  users: UserProfile[];
  currentUser: UserProfile;
  onSwitchUser: (user: UserProfile) => void;
  onBack: () => void;
}

type SyncStatus = "connecting" | "syncing" | "saved" | "disconnected";

interface CollabCanvasProps {
  ydoc: Y.Doc;
  provider: HocuspocusProvider;
  currentUser: UserProfile;
  docTitle: string;
  onSaveShortcut: () => void;
}

function CollaborativeEditorCanvas({
  ydoc,
  provider,
  currentUser,
  docTitle,
  onSaveShortcut,
}: CollabCanvasProps) {
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          history: false,
        }),
        Underline,
        Collaboration.configure({
          document: ydoc,
        }),
        CollaborationCursor.configure({
          provider,
          user: {
            name: currentUser.name,
            color: currentUser.color,
          },
        }),
      ],
      editorProps: {
        attributes: {
          class: "tiptap",
        },
        handleKeyDown: (_view, event) => {
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
            event.preventDefault();
            onSaveShortcut();
            return true;
          }
          return false;
        },
      },
    },
    [ydoc, provider, currentUser.name, currentUser.color]
  );

  return (
    <>
      <EditorToolbar editor={editor} docTitle={docTitle} />
      <div className="mx-auto my-8 max-w-4xl px-4 print:my-0 print:max-w-none print:px-0">
        <div className="min-h-[72vh] rounded-xl border border-slate-200 bg-white px-8 py-10 shadow-xs sm:px-14 print:min-h-0 print:rounded-none print:border-none print:px-0 print:py-0 print:shadow-none">
          <EditorContent editor={editor} />
        </div>
      </div>
    </>
  );
}

export function DocumentEditorPage({
  docId,
  users,
  currentUser,
  onSwitchUser,
  onBack,
}: DocumentEditorPageProps) {
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [titleInput, setTitleInput] = useState("");
  const [savedTitle, setSavedTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [wakingUp, setWakingUp] = useState<{ attempt: number; maxAttempts: number } | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("connecting");
  const [saving, setSaving] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [collab, setCollab] = useState<{
    ydoc: Y.Doc;
    provider: HocuspocusProvider;
  } | null>(null);

  const flushResolverRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;

    setLoading(true);
    setDoc(null);
    setError(null);
    setAccessDenied(false);
    setShareOpen(false);
    setWakingUp(null);

    const fetchAttempt = async (attempt: number) => {
      try {
        const loaded = await getDocument(docId, currentUser.id);
        if (cancelled) return;
        setDoc(loaded);
        setTitleInput(loaded.title);
        setSavedTitle(loaded.title);
        setWakingUp(null);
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

        if (err instanceof ApiError && err.status === 403) {
          setAccessDenied(true);
        }
        setWakingUp(null);
        setError(err instanceof Error ? err.message : "Failed to load document");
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
  }, [currentUser.id, docId, reloadNonce]);

  useEffect(() => {
    if (!doc) return;

    const ydoc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: getWsUrl(),
      name: doc.id,
      token: currentUser.id,
      document: ydoc,
      onStatus: ({ status }) => {
        if (status === "connecting") setSyncStatus("connecting");
        else if (status === "disconnected") setSyncStatus("disconnected");
        else setSyncStatus((prev) => (prev === "connecting" ? "saved" : prev));
      },
      onSynced: ({ state }) => {
        if (state) {
          setSyncStatus("saved");
        }
      },
      onAuthenticationFailed: ({ reason }) => {
        setAccessDenied(true);
        setError(reason || "You do not have permission to access this document");
      },
      onClose: ({ event }) => {
        if (event.code === 4403) {
          setAccessDenied(true);
          setError("Your access to this document was revoked.");
        }
      },
      onStateless: ({ payload }) => {
        if (payload === "flushed" && flushResolverRef.current) {
          flushResolverRef.current();
          flushResolverRef.current = null;
        }
      },
    });

    provider.on("unsyncedChanges", (count: number) => {
      setSyncStatus(count > 0 ? "syncing" : "saved");
    });

    setCollab({ ydoc, provider });

    return () => {
      flushResolverRef.current = null;
      provider.destroy();
      ydoc.destroy();
      setCollab(null);
    };
  }, [currentUser.id, doc]);

  const commitTitle = useCallback(
    async (candidateTitle: string): Promise<boolean> => {
      const trimmed = candidateTitle.trim();
      if (!trimmed) {
        setTitleError("Title cannot be empty");
        return false;
      }

      setTitleError(null);
      if (trimmed === savedTitle) {
        setTitleInput(trimmed);
        return true;
      }

      try {
        const updated = await renameDocument(docId, trimmed, currentUser.id);
        setSavedTitle(updated.title);
        setTitleInput(updated.title);
        return true;
      } catch (err) {
        setTitleError(
          err instanceof Error ? err.message : "Failed to rename document"
        );
        return false;
      }
    },
    [currentUser.id, docId, savedTitle]
  );

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setSyncStatus("syncing");

    try {
      const titleOk = await commitTitle(titleInput);
      if (!titleOk) {
        setSaving(false);
        return;
      }

      if (collab) {
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(() => {
            flushResolverRef.current = null;
            resolve();
          }, 1500);

          flushResolverRef.current = () => {
            window.clearTimeout(timeout);
            resolve();
          };

          collab.provider.sendStateless("flush");
        });
      }

      setSyncStatus("saved");
    } finally {
      setSaving(false);
    }
  }, [collab, commitTitle, saving, titleInput]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-500">
        Loading document...
      </div>
    );
  }

  if (wakingUp) {
    return (
      <div className="min-h-screen bg-slate-100">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Documents
            </button>
            <UserSwitcher
              users={users}
              currentUser={currentUser}
              onChangeUser={onSwitchUser}
            />
          </div>
        </header>

        <div className="flex min-h-[75vh] flex-col items-center justify-center px-4">
          <div className="max-w-md rounded-xl border border-blue-200 bg-white p-6 text-center shadow-xs">
            <Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Waking up backend server...
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Free-tier hosting can take 30–50 seconds on first load. Retrying automatically (attempt {wakingUp.attempt}/{wakingUp.maxAttempts}).
            </p>
            <div className="mt-4 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <RefreshCw className="h-4 w-4" />
                Retry now
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Documents
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="min-h-screen bg-slate-100">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Documents
            </button>
            <UserSwitcher
              users={users}
              currentUser={currentUser}
              onChangeUser={onSwitchUser}
            />
          </div>
        </header>

        <div className="flex min-h-[75vh] flex-col items-center justify-center px-4">
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
            {accessDenied && (
              <Lock className="mx-auto mb-2.5 h-8 w-8 text-amber-500" />
            )}
            <h2 className="text-base font-semibold text-slate-900">
              {accessDenied ? "Access Denied" : "Unable to Open Document"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {error ?? "Document not found"}
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Documents
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 print:min-h-0 print:bg-white">
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Documents</span>
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Document title"
                  value={titleInput}
                  maxLength={255}
                  onChange={(e) => {
                    setTitleInput(e.target.value);
                    if (titleError) setTitleError(null);
                  }}
                  onBlur={() => void commitTitle(titleInput)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                  className={`w-full max-w-xs rounded-md border px-2.5 py-1 text-sm font-semibold focus:outline-none sm:max-w-sm ${
                    titleError
                      ? "border-red-400 bg-red-50 text-red-900 focus:border-red-500"
                      : "border-transparent bg-transparent text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:bg-white"
                  }`}
                />
                {doc.accessRole === "editor" && (
                  <span className="hidden shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 md:inline-block">
                    Shared by {doc.owner.name}
                  </span>
                )}
              </div>
              {titleError && (
                <p className="mt-0.5 text-xs text-red-600">{titleError}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex">
              {syncStatus === "connecting" || syncStatus === "syncing" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  <span>
                    {syncStatus === "connecting" ? "Connecting..." : "Syncing..."}
                  </span>
                </>
              ) : syncStatus === "saved" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5 text-amber-600" />
                  <span>Reconnecting...</span>
                </>
              )}
            </div>

            <UserSwitcher
              users={users}
              currentUser={currentUser}
              onChangeUser={onSwitchUser}
            />

            {doc.accessRole === "owner" && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
              >
                <Share2 className="h-4 w-4" />
                <span className="hidden sm:inline">Share</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span className="hidden sm:inline">{saving ? "Saving..." : "Save"}</span>
            </button>
          </div>
        </div>
      </header>

      {collab ? (
        <CollaborativeEditorCanvas
          key={`${doc.id}:${currentUser.id}`}
          ydoc={collab.ydoc}
          provider={collab.provider}
          currentUser={currentUser}
          docTitle={savedTitle || doc.title}
          onSaveShortcut={() => void handleSave()}
        />
      ) : (
        <div className="py-16 text-center text-sm text-slate-500">
          Connecting to collaboration session...
        </div>
      )}

      <ShareModal
        open={shareOpen}
        docId={doc.id}
        docTitle={savedTitle || doc.title}
        currentUser={currentUser}
        users={users}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
