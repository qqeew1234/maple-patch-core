import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  PERSONA_GROUP_LABEL,
  formatKrw,
} from "@/lib/labels";
import type { RankedPatchItem } from "@/lib/ranking";

interface AxiosStoryItemProps {
  item: RankedPatchItem;
  isFocused: boolean;
  registerRef: (id: string, el: HTMLElement | null) => void;
  onHoverChange: (hovered: boolean) => void;
  onOpenDetail: () => void;
}

export function AxiosStoryItem({
  item,
  isFocused,
  registerRef,
  onHoverChange,
  onOpenDetail,
}: AxiosStoryItemProps) {
  const hasMeta =
    Boolean(item.balance_analysis) ||
    Boolean(item.bm_cost_breakdown) ||
    item.persona_impacts.length > 0 ||
    item.warnings.length > 0;

  return (
    <article
      id={`item-${item.id}`}
      ref={(el) => registerRef(item.id, el)}
      data-focused={isFocused ? "true" : "false"}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onClick={(e) => {
        e.currentTarget.blur();
        onOpenDetail();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${item.title} 원본 전문 보기`}
      className="axios-article flex flex-col justify-between rounded-2xl p-5 sm:p-6 cursor-pointer text-left"
    >
      <div className="space-y-3">
        {/* Eyebrow */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            {CATEGORY_LABEL[item.category]}
          </span>
          {item.diff_from_prev && (
            <span className="text-[11px] font-medium ui-ink-muted">
              · 수정 반영
            </span>
          )}
        </div>

        {/* Headline & Summary */}
        <div>
          <h2 className="text-lg font-bold tracking-tight ui-ink leading-snug">
            {item.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed ui-ink-sub">
            {item.summary}
          </p>
        </div>

        {/* Diff note */}
        {item.diff_from_prev && (
          <p className="text-xs ui-ink leading-relaxed">
            <strong className="font-semibold text-[var(--accent)]">
              변경 내역:{" "}
            </strong>
            {item.diff_from_prev}
          </p>
        )}

        {/* Core details */}
        {item.details.length > 0 && (
          <ul className="space-y-1 pl-4 list-disc marker:text-[var(--ink-muted)] text-[13px] leading-relaxed ui-ink-sub">
            {item.details.map((d, idx) => (
              <li key={idx}>{d}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Compact single-line scannable metadata (full prose lives in modal) */}
      {hasMeta && (
        <div className="mt-4 pt-3 border-t ui-divider space-y-1.5 text-xs">
          {item.balance_analysis && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 ui-ink-sub">
              <strong className="font-semibold ui-ink">수치</strong>
              {item.balance_analysis.theoretical_damage_delta_pct !== null && (
                <span className="font-mono font-semibold ui-ink">
                  이론 총딜{" "}
                  {item.balance_analysis.theoretical_damage_delta_pct > 0
                    ? "+"
                    : ""}
                  {item.balance_analysis.theoretical_damage_delta_pct}%
                </span>
              )}
              {item.balance_analysis.structural_tags.map((tag, i) => (
                <span key={i}>
                  <span className="mr-2 ui-ink-muted">·</span>
                  {tag}
                </span>
              ))}
            </div>
          )}

          {item.bm_cost_breakdown && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 ui-ink-sub">
              <strong className="font-semibold ui-ink">비용</strong>
              <span className="font-mono font-semibold ui-ink">
                총 {formatKrw(item.bm_cost_breakdown.max_milestone_total)}
              </span>
              <span className="ui-ink-muted">
                ({formatKrw(item.bm_cost_breakdown.unit_price)} ×{" "}
                {item.bm_cost_breakdown.max_milestone_count}회 ·{" "}
                {item.bm_cost_breakdown.maple_point_allowed
                  ? "메포 가능"
                  : "메포 불가"}{" "}
                · {item.bm_cost_breakdown.tradable ? "거래 가능" : "교환 불가"})
              </span>
            </div>
          )}

          {item.persona_impacts.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 ui-ink-sub">
              <strong className="font-semibold ui-ink">대상</strong>
              {item.persona_impacts.map((pi, idx) => {
                const imp = IMPACT_LABEL[pi.impact];
                const who =
                  pi.group === "job_specific" && pi.job
                    ? pi.job
                    : PERSONA_GROUP_LABEL[pi.group];
                return (
                  <span key={idx} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="mr-1.5 ui-ink-muted">·</span>}
                    <span className={`font-semibold ${imp.toneClass}`}>
                      [{imp.label}]
                    </span>
                    <span className="ui-ink">{who}</span>
                  </span>
                );
              })}
            </div>
          )}

          {item.warnings.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 ui-ink-muted">
              <strong className="font-semibold ui-ink">주의</strong>
              <span>{item.warnings.join(" · ")}</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
