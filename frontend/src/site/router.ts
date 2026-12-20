import { useEffect, useState } from "react";

/*
 * Hash-based routing keeps every page reachable on static
 * AWS Amplify hosting without server-side rewrite rules.
 */

export type Route =
  | "home"
  | "about"
  | "signin"
  | "signup"
  | "app"
  | "upload";

const routePaths: Record<Route, string> = {
  home: "/",
  about: "/about",
  signin: "/signin",
  signup: "/signup",
  app: "/app",
  upload: "/upload",
};

export function parseRoute(hash: string): {
  route: Route;
  section: string | null;
} {
  const path = hash.replace(/^#/, "") || "/";

  const match = (Object.entries(routePaths) as [Route, string][])
    .find(([, value]) => value === path);

  if (match) {
    return { route: match[0], section: null };
  }

  // Plain in-page anchors such as #features map to the home page.
  if (!path.startsWith("/")) {
    return { route: "home", section: path };
  }

  return { route: "home", section: null };
}

export function href(route: Route, section?: string) {
  if (route === "home" && section) return `#${section}`;
  return `#${routePaths[route]}`;
}

export function navigate(route: Route, section?: string) {
  const target = href(route, section);

  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    return;
  }

  window.location.hash = target;
}

export function useRoute() {
  const [state, setState] = useState(() =>
    parseRoute(window.location.hash)
  );

  useEffect(() => {
    const update = () => setState(parseRoute(window.location.hash));
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  return state;
}
