import { useSyncExternalStore } from "react";

import { Demo } from "./demo/demo";
import { GitHubApp } from "./github/app";
import { parseRoute } from "./github/route";

function subscribe(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const route = parseRoute(hash);
  return route === undefined ? <Demo /> : <GitHubApp key={hash} route={route} />;
}
