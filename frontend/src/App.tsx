import { useCallback, useEffect, useState } from "react";
import { DashboardPage } from "./pages/DashboardPage.tsx";
import { DocumentEditorPage } from "./pages/DocumentEditorPage.tsx";

function parseDocId(pathname: string): string | null {
  const match = /^\/docs\/([^/]+)\/?$/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname === to) return;
    window.history.pushState({}, "", to);
    setPathname(to);
  }, []);

  const docId = parseDocId(pathname);

  if (docId) {
    return (
      <DocumentEditorPage
        docId={docId}
        onBack={() => navigate("/")}
      />
    );
  }

  return (
    <DashboardPage
      onOpenDocument={(id) => navigate(`/docs/${encodeURIComponent(id)}`)}
    />
  );
}

export default App;
