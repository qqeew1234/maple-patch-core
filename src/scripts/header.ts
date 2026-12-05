import { initAppSwitcherPatch } from "./appSwitcherPatch";
import { initHeaderMenus } from "./headerMenus";
import { initScrollProgress } from "./scrollProgress";
import { initTheme } from "./theme";
import { initCopyEmailButtons } from "./toast";
import { initUpdatePoller } from "./updatePoller";

export function initHeader(): void {
  initTheme();
  initHeaderMenus();
  initCopyEmailButtons();
  initUpdatePoller();
  initScrollProgress();
  initAppSwitcherPatch();
}
