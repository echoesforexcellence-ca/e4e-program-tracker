import { useEffect, useState } from "react";

export type Route = { page: "list" } | { page: "grants" } | { page: "program"; id: number; tab: string; session: number };

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "program" && Number(parts[1]) > 0) {
    return { page: "program", id: Number(parts[1]), tab: parts[2] ?? "roster", session: Number(parts[3]) || 1 };
  }
  if (parts[0] === "grants") return { page: "grants" };
  return { page: "list" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export const go = (path: string) => {
  window.location.hash = path;
};
