export function initUpdatePoller(): void {
  const banner = document.getElementById("update-banner");
  if (!banner) return;
  const currentBuildId = banner.dataset.buildId ?? "";

  document
    .getElementById("update-reload-btn")
    ?.addEventListener("click", function () {
      window.location.reload();
    });
  document
    .getElementById("update-banner-close-btn")
    ?.addEventListener("click", function () {
      banner.classList.add("hidden");
    });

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
        if (data.buildId && data.buildId !== currentBuildId) {
          updateFound = true;
          banner?.classList.remove("hidden");
        }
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
