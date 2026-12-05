export function initScrollProgress(): void {
  const bar = document.getElementById("scroll-progress-bar");
  if (!bar) return;
  let scrollRaf = 0;

  function updateScrollGauge(): void {
    if (!bar) return;
    scrollRaf = 0;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const ratio =
      max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.transform = "scaleX(" + ratio + ")";
  }
  function scheduleScrollGauge(): void {
    if (!scrollRaf)
      scrollRaf = window.requestAnimationFrame(updateScrollGauge);
  }
  window.addEventListener("scroll", scheduleScrollGauge, { passive: true });
  window.addEventListener("resize", scheduleScrollGauge, { passive: true });
  updateScrollGauge();
}
