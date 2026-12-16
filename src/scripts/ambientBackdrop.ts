export interface SilverSweepMotion {
  angle: number;
  duration: number;
  delay: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

let ambientBackdropInitialized = false;

export function createSilverSweepMotions(
  random: () => number = Math.random,
): SilverSweepMotion[] {
  const between = (min: number, max: number) => min + random() * (max - min);
  const definitions = [
    { duration: [22, 27], angle: [-43, -35] },
    { duration: [34, 41], angle: [-42, -34] },
  ] as const;

  return definitions.map((definition) => {
    const [durationMin, durationMax] = definition.duration;
    const [angleMin, angleMax] = definition.angle;
    const duration = between(durationMin, durationMax);
    return {
      angle: between(angleMin, angleMax),
      duration,
      delay: -between(4, duration - 1),
      startX: -between(58, 82),
      startY: between(46, 68),
      endX: between(58, 82),
      endY: -between(46, 68),
    };
  });
}

function renderAmbientBackdrop(): void {
  const sweeps = document.querySelectorAll<HTMLElement>(".silver-sweep");
  const motions = createSilverSweepMotions();

  sweeps.forEach((sweep, index) => {
    const motion = motions[index];
    if (!motion) return;

    sweep.style.setProperty("--sweep-angle", `${motion.angle.toFixed(2)}deg`);
    sweep.style.setProperty("--sweep-duration", `${motion.duration.toFixed(2)}s`);
    sweep.style.setProperty("--sweep-start-x", `${motion.startX.toFixed(1)}vw`);
    sweep.style.setProperty("--sweep-start-y", `${motion.startY.toFixed(1)}vh`);
    sweep.style.setProperty("--sweep-end-x", `${motion.endX.toFixed(1)}vw`);
    sweep.style.setProperty("--sweep-end-y", `${motion.endY.toFixed(1)}vh`);
    sweep.style.animationDelay = `${motion.delay.toFixed(2)}s`;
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
