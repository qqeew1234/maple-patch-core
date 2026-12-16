export interface AmbientGradientLayer {
  x: number;
  y: number;
  width: number;
  height: number;
  alpha: number;
  stop: number;
  color: readonly [number, number, number];
  driftX: number;
  driftY: number;
  duration: number;
  delay: number;
}

const DARK_COLORS = [
  [180, 205, 225], // slate blue
  [110, 175, 168], // deep teal
  [180, 182, 220], // muted indigo
  [205, 170, 205], // desaturated plum
] as const;

const LIGHT_COLORS = [
  [94, 117, 142],
  [101, 125, 139],
  [103, 105, 139],
  [91, 123, 120],
] as const;

const randomBetween = (random: () => number, min: number, max: number) =>
  min + random() * (max - min);

function randomSigned(random: () => number, min: number, max: number): number {
  return (random() < 0.5 ? -1 : 1) * randomBetween(random, min, max);
}

export function createAmbientGradientLayers(
  random: () => number = Math.random,
  isDark = true,
): AmbientGradientLayer[] {
  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;

  return Array.from({ length: 4 }, () => ({
    x: randomBetween(random, -10, 110),
    y: randomBetween(random, -10, 110),
    width: randomBetween(random, 64, 82),
    height: randomBetween(random, 44, 62),
    alpha: isDark ? 0.06 : 0.04,
    stop: randomBetween(random, 60, 65),
    color: colors[Math.floor(random() * colors.length)],
    driftX: randomSigned(random, 100, 160),
    driftY: randomSigned(random, 70, 130),
    duration: randomBetween(random, 24, 44),
    delay: -randomBetween(random, 0, 44),
  }));
}

function setRandomDrift(element: HTMLElement): void {
  const driftX = randomSigned(Math.random, 100, 160);
  const driftY = randomSigned(Math.random, 70, 130);
  element.style.setProperty("--wander-x", `${driftX.toFixed(1)}px`);
  element.style.setProperty("--wander-y", `${driftY.toFixed(1)}px`);
  element.style.setProperty("--wander-x-neg", `${(-driftX).toFixed(1)}px`);
  element.style.setProperty("--wander-y-neg", `${(-driftY).toFixed(1)}px`);
  element.style.setProperty("--wander-x-half", `${(driftX * 0.55).toFixed(1)}px`);
  element.style.setProperty("--wander-y-half", `${(driftY * 0.55).toFixed(1)}px`);
  element.style.setProperty("--wander-scale-a", randomBetween(Math.random, 0.98, 1.04).toFixed(3));
  element.style.setProperty("--wander-scale-b", randomBetween(Math.random, 0.98, 1.04).toFixed(3));
}

function renderAmbientBackdrop(): void {
  const backdrop = document.getElementById("ambient-backdrop");
  if (!backdrop) return;

  const gradients = backdrop.querySelectorAll<HTMLElement>(".sky-gradient");
  const isDark = document.documentElement.classList.contains("dark");
  const layers = createAmbientGradientLayers(undefined, isDark);

  gradients.forEach((element, index) => {
    const layer = layers[index];
    if (!layer) return;

    const [red, green, blue] = layer.color;
    const tint = `rgba(${red}, ${green}, ${blue}, ${layer.alpha.toFixed(3)})`;
    element.style.left = `${layer.x.toFixed(1)}%`;
    element.style.top = `${layer.y.toFixed(1)}%`;
    element.style.width = `${layer.width.toFixed(1)}vw`;
    element.style.height = `${layer.height.toFixed(1)}vh`;
    element.style.backgroundImage = `radial-gradient(ellipse at center, ${tint} 0%, ${tint} 34%, transparent ${layer.stop.toFixed(1)}%)`;
    element.style.setProperty("--wander-duration", `${layer.duration.toFixed(1)}s`);
    element.style.animationDelay = `${layer.delay.toFixed(2)}s`;

    const driftX = layer.driftX;
    const driftY = layer.driftY;
    element.style.setProperty("--wander-x", `${driftX.toFixed(1)}px`);
    element.style.setProperty("--wander-y", `${driftY.toFixed(1)}px`);
    element.style.setProperty("--wander-x-neg", `${(-driftX).toFixed(1)}px`);
    element.style.setProperty("--wander-y-neg", `${(-driftY).toFixed(1)}px`);
    element.style.setProperty("--wander-x-half", `${(driftX * 0.55).toFixed(1)}px`);
    element.style.setProperty("--wander-y-half", `${(driftY * 0.55).toFixed(1)}px`);
    element.style.setProperty("--wander-scale-a", randomBetween(Math.random, 0.98, 1.04).toFixed(3));
    element.style.setProperty("--wander-scale-b", randomBetween(Math.random, 0.98, 1.04).toFixed(3));
    element.addEventListener("animationiteration", () => setRandomDrift(element));
  });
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
