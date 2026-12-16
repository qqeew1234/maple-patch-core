let toastTimer: number | null = null;

export function showToast(msg: string, durationMs = 2200): void {
  const el = document.getElementById("toast");
  const txt = document.getElementById("toast-message");
  if (!el || !txt) return;
  txt.textContent = msg;
  el.classList.remove("opacity-0", "translate-y-2");
  el.classList.add("opacity-100", "translate-y-0");
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(function () {
    toastTimer = null;
    el.classList.add("opacity-0", "translate-y-2");
    el.classList.remove("opacity-100", "translate-y-0");
  }, durationMs);
}

export function copyEmail(email: string): void {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(email)
      .then(function () {
        showToast(email + " 주소를 복사했습니다");
      })
      .catch(function () {
        showToast(email);
      });
  } else {
    showToast(email);
  }
}

export function initCopyEmailButtons(): void {
  document
    .querySelectorAll<HTMLButtonElement>("[data-copy-email]")
    .forEach(function (btn) {
      btn.addEventListener("click", function () {
        const email = btn.dataset.copyEmail;
        if (email) copyEmail(email);
      });
    });
}
