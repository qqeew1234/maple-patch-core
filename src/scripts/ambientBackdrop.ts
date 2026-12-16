export interface AmbientForm {
  x: number;
  y: number;
  width: number;
  height: number;
  moveX: number;
  moveY: number;
  duration: number;
  delay: number;
  opacity: number;
  color: readonly [number, number, number];
}

const FORM_COLORS = [
  [115, 120, 146], // slate
  [173, 169, 181], // ash
  [220, 205, 195], // warm ash
  [97, 103, 132], // dusk indigo
] as const;

export function getScrollOffset(scrollY: number): number {
  return Math.max(-180, Math.min(180, scrollY * 0.12));
}

export function createAmbientForms(
  random: () => number = Math.random,
  isDark = true,
): AmbientForm[] {
  const between = (min: number, max: number) => min + random() * (max - min);
  const signed = (min: number, max: number) =>
    (random() < 0.5 ? -1 : 1) * between(min, max);

  return FORM_COLORS.map((color) => ({
    x: between(-48, 12),
    y: between(-18, 108),
    width: between(132, 176),
    height: between(24, 42),
    moveX: signed(28, 58),
    moveY: signed(8, 24),
    duration: between(42, 86),
    delay: -between(0, 86),
    opacity: isDark ? between(0.15, 0.24) : between(0.1, 0.18),
    color,
  }));
}

function renderAmbientBackdrop(): void {
  const backdrop = document.getElementById("ambient-backdrop");
  if (!backdrop) return;

  const isDark = document.documentElement.classList.contains("dark");
  const forms = createAmbientForms(undefined, isDark);

  backdrop.querySelectorAll<HTMLElement>(".ash-form").forEach((element, index) => {
    const form = forms[index];
    if (!form) return;

    const [red, green, blue] = form.color;
    element.style.left = `${form.x.toFixed(1)}%`;
    element.style.top = `${form.y.toFixed(1)}%`;
    element.style.width = `${form.width.toFixed(1)}vw`;
    element.style.height = `${form.height.toFixed(1)}vh`;
    element.style.setProperty("--form-x", `${form.moveX.toFixed(1)}vw`);
    element.style.setProperty("--form-y", `${form.moveY.toFixed(1)}vh`);
    element.style.setProperty("--form-duration", `${form.duration.toFixed(1)}s`);
    element.style.setProperty("--form-opacity", form.opacity.toFixed(3));
    element.style.setProperty(
      "--form-color",
      `rgba(${red}, ${green}, ${blue}, 0.82)`,
    );
    element.style.animationDelay = `${form.delay.toFixed(2)}s`;
  });
}

export function initAmbientBackdrop(): void {
  const initialUrl = window.location.href;
  let firstPageLoadHandled = false;
  let scrollFrame = 0;

  const updateScrollOffset = () => {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = 0;
      const backdrop = document.getElementById("ambient-backdrop");
      backdrop?.style.setProperty(
        "--ash-scroll-y",
        `${getScrollOffset(window.scrollY).toFixed(1)}px`,
      );
    });
  };

  window.addEventListener("scroll", updateScrollOffset, { passive: true });
  document.addEventListener("astro:page-load", () => {
    const isInitialPageLoad = window.location.href === initialUrl;
    if (!firstPageLoadHandled) {
      firstPageLoadHandled = true;
      if (isInitialPageLoad) return;
    }
    renderAmbientBackdrop();
  });

  renderAmbientBackdrop();
  updateScrollOffset();
}
