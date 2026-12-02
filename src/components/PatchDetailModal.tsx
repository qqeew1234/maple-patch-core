import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  PERSONA_GROUP_LABEL,
  formatKrw,
} from "@/lib/labels";
import type { RankedPatchItem } from "@/lib/ranking";

interface PatchDetailModalProps {
  item: RankedPatchItem | null;
  sourceUrl: string;
  onClose: () => void;
}

export function PatchDetailModal({
  item,
  sourceUrl,
  onClose,
}: PatchDetailModalProps) {
  const [scrollRatio, setScrollRatio] = useState(0);

  useEffect(() => {
    setScrollRatio(0);
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) {
      setScrollRatio(0);
      return;
    }
    const ratio = max - el.scrollTop <= 2 ? 1 : Math.min(1, Math.max(0, el.scrollTop / max));
    setScrollRatio(ratio);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-patch-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#13284a]/30 dark:bg-[#050a18]/70 backdrop-blur-sm p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-perimeter-ring w-full max-w-3xl"
        style={{ ["--scroll-ratio" as string]: scrollRatio >= 1 ? 1.005 : scrollRatio }}
      >
        <div
          onScroll={handleScroll}
          className="modal-shell modal-scroll-hidden w-full max-h-[85vh] overflow-y-auto"
        >
          {/* Sticky Dock Header matching main page */}
          <div className="ui-dock-top sticky top-0 z-10 px-6 sm:px-8 py-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  {CATEGORY_LABEL[item.category]}
                </span>
                {item.diff_from_prev && (
                  <span className="text-[11px] ui-ink-muted">· 수정 반영</span>
                )}
              </div>
              <h2
                id="modal-patch-title"
                className="text-lg sm:text-xl font-bold tracking-tight ui-ink leading-snug"
              >
                {item.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 ui-ink-muted hover:ui-ink transition-colors cursor-pointer shrink-0"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

        {/* Body */}
        <div className="px-6 sm:px-8 py-6 space-y-6">
          <p className="text-sm sm:text-base leading-relaxed ui-ink-sub">
            {item.summary}
          </p>

          {/* Original Full Text Excerpt */}
          <section className="border-t ui-divider pt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                공식 공지 원본 전문
              </h3>
              {sourceUrl && (
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-ghost-btn text-xs font-medium"
                >
                  공식 공지 전체 보기 ↗
                </a>
              )}
            </div>
            <div className="border-l-2 border-[var(--accent)] pl-4 text-sm leading-relaxed ui-ink whitespace-pre-line">
              {item.original_text ||
                item.details.map((d) => `• ${d}`).join("\n")}
            </div>
          </section>

          {/* Structured Details */}
          {item.details.length > 0 && (
            <section className="border-t ui-divider pt-5 space-y-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider ui-ink-muted">
                핵심 수치 정리
              </h3>
              <ul className="space-y-1.5 pl-4 list-disc marker:text-[var(--ink-muted)] text-sm ui-ink-sub leading-relaxed">
                {item.details.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Balance Analysis */}
          {item.balance_analysis && (
            <section className="border-t ui-divider pt-5 space-y-2 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider ui-ink-muted">
                  수치 비교 · {item.balance_analysis.job} ({item.balance_analysis.skill})
                </h3>
                {item.balance_analysis.theoretical_damage_delta_pct !== null && (
                  <span className="font-mono text-xs font-semibold ui-ink">
                    이론 총딜{" "}
                    {item.balance_analysis.theoretical_damage_delta_pct > 0
                      ? "+"
                      : ""}
                    {item.balance_analysis.theoretical_damage_delta_pct}%
                  </span>
                )}
              </div>
              <p className="text-xs ui-ink-muted">
                {item.balance_analysis.structural_tags.join(" · ")}
              </p>
              <p className="text-sm ui-ink-sub leading-relaxed">
                {item.balance_analysis.verdict}
              </p>
            </section>
          )}

          {/* BM Breakdown */}
          {item.bm_cost_breakdown && (
            <section className="border-t ui-divider pt-5 space-y-1.5 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider ui-ink-muted">
                  비용 계산 · {item.bm_cost_breakdown.item_name}
                </h3>
                <span className="font-mono text-base font-bold ui-ink">
                  {formatKrw(item.bm_cost_breakdown.max_milestone_total)}
                </span>
              </div>
              <p className="text-xs ui-ink-muted">
                {formatKrw(item.bm_cost_breakdown.unit_price)} ×{" "}
                {item.bm_cost_breakdown.max_milestone_count}회 ·{" "}
                {item.bm_cost_breakdown.maple_point_allowed
                  ? "메포 가능"
                  : "메포 불가"}{" "}
                · {item.bm_cost_breakdown.tradable ? "거래 가능" : "교환 불가"}
              </p>
              {item.bm_cost_breakdown.auction_note && (
                <p className="text-sm ui-ink-sub leading-relaxed">
                  {item.bm_cost_breakdown.auction_note}
                </p>
              )}
            </section>
          )}

          {/* Persona Impacts & Warnings */}
          {(item.persona_impacts.length > 0 || item.warnings.length > 0) && (
            <section className="border-t ui-divider pt-5 space-y-3 text-xs">
              {item.persona_impacts.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider ui-ink-muted">
                    대상별 영향
                  </h3>
                  <div className="space-y-1">
                    {item.persona_impacts.map((pi, idx) => {
                      const imp = IMPACT_LABEL[pi.impact];
                      const who =
                        pi.group === "job_specific" && pi.job
                          ? pi.job
                          : PERSONA_GROUP_LABEL[pi.group];
                      return (
                        <div
                          key={idx}
                          className="flex items-start gap-2 ui-ink-sub leading-relaxed"
                        >
                          <span className={`shrink-0 font-semibold ${imp.toneClass}`}>
                            [{imp.label}]
                          </span>
                          <span>
                            <strong className="font-semibold ui-ink">{who}</strong>{" "}
                            — {pi.reason}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {item.warnings.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 ui-ink-muted">
                  <strong className="font-semibold ui-ink">주의 조건:</strong>
                  <span>{item.warnings.join(" · ")}</span>
                </div>
              )}
            </section>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
