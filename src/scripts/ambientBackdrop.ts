export interface AmbientDrift {
  x: number;
  y: number;
  scale: number;
  duration: number;
  delay: number;
}

export function createAmbientDrift(
  random: () => number = Math.random,
): AmbientDrift {
  const between = (min: number, max: number) => min + random() * (max - min);
  const signed = (min: number, max: number) =>
    (random() < 0.5 ? -1 : 1) * between(min, max);

  return {
    x: signed(60, 110),
    y: signed(45, 95),
    scale: between(1.02, 1.06),
    duration: between(36, 54),
    delay: -between(0, 54),
  };
}

function applyDrift(element: HTMLElement, includeTiming: boolean): void {
  const drift = createAmbientDrift();
  element.style.setProperty("--ash-drift-x", `${drift.x.toFixed(1)}px`);
  element.style.setProperty("--ash-drift-y", `${drift.y.toFixed(1)}px`);
  element.style.setProperty("--ash-scale", drift.scale.toFixed(3));
  if (includeTiming) {
    element.style.setProperty("--ash-duration", `${drift.duration.toFixed(1)}s`);
    element.style.animationDelay = `${drift.delay.toFixed(2)}s`;
  }
}

function renderAmbientBackdrop(): void {
  const backdrop = document.getElementById("ambient-backdrop");
  if (!backdrop) return;

  applyDrift(backdrop, true);
  if (!backdrop.dataset.ashListening) {
    backdrop.dataset.ashListening = "true";
    backdrop.addEventListener("animationiteration", () => {
      applyDrift(backdrop, false);
    });
  }
}

export function initAmbientBackdrop(): void {
  const initialUrl = window.location.href;
  let firstPageLoadHandled = false;

  document.addEventListener("astro:page-load", () => {
    const isInitialPageLoad = window.location.href === initialUrl;
    if (!firstPageLoadHandled) {
      firstPageLoadHandled = true;
      if (isInitialPageLoad) return;
    }
    renderAmbientBackdrop();
  });

  renderAmbientBackdrop();
}
