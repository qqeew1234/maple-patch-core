export interface AmbientGradientLayer {
  x: number;
  y: number;
  width: number;
  height: number;
  alpha: number;
  stop: number;
  color: readonly [number, number, number];
}

const DARK_COLORS = [
  [74, 96, 120], // slate blue
  [36, 82, 79], // deep teal
  [74, 75, 120], // muted indigo
  [83, 75, 101], // desaturated plum
] as const;

const LIGHT_COLORS = [
  [94, 117, 142],
  [101, 125, 139],
  [103, 105, 139],
  [91, 123, 120],
] as const;

export function createAmbientGradientLayers(
  random: () => number = Math.random,
  isDark = true,
): AmbientGradientLayer[] {
  const randomBetween = (min: number, max: number) =>
    min + random() * (max - min);
  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;
  const count = 3 + Math.floor(random() * 2);

  return Array.from({ length: count }, () => ({
    x: randomBetween(-15, 115),
    y: randomBetween(-15, 115),
    width: randomBetween(28, 72),
    height: randomBetween(22, 56),
    alpha: randomBetween(0.03, isDark ? 0.06 : 0.045),
    stop: randomBetween(55, 65),
    color: colors[Math.floor(random() * colors.length)],
  }));
}

function renderAmbientBackdrop(): void {
  const backdrop = document.getElementById("ambient-backdrop");
  if (!backdrop) return;

  const isDark = document.documentElement.classList.contains("dark");
  const layers = createAmbientGradientLayers(undefined, isDark);
  backdrop.style.backgroundImage = layers
    .map(({ x, y, width, height, alpha, stop, color }) => {
      const [red, green, blue] = color;
      return `radial-gradient(ellipse ${width.toFixed(1)}vw ${height.toFixed(1)}vh at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)}) 0%, transparent ${stop.toFixed(1)}%)`;
    })
    .join(", ");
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
