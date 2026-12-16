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

export function createAmbientGradientLayers(
  random: () => number = Math.random,
  isDark = true,
): AmbientGradientLayer[] {
  const randomBetween = (min: number, max: number) =>
    min + random() * (max - min);
  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;
  const regions = [
    { minX: 12, maxX: 34, minY: 14, maxY: 38 },
    { minX: 66, maxX: 90, minY: 12, maxY: 38 },
    { minX: 14, maxX: 40, minY: 62, maxY: 88 },
    { minX: 64, maxX: 92, minY: 60, maxY: 90 },
  ];

  return regions.map((region) => ({
    x: randomBetween(region.minX, region.maxX),
    y: randomBetween(region.minY, region.maxY),
    width: randomBetween(64, 80),
    height: randomBetween(44, 60),
    alpha: isDark ? 0.06 : 0.04,
    stop: randomBetween(62, 65),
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
      const tint = `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)})`;
      return `radial-gradient(ellipse ${width.toFixed(1)}vw ${height.toFixed(1)}vh at ${x.toFixed(1)}% ${y.toFixed(1)}%, ${tint} 0%, ${tint} 34%, transparent ${stop.toFixed(1)}%)`;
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
