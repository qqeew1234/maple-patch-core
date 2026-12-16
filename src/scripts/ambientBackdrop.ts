export const AMBIENT_CANVAS_SIZE = {
  width: 128,
  height: 72,
} as const;

const AMBIENT_COLORS = [
  [70, 91, 116], // slate blue
  [35, 78, 76], // deep teal
  [69, 69, 112], // muted indigo
  [82, 72, 101], // desaturated plum
  [56, 76, 96], // blue slate
] as const;

export interface AmbientBlob {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: (typeof AMBIENT_COLORS)[number];
}

export function createAmbientBlobDistribution(
  random: () => number = Math.random,
): AmbientBlob[] {
  const randomBetween = (min: number, max: number) =>
    min + random() * (max - min);
  const count = 7 + Math.floor(random() * 4);

  return Array.from({ length: count }, () => ({
    x: randomBetween(
      -AMBIENT_CANVAS_SIZE.width * 0.25,
      AMBIENT_CANVAS_SIZE.width * 1.25,
    ),
    y: randomBetween(
      -AMBIENT_CANVAS_SIZE.height * 0.25,
      AMBIENT_CANVAS_SIZE.height * 1.25,
    ),
    radius: randomBetween(16, 48),
    alpha: randomBetween(0.06, 0.15),
    color: AMBIENT_COLORS[
      Math.floor(random() * AMBIENT_COLORS.length)
    ],
  }));
}

function renderAmbientBackdrop(): void {
  const backdrop = document.getElementById("ambient-backdrop");
  const canvas = backdrop?.querySelector("canvas");
  const context = canvas?.getContext("2d");
  if (!backdrop || !canvas || !context) return;

  canvas.width = AMBIENT_CANVAS_SIZE.width;
  canvas.height = AMBIENT_CANVAS_SIZE.height;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "source-over";

  for (const blob of createAmbientBlobDistribution()) {
    const [red, green, blue] = blob.color;
    const gradient = context.createRadialGradient(
      blob.x,
      blob.y,
      0,
      blob.x,
      blob.y,
      blob.radius,
    );
    gradient.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${blob.alpha})`);
    gradient.addColorStop(
      0.55,
      `rgba(${red}, ${green}, ${blue}, ${blob.alpha * 0.55})`,
    );
    gradient.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  const turbulence = backdrop.querySelector("feTurbulence");
  turbulence?.setAttribute("seed", String(Math.floor(Math.random() * 1_000_000)));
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
