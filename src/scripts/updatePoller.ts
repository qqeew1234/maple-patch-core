import { BEFORE_UPDATE_RELOAD_EVENT } from "@/lib/viewStateRestore";
import { showToast } from "./toast";

export const CACHE_BUST_PARAM = "_v";
const RELOADED_BUILD_KEY = "maple_patch_reloaded_build_id";
const UPDATED_TOAST_KEY = "maple_patch_updated_toast";
const CACHE_CLEAR_TIMEOUT_MS = 150;

export function buildCacheBustUrl(currentHref: string, buildId: string): string {
  const url = new URL(currentHref);
  url.searchParams.set(CACHE_BUST_PARAM, buildId);
  return url.toString();
}

export function stripCacheBustParam(currentHref: string): string | null {
  const url = new URL(currentHref);
  if (!url.searchParams.has(CACHE_BUST_PARAM)) return null;
  url.searchParams.delete(CACHE_BUST_PARAM);
  return url.pathname + url.search + url.hash;
}

async function clearBrowserCachesBounded(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const clearPromise = window.caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
      .then(() => undefined);
    const timeoutPromise = new Promise<void>((resolve) => {
      window.setTimeout(resolve, CACHE_CLEAR_TIMEOUT_MS);
    });
    await Promise.race([clearPromise, timeoutPromise]);
  } catch {
    // Cache Storage unavailable — proceed with cache-busting navigation.
  }
}

export function initUpdatePoller(): void {
  const currentBuildId = document.documentElement.dataset.buildId ?? "";
  if (!currentBuildId) return;

  // 리로드 직후 임시 캐시 무효화 파라미터(_v)를 주소창에서 즉시 제거
  try {
    const cleaned = stripCacheBustParam(window.location.href);
    if (cleaned !== null) {
      window.history.replaceState(window.history.state, "", cleaned);
    }
  } catch {
    // history.replaceState 실패 무시
  }

  // 강제 새로고침으로 최신 빌드가 로드된 경우 안내 토스트 표시
  try {
    const pendingToastBuild = window.sessionStorage.getItem(UPDATED_TOAST_KEY);
    if (pendingToastBuild) {
      window.sessionStorage.removeItem(UPDATED_TOAST_KEY);
      if (pendingToastBuild === currentBuildId) {
        window.setTimeout(function () {
          showToast("최신 패치 내용으로 업데이트되었습니다", 3600);
        }, 150);
      }
    }
    if (window.sessionStorage.getItem(RELOADED_BUILD_KEY) === currentBuildId) {
      window.sessionStorage.removeItem(RELOADED_BUILD_KEY);
    }
  } catch {
    // sessionStorage 불가 환경 무시
  }

  // 사이트 업데이트 감지 (탭 복귀 및 5분 주기)
  let lastCheck = 0;
  let updateFound = false;

  function checkUpdate(): void {
    if (updateFound || document.visibilityState !== "visible") return;
    const now = Date.now();
    if (now - lastCheck < 60000) return;
    lastCheck = now;
    void (async function () {
      try {
        const res = await fetch("/version.json?t=" + now, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        if (!data.buildId || data.buildId === currentBuildId) return;

        // 동일 buildId로 이미 리로드를 시도한 경우 무한 루프 방지
        try {
          if (window.sessionStorage.getItem(RELOADED_BUILD_KEY) === data.buildId) {
            updateFound = true;
            return;
          }
          window.sessionStorage.setItem(RELOADED_BUILD_KEY, data.buildId);
          window.sessionStorage.setItem(UPDATED_TOAST_KEY, data.buildId);
        } catch {
          // sessionStorage 불가 시에도 1회 강제 갱신 진행
        }

        updateFound = true;
        window.dispatchEvent(new CustomEvent(BEFORE_UPDATE_RELOAD_EVENT));
        await clearBrowserCachesBounded();
        window.location.replace(
          buildCacheBustUrl(window.location.href, data.buildId),
        );
      } catch {
        // 폴링 실패는 조용히 무시합니다.
      }
    })();
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") checkUpdate();
  });
  window.setInterval(checkUpdate, 300000);
}
