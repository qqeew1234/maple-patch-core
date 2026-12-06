type YunyunSwitcherElement = HTMLElement & {
  __mapleTouchPatched?: boolean;
  _setOpen?: (open: boolean) => void;
};

const YY_TOUCH_FIX_CSS =
  "@media (hover: none), (pointer: coarse) {" +
  "  .yy-trigger:not([aria-expanded='true']):hover {" +
  "    opacity: 0.58;" +
  "    color: var(--yy-trigger-color);" +
  "  }" +
  "  .yy-trigger:not([aria-expanded='true']):hover .yy-trigger-icon {" +
  "    filter: var(--yy-trigger-shadow);" +
  "  }" +
  "  .yy-trigger:not([aria-expanded='true']):hover .yy-trigger-indicator {" +
  "    opacity: 0;" +
  "    transform: scaleX(0.35);" +
  "  }" +
  "  .yy-wrap.yy-dragging .yy-trigger {" +
  "    opacity: 1;" +
  "    color: var(--yy-text);" +
  "  }" +
  "  .yy-wrap.yy-dragging .yy-trigger .yy-trigger-icon {" +
  "    filter: drop-shadow(0 0 10px var(--yy-accent-glow));" +
  "  }" +
  "  .yy-wrap.yy-dragging .yy-trigger .yy-trigger-indicator {" +
  "    opacity: 1;" +
  "    transform: scaleX(1);" +
  "  }" +
  "}";

// 모바일 터치 환경에서 플로팅 앱 스위처 닫힘 후 잔여 hover/focus 발광 방지
function attachYunyunTouchFix(el: YunyunSwitcherElement): void {
  if (el.__mapleTouchPatched) return;
  const root = el.shadowRoot;
  if (!root) return;

  function applyToShadow(): boolean {
    const btn = root?.querySelector<HTMLElement>(".yy-trigger");
    if (!btn || !root) return false;
    el.__mapleTouchPatched = true;

    if (!root.getElementById("maple-yy-touch-fix")) {
      const style = document.createElement("style");
      style.id = "maple-yy-touch-fix";
      style.textContent = YY_TOUCH_FIX_CSS;
      root.appendChild(style);
    }

    const attrObserver = new MutationObserver(function () {
      if (btn.getAttribute("aria-expanded") !== "true") {
        btn.blur();
      }
    });
    attrObserver.observe(btn, {
      attributes: true,
      attributeFilter: ["aria-expanded"],
    });

    btn.addEventListener(
      "pointerup",
      function () {
        window.requestAnimationFrame(function () {
          if (btn.getAttribute("aria-expanded") !== "true") {
            btn.blur();
          }
        });
      },
      { passive: true },
    );

    // 모바일 빈 공간 터치 포함 외부 클릭 시 플로팅 스위처 닫기
    document.addEventListener(
      "pointerdown",
      function (e) {
        if (btn.getAttribute("aria-expanded") !== "true") return;
        const path = e.composedPath ? e.composedPath() : [];
        if (
          path.indexOf(el) !== -1 ||
          (e.target instanceof Node && el.contains(e.target))
        ) {
          return;
        }
        if (typeof el._setOpen === "function") {
          el._setOpen(false);
        } else {
          btn.click();
        }
        btn.blur();
      },
      { capture: true, passive: true },
    );

    return true;
  }

  if (!applyToShadow()) {
    const shadowObs = new MutationObserver(function () {
      if (applyToShadow()) shadowObs.disconnect();
    });
    shadowObs.observe(root, { childList: true, subtree: true });
  }
}

export function initAppSwitcherPatch(): void {
  function tryPatchYunyunSwitcher(): boolean {
    const switcher = document.querySelector<YunyunSwitcherElement>(
      "yunyun-app-switcher",
    );
    if (switcher) {
      attachYunyunTouchFix(switcher);
      return Boolean(switcher.__mapleTouchPatched);
    }
    return false;
  }

  if (!tryPatchYunyunSwitcher()) {
    if (window.customElements && window.customElements.whenDefined) {
      window.customElements
        .whenDefined("yunyun-app-switcher")
        .then(function () {
          window.requestAnimationFrame(tryPatchYunyunSwitcher);
        })
        .catch(function () {
          // 위젯 정의 실패는 무시합니다.
        });
    }
    let domObsTimeout: number | null = null;
    const domObs = new MutationObserver(function () {
      if (tryPatchYunyunSwitcher()) {
        if (domObsTimeout !== null) {
          window.clearTimeout(domObsTimeout);
          domObsTimeout = null;
        }
        domObs.disconnect();
      }
    });
    domObs.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    });
    domObsTimeout = window.setTimeout(function () {
      domObsTimeout = null;
      domObs.disconnect();
    }, 10_000);
  }
}
