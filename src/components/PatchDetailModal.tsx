import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  formatKrw,
  personaWhoLabel,
} from "@/lib/labels";
import type { PatchItem } from "@/lib/schema";
import type { ModalSlideData } from "./ModalDialogShell";

export function buildPatchDetailSlide(
  item: PatchItem,
  sourceUrl: string,
): ModalSlideData {
  const header = (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[var(--pill-bg)] text-xs sm:text-[13px] font-bold tracking-tight text-[var(--accent)]">
          {CATEGORY_LABEL[item.category]}
        </span>
        {item.diff_from_prev && (
          <span className="text-xs ui-ink-muted">· 수정 반영</span>
        )}
      </div>
      <h2
        id={`modal-patch-title-${item.id}`}
        className="text-xl sm:text-2xl font-bold tracking-tight ui-ink leading-snug"
      >
        {item.title}
      </h2>
      {item.subtitle && (
        <p className="text-sm sm:text-base font-semibold text-[var(--accent)] leading-snug">
          {item.subtitle}
        </p>
      )}
    </div>
  );

  const hasOriginalText = Boolean(item.original_text?.trim());

  const body = (
    <div className="px-5 sm:px-8 py-5 sm:py-6 space-y-6">
          <p className="text-sm sm:text-base leading-relaxed ui-ink-sub">
            {item.summary}
          </p>

          {/* Original Full Text Excerpt (only when original_text is provided) */}
          {hasOriginalText && (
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
                {item.original_text}
              </div>
            </section>
          )}

          {/* Structured Details */}
          {item.details.length > 0 ? (
            <section className="border-t ui-divider pt-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3
                  className={`font-mono text-xs font-semibold uppercase tracking-wider ${
                    hasOriginalText ? "ui-ink-muted" : "text-[var(--accent)]"
                  }`}
                >
                  핵심 수치 정리
                </h3>
                {!hasOriginalText && sourceUrl && (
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
              <ul className="space-y-1.5 pl-4 list-disc marker:text-[var(--ink-muted)] text-sm ui-ink-sub leading-relaxed">
                {item.details.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </section>
          ) : (
            !hasOriginalText &&
            sourceUrl && (
              <div className="border-t ui-divider pt-4 flex justify-end">
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-ghost-btn text-xs font-medium"
                >
                  공식 공지 전체 보기 ↗
                </a>
              </div>
            )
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
              <p className="text-xs ui-ink-muted ko-wrap leading-relaxed">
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
              <p className="text-xs ui-ink-muted ko-wrap leading-relaxed">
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

          {/* Cosmetic Meta */}
          {item.cosmetic_meta && (
            <section className="border-t ui-divider pt-5 space-y-1.5 text-sm">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider ui-ink-muted">
                코디 정보
              </h3>
              <p className="text-xs ui-ink-muted ko-wrap leading-relaxed">
                {item.cosmetic_meta.dyeable ? "염색 가능" : "염색 불가"} ·{" "}
                {item.cosmetic_meta.tradable ? "거래 가능" : "교환 불가"}
                {item.cosmetic_meta.shared_scope
                  ? ` · ${item.cosmetic_meta.shared_scope}`
                  : ""}
              </p>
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
                      const who = personaWhoLabel(pi);
                      return (
                        <div
                          key={idx}
                          className="grid grid-cols-[5rem_1fr] items-baseline gap-x-2 ui-ink-sub leading-relaxed"
                        >
                          <span
                            className={`shrink-0 whitespace-nowrap font-semibold ${imp.toneClass}`}
                          >
                            [{imp.label}]
                          </span>
                          <span className="min-w-0 ko-wrap">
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
                <div className="grid grid-cols-[4.5rem_1fr] items-baseline gap-x-2 pt-1 ui-ink-muted">
                  <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                    주의 조건:
                  </strong>
                  <span className="min-w-0 ko-wrap leading-relaxed">
                    {item.warnings.join(" · ")}
                  </span>
                </div>
              )}
            </section>
          )}
    </div>
  );

  return {
    key: item.id,
    labelledBy: `modal-patch-title-${item.id}`,
    header,
    body,
  };
}
