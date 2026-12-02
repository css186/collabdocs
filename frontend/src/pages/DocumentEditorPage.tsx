import { HocuspocusProvider } from "@hocuspocus/provider";
import Collaboration from "@tiptap/extension-collaboration";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowLeft, Check, Cloud, Loader2, Save } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import {
  type DocumentDetail,
  getDocument,
  getWsUrl,
  renameDocument,
} from "../api/documents.ts";
import { EditorToolbar } from "../components/EditorToolbar.tsx";

interface DocumentEditorPageProps {
  docId: string;
  onBack: () => void;
}

type SyncStatus = "connecting" | "syncing" | "saved" | "disconnected";

interface CollabCanvasProps {
  ydoc: Y.Doc;
  provider: HocuspocusProvider;
  onSaveShortcut: () => void;
}

function CollaborativeEditorCanvas({
  ydoc,
  provider,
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
    [ydoc, provider]
  );

  return (
    <>
      <EditorToolbar editor={editor} />
      <div className="mx-auto my-8 max-w-4xl px-4">
        <div className="min-h-[72vh] rounded-xl border border-slate-200 bg-white px-8 py-10 shadow-xs sm:px-14">
          <EditorContent editor={editor} />
        </div>
      </div>
    </>
  );
}

export function DocumentEditorPage({ docId, onBack }: DocumentEditorPageProps) {
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [titleInput, setTitleInput] = useState("");
  const [savedTitle, setSavedTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("connecting");
  const [saving, setSaving] = useState(false);

  const [collab, setCollab] = useState<{
    ydoc: Y.Doc;
    provider: HocuspocusProvider;
  } | null>(null);

  const flushResolverRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    getDocument(docId)
      .then((loaded) => {
        if (cancelled) return;
        setDoc(loaded);
        setTitleInput(loaded.title);
        setSavedTitle(loaded.title);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load document");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [docId]);

  useEffect(() => {
    if (!doc) return;

    const ydoc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: getWsUrl(),
      name: doc.id,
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
  }, [doc]);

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
        const updated = await renameDocument(docId, trimmed);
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
    [docId, savedTitle]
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

  if (error || !doc) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 px-4">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <p className="text-sm font-medium text-red-600">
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
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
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
                className={`w-full max-w-md rounded-md border px-2.5 py-1 text-sm font-semibold focus:outline-none ${
                  titleError
                    ? "border-red-400 bg-red-50 text-red-900 focus:border-red-500"
                    : "border-transparent bg-transparent text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:bg-white"
                }`}
              />
              {titleError && (
                <p className="mt-0.5 text-xs text-red-600">{titleError}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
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

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </header>

      {collab ? (
        <CollaborativeEditorCanvas
          key={doc.id}
          ydoc={collab.ydoc}
          provider={collab.provider}
          onSaveShortcut={() => void handleSave()}
        />
      ) : (
        <div className="py-16 text-center text-sm text-slate-500">
          Connecting to collaboration session...
        </div>
      )}
    </div>
  );
}
