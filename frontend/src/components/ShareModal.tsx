import { Loader2, Share2, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  addShare,
  type DocumentShareInfo,
  listShares,
  removeShare,
  type UserProfile,
} from "../api/documents.ts";

interface ShareModalProps {
  open: boolean;
  docId: string | null;
  docTitle: string;
  currentUser: UserProfile;
  users: UserProfile[];
  onClose: () => void;
}

export function ShareModal({
  open,
  docId,
  docTitle,
  currentUser,
  users,
  onClose,
}: ShareModalProps) {
  const [shares, setShares] = useState<DocumentShareInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadShares = useCallback(async () => {
    if (!docId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await listShares(docId, currentUser.id);
      setShares(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sharing settings");
    } finally {
      setLoading(false);
    }
  }, [currentUser.id, docId]);

  useEffect(() => {
    if (open && docId) {
      setEmail("");
      setError(null);
      void loadShares();
    }
  }, [docId, loadShares, open]);

  if (!open || !docId) return null;

  const shareWithEmail = async (targetEmail: string) => {
    const trimmed = targetEmail.trim();
    if (!trimmed) {
      setError("Please enter a user email address.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await addShare(docId, trimmed, currentUser.id);
      setShares((prev) =>
        prev.some((item) => item.user.id === created.user.id) ? prev : [...prev, created]
      );
      setEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to share document");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (targetUserId: string) => {
    setRemovingId(targetUserId);
    setError(null);
    try {
      await removeShare(docId, targetUserId, currentUser.id);
      setShares((prev) => prev.filter((item) => item.user.id !== targetUserId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke access");
    } finally {
      setRemovingId(null);
    }
  };

  const sharedUserIds = new Set(shares.map((item) => item.user.id));
  const quickPickUsers = users.filter(
    (user) => user.id !== currentUser.id && !sharedUserIds.has(user.id)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="share-modal-title"
              className="flex items-center gap-2 text-lg font-semibold text-slate-900"
            >
              <Share2 className="h-4 w-4 text-blue-600" />
              Share Document
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">{docTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close share dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void shareWithEmail(email);
          }}
          className="flex gap-2"
        >
          <input
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError(null);
            }}
            placeholder="Enter collaborator email..."
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Share
          </button>
        </form>

        {quickPickUsers.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-medium text-slate-500">Quick add demo teammates</p>
            <div className="flex flex-wrap gap-1.5">
              {quickPickUsers.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => void shareWithEmail(user.email)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: user.color }}
                  />
                  {user.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="mt-5 border-t border-slate-200 pt-4">
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            People with access
          </h3>

          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: currentUser.color }}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {currentUser.name} (you)
                  </p>
                  <p className="truncate text-xs text-slate-500">{currentUser.email}</p>
                </div>
              </div>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                Owner
              </span>
            </div>

            {loading ? (
              <p className="py-3 text-center text-xs text-slate-500">Loading collaborators...</p>
            ) : shares.length === 0 ? (
              <p className="py-2 text-xs text-slate-400">
                Not shared with anyone yet.
              </p>
            ) : (
              shares.map((share) => (
                <div
                  key={share.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: share.user.color }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {share.user.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">{share.user.email}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      Editor
                    </span>
                    <button
                      type="button"
                      disabled={removingId === share.user.id}
                      onClick={() => void handleRemove(share.user.id)}
                      className="rounded-md px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                    >
                      {removingId === share.user.id ? "Removing..." : "Remove"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
