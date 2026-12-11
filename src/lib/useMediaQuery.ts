import { useEffect, useState } from "react";

/**
 * SSR-safe matchMedia hook. Initial value is false on the server and during
 * hydration; the real value is read in the state initializer on the client
 * and kept in sync via a change listener.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia(query).matches : false,
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** Tailwind `lg` breakpoint (64rem at default root size). */
export const LG_MEDIA_QUERY = "(min-width: 1024px)";
