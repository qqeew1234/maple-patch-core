import { useEffect } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { PERSONA_FILTERS } from "@/lib/labels";
import type { RankedPatchItem } from "@/lib/ranking";
import type { DiffEntry, PersonaGroup } from "@/lib/schema";

interface FloatingRailProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  tldr: [string, string, string];
  diffs: DiffEntry[];
  activePersona: PersonaGroup;
  activeJob: string | null;
  jobsInPatch: string[];
  lowExposureItems: RankedPatchItem[];
  onSelectPersona: (persona: PersonaGroup) => void;
  onSelectJob: (job: string | null) => void;
  onResetFilters: () => void;
}

export function FloatingRail({
  open,
  onToggle,
  onClose,
  tldr,
  diffs,
  activePersona,
  activeJob,
  jobsInPatch,
  lowExposureItems,
  onSelectPersona,
  onSelectJob,
  onResetFilters,
}: FloatingRailProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    const onCustomToggle = () => onToggle();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("toggle-floating-rail", onCustomToggle);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("toggle-floating-rail", onCustomToggle);
    };
  }, [open, onClose, onToggle]);

  const hasActiveFilter = activePersona !== "all" || activeJob !== null;

  return (
    <>
      {/* Floating Drawer Panel */}
      {open && (
        <aside
          aria-label="보조 레일"
          className="ui-surface-strong fixed right-4 bottom-20 sm:right-6 z-40 w-[calc(100vw-2rem)] max-w-sm max-h-[72vh] overflow-y-auto rounded-2xl p-5 shadow-2xl space-y-5"
        >
          <div className="flex items-center justify-between gap-2 border-b ui-divider pb-3">
            <span className="text-sm font-bold ui-ink">요약 · 필터</span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 ui-ink-muted hover:ui-ink transition-colors cursor-pointer"
              aria-label="보조 레일 닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3줄 요약 */}
          <section className="space-y-2">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider ui-ink-muted">
              3줄 요약
            </h3>
            <ol className="space-y-2 text-xs leading-relaxed ui-ink-sub">
              {tldr.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono font-bold text-[var(--accent)]">
                    {idx + 1}.
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* 사후 수정 Diff */}
          {diffs.length > 0 && (
            <section className="space-y-2 border-t ui-divider pt-4">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider ui-ink-muted">
                수정 공지 변경점
              </h3>
              <div className="space-y-2">
                {diffs.map((d, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--line)] bg-[var(--pill-bg)] p-2.5 text-xs"
                  >
                    <div className="font-mono text-[10px] text-[var(--accent)]">
                      {d.category}
                    </div>
                    <p className="mt-0.5 font-semibold ui-ink">{d.summary}</p>
                    <p className="mt-1 ui-ink-sub leading-relaxed">{d.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 유형·직업 필터 */}
          <section className="space-y-2.5 border-t ui-divider pt-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider ui-ink-muted">
                유형 · 직업 필터
              </h3>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                >
                  초기화
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PERSONA_FILTERS.map((f) => {
                const active = activeJob === null && activePersona === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onSelectJob(null);
                      onSelectPersona(f.id);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-transparent bg-[var(--pill-active-bg)] text-[var(--pill-active-ink)]"
                        : "border-[var(--line)] bg-[var(--pill-bg)] ui-ink-sub hover:ui-ink"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}

              {jobsInPatch.map((job) => {
                const active = activeJob === job;
                return (
                  <button
                    key={job}
                    type="button"
                    onClick={() => {
                      onSelectPersona("all");
                      onSelectJob(active ? null : job);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-transparent bg-[var(--pill-active-bg)] text-[var(--pill-active-ink)]"
                        : "border-[var(--line)] bg-[var(--pill-bg)] ui-ink-sub hover:ui-ink"
                    }`}
                  >
                    {job}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 하위 노출 항목 */}
          {lowExposureItems.length > 0 && (
            <section className="space-y-2 border-t ui-divider pt-4">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider ui-ink-muted">
                기타 · 하위 노출 ({lowExposureItems.length})
              </h3>
              <ul className="space-y-1.5 text-xs">
                {lowExposureItems.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-[var(--line)] bg-[var(--pill-bg)] px-2.5 py-2"
                  >
                    <p className="font-medium ui-ink">{item.title}</p>
                    <p className="mt-0.5 text-[11px] ui-ink-muted">
                      {item.summary}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      )}

      {/* Floating Toggle Pill */}
      <button
        type="button"
        onClick={onToggle}
        className="ui-surface-strong fixed right-4 bottom-5 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold ui-ink shadow-xl hover:border-[var(--accent)] transition-colors cursor-pointer"
        aria-expanded={open}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
        <span>{open ? "닫기" : "요약 · 필터"}</span>
        {hasActiveFilter && !open && (
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
        )}
      </button>
    </>
  );
}
