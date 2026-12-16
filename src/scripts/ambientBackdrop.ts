export interface AmbientRibbonMotion {
  left: number;
  top: number;
  angle: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  duration: number;
  delay: number;
}

let ambientBackdropInitialized = false;

export function createAmbientRibbonMotions(
  random: () => number = Math.random,
): AmbientRibbonMotion[] {
  const between = (min: number, max: number) => min + random() * (max - min);

  return Array.from({ length: 4 }, () => {
    const duration = between(26, 50);
    return {
      left: between(-36, -18),
      top: between(-8, 24),
      angle: between(-35, -25),
      startX: -between(52, 82),
      startY: between(48, 78),
      endX: between(52, 82),
      endY: -between(48, 78),
      duration,
      delay: -between(0, duration),
    };
  });
}

function renderAmbientBackdrop(): void {
  const ribbons = document.querySelectorAll<HTMLElement>(".ash-ribbon");
  const motions = createAmbientRibbonMotions();

  ribbons.forEach((ribbon, index) => {
    const motion = motions[index];
    if (!motion) return;

    ribbon.style.left = `${motion.left}vw`;
    ribbon.style.top = `${motion.top}vh`;
    ribbon.style.setProperty("--ribbon-angle", `${motion.angle.toFixed(2)}deg`);
    ribbon.style.setProperty("--ribbon-start-x", `${motion.startX.toFixed(1)}vw`);
    ribbon.style.setProperty("--ribbon-start-y", `${motion.startY.toFixed(1)}vh`);
    ribbon.style.setProperty("--ribbon-end-x", `${motion.endX.toFixed(1)}vw`);
    ribbon.style.setProperty("--ribbon-end-y", `${motion.endY.toFixed(1)}vh`);
    ribbon.style.setProperty("--ribbon-duration", `${motion.duration.toFixed(2)}s`);
    ribbon.style.animationDelay = `${motion.delay.toFixed(2)}s`;
  });
}

export function initAmbientBackdrop(): void {
  let firstPageLoadHandled = false;
  const initialUrl = window.location.href;

  const onPageLoad = () => {
    const isInitialPageLoad = window.location.href === initialUrl;
    if (!firstPageLoadHandled) {
      firstPageLoadHandled = true;
      if (isInitialPageLoad) return;
    }
    renderAmbientBackdrop();
  };

  if (!ambientBackdropInitialized) {
    ambientBackdropInitialized = true;
    document.addEventListener("astro:page-load", onPageLoad);
  }

  renderAmbientBackdrop();
}
