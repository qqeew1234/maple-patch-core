import { useCallback, useSyncExternalStore } from "react";

/** 서버 스냅샷: SSR HTML과 클라이언트 하이드레이션 첫 렌더를 모두 false로 일치시킵니다. */
function getServerSnapshot(): boolean {
  return false;
}

/**
 * SSR-safe matchMedia hook. The server snapshot is always `false`, so the
 * first client render during hydration matches the SSR markup exactly; the
 * real value is then synced from `window.matchMedia` after hydration.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  const getSnapshot = useCallback(
    () => window.matchMedia(query).matches,
    [query],
  );

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Tailwind `lg` breakpoint (64rem at default root size). */
export const LG_MEDIA_QUERY = "(min-width: 1024px)";
