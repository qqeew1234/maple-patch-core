import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  PERSONA_GROUP_LABEL,
  formatKrw,
} from "@/lib/labels";
import type { RankedPatchItem } from "@/lib/ranking";

interface AxiosStoryItemProps {
  item: RankedPatchItem;
  isLead?: boolean;
  isFocused: boolean;
  registerRef: (id: string, el: HTMLElement | null) => void;
  onHoverChange: (hovered: boolean) => void;
  onOpenDetail: () => void;
}

export function AxiosStoryItem({
  item,
  isLead = false,
  isFocused,
  registerRef,
  onHoverChange,
  onOpenDetail,
}: AxiosStoryItemProps) {
  return (
    <article
      id={`item-${item.id}`}
      ref={(el) => registerRef(item.id, el)}
      data-focused={isFocused ? "true" : "false"}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onClick={onOpenDetail}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${item.title} 원본 전문 보기`}
      className={`axios-article group flex flex-col justify-between rounded-2xl p-5 sm:p-6 cursor-pointer text-left ${
        isLead ? "lg:col-span-2" : ""
      }`}
    >
      <div className="space-y-3.5">
        {/* Axios Eyebrow */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              {CATEGORY_LABEL[item.category]}
            </span>
            {item.diff_from_prev && (
              <span className="text-[11px] font-medium ui-ink-muted">
                · 수정 반영
              </span>
            )}
          </div>
          <span className="text-[11px] ui-ink-muted opacity-70 group-hover:opacity-100 group-hover:text-[var(--accent)] transition-opacity">
            원본 전문 보기 →
          </span>
        </div>

        {/* Headline & 1-line lead */}
        <div>
          <h2
            className={`font-bold tracking-tight ui-ink leading-snug ${
              isLead ? "text-xl sm:text-2xl" : "text-lg"
            }`}
          >
            {item.title}
          </h2>
          <p className="mt-2 text-sm sm:text-[15px] leading-relaxed ui-ink-sub">
            {item.summary}
          </p>
        </div>

        {/* Axios Smart Brevity Bold Lead-in Bullets */}
        <div className="space-y-2.5 pt-1 text-sm leading-relaxed ui-ink-sub">
          {item.diff_from_prev && (
            <p className="rounded-lg border border-[var(--line)] bg-[var(--pill-bg)] px-3 py-2 text-xs ui-ink">
              <strong className="font-semibold text-[var(--accent)]">
                변경 내역:{" "}
              </strong>
              {item.diff_from_prev}
            </p>
          )}

          {item.details.length > 0 && (
            <div>
              <span className="font-semibold ui-ink">핵심 변경:</span>
              <ul className="mt-1 space-y-1 pl-4 list-disc marker:text-[var(--ink-muted)] text-[13px]">
                {item.details.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Balance comparison inline block */}
          {item.balance_analysis && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--pill-bg)] p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-semibold ui-ink">
                  수치 비교 ({item.balance_analysis.job} · {item.balance_analysis.skill})
                </strong>
                {item.balance_analysis.theoretical_damage_delta_pct !== null && (
                  <span className="font-mono font-semibold ui-ink">
                    이론 총딜{" "}
                    {item.balance_analysis.theoretical_damage_delta_pct > 0 ? "+" : ""}
                    {item.balance_analysis.theoretical_damage_delta_pct}%
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] ui-ink-sub">
                {item.balance_analysis.structural_tags.map((tag, i) => (
                  <span key={i}>
                    {i > 0 && <span className="mr-2 ui-ink-muted">·</span>}
                    {tag}
                  </span>
                ))}
              </div>
              <p className="ui-ink-sub">{item.balance_analysis.verdict}</p>
            </div>
          )}

          {/* BM cost breakdown inline receipt */}
          {item.bm_cost_breakdown && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--pill-bg)] p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="font-semibold ui-ink">
                  비용 계산 · {item.bm_cost_breakdown.item_name}
                </strong>
                <span className="font-mono text-sm font-bold ui-ink">
                  {formatKrw(item.bm_cost_breakdown.max_milestone_total)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] ui-ink-muted">
                <span>
                  {formatKrw(item.bm_cost_breakdown.unit_price)} ×{" "}
                  {item.bm_cost_breakdown.max_milestone_count}회
                </span>
                <span>·</span>
                <span>
                  {item.bm_cost_breakdown.maple_point_allowed
                    ? "메포 가능"
                    : "메포 불가"}
                </span>
                <span>·</span>
                <span>
                  {item.bm_cost_breakdown.tradable ? "거래 가능" : "교환 불가"}
                </span>
              </div>
              {item.bm_cost_breakdown.auction_note && (
                <p className="ui-ink-sub pt-0.5">
                  {item.bm_cost_breakdown.auction_note}
                </p>
              )}
            </div>
          )}

          {/* Persona impacts */}
          {item.persona_impacts.length > 0 && (
            <div className="space-y-1">
              <span className="font-semibold ui-ink text-[13px]">대상별 영향:</span>
              <div className="flex flex-col gap-1">
                {item.persona_impacts.map((pi, idx) => {
                  const imp = IMPACT_LABEL[pi.impact];
                  const who =
                    pi.group === "job_specific" && pi.job
                      ? pi.job
                      : PERSONA_GROUP_LABEL[pi.group];
                  return (
                    <div
                      key={idx}
                      className="flex items-start gap-2 py-0.5 text-xs ui-ink-sub"
                    >
                      <span
                        className={`shrink-0 text-[11px] font-semibold ${imp.toneClass}`}
                      >
                        [{imp.label}]
                      </span>
                      <span>
                        <strong className="font-semibold ui-ink">{who}</strong> —{" "}
                        {pi.reason}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Warnings (borderless factual constraints) */}
          {item.warnings.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs">
              <strong className="font-semibold ui-ink">주의 조건:</strong>
              {item.warnings.map((w, idx) => (
                <span key={idx} className="text-[12px] ui-ink-muted">
                  {idx > 0 && <span className="mr-2">·</span>}
                  {w}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
