import { useCallback, useEffect, useState } from "react";
import {
  FALLBACK_USERS,
  getStoredUserId,
  listUsers,
  setStoredUserId,
  type UserProfile,
} from "./api/documents.ts";
import { DashboardPage } from "./pages/DashboardPage.tsx";
import { DocumentEditorPage } from "./pages/DocumentEditorPage.tsx";

function parseDocId(pathname: string): string | null {
  const match = /^\/docs\/([^/]+)\/?$/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [users, setUsers] = useState<UserProfile[]>(FALLBACK_USERS);
  const [activeUserId, setActiveUserId] = useState<string>(() => getStoredUserId());

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    listUsers()
      .then((loaded) => {
        if (cancelled || loaded.length === 0) return;
        setUsers(loaded);
        setActiveUserId((prev) => {
          if (loaded.some((u) => u.id === prev)) return prev;
          setStoredUserId(loaded[0].id);
          return loaded[0].id;
        });
      })
      .catch(() => {
        // Keep fallback seeded demo users if user directory fails temporarily
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname === to) return;
    window.history.pushState({}, "", to);
    setPathname(to);
  }, []);

  const handleSwitchUser = useCallback((user: UserProfile) => {
    setStoredUserId(user.id);
    setActiveUserId(user.id);
  }, []);

  const currentUser =
    users.find((user) => user.id === activeUserId) ?? users[0] ?? FALLBACK_USERS[0];

  const docId = parseDocId(pathname);

  if (docId) {
    return (
      <DocumentEditorPage
        docId={docId}
        users={users}
        currentUser={currentUser}
        onSwitchUser={handleSwitchUser}
        onBack={() => navigate("/")}
      />
    );
  }

  return (
    <DashboardPage
      users={users}
      currentUser={currentUser}
      onSwitchUser={handleSwitchUser}
      onOpenDocument={(id) => navigate(`/docs/${encodeURIComponent(id)}`)}
    />
  );
}

export default App;
