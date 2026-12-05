import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  PERSONA_GROUP_LABEL,
  formatKrw,
} from "@/lib/labels";
import type { PatchItem } from "@/lib/schema";

interface AxiosStoryItemProps {
  item: PatchItem;
  isFocused: boolean;
  onHoverChange: (hovered: boolean) => void;
  onOpenDetail: () => void;
}

export function AxiosStoryItem({
  item,
  isFocused,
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
      data-focused={isFocused ? "true" : "false"}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") onHoverChange(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") onHoverChange(false);
      }}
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
      aria-labelledby={`item-title-${item.id}`}
      className="axios-article group flex flex-col h-full rounded-2xl p-5 sm:p-6 cursor-pointer text-left"
    >
      <div className="space-y-3">
        {/* Eyebrow */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[var(--pill-bg)] text-xs sm:text-[13px] font-bold tracking-tight text-[var(--accent)]">
              {CATEGORY_LABEL[item.category]}
            </span>
            {item.diff_from_prev && (
              <span className="text-xs font-medium ui-ink-muted">
                · 수정 반영
              </span>
            )}
          </div>
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium ui-ink-muted transition-colors group-hover:text-[var(--accent)]"
          >
            자세히 보기
            <span className="inline-block transition-transform group-hover:translate-x-0.5">
              →
            </span>
          </span>
        </div>

        {/* Headline & Summary */}
        <div>
          <h2
            id={`item-title-${item.id}`}
            className="line-clamp-2 text-[19px] sm:text-[21px] font-bold tracking-tight ui-ink leading-snug"
          >
            {item.title}
          </h2>
          {item.subtitle && (
            <p className="mt-1 line-clamp-2 text-sm sm:text-[15px] font-semibold text-[var(--accent)] leading-snug">
              {item.subtitle}
            </p>
          )}
          <p className="mt-2 text-sm leading-relaxed ui-ink-sub">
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

      </div>

      {/* Core details */}
      {item.details.length > 0 && (
        <ul className="mt-3 mb-4 flex-1 space-y-1 pl-4 list-disc marker:text-[var(--ink-muted)] text-[13px] leading-relaxed ui-ink-sub">
          {item.details.slice(0, 3).map((d, idx) => (
            <li key={idx} className="ko-wrap line-clamp-2">
              {d}
            </li>
          ))}
        </ul>
      )}

      {/* Compact single-line scannable metadata (full prose lives in modal) */}
      {hasMeta && (
        <div className="mt-auto pt-3 border-t ui-divider space-y-2 text-xs lg:min-h-[4.5rem]">
          {item.balance_analysis && (
            <div className="grid grid-cols-[3rem_1fr] items-baseline gap-x-2 ui-ink-sub">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                수치
              </strong>
              <div className="min-w-0 ko-wrap leading-relaxed lg:line-clamp-1">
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
            </div>
          )}

          {item.bm_cost_breakdown && (
            <div className="grid grid-cols-[3rem_1fr] items-baseline gap-x-2 ui-ink-sub">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                비용
              </strong>
              <div className="min-w-0 ko-wrap leading-relaxed lg:line-clamp-1">
                <span className="font-mono font-semibold ui-ink">
                  총 {formatKrw(item.bm_cost_breakdown.max_milestone_total)}
                </span>{" "}
                <span className="ui-ink-muted">
                  ({formatKrw(item.bm_cost_breakdown.unit_price)} ×{" "}
                  {item.bm_cost_breakdown.max_milestone_count}회 ·{" "}
                  {item.bm_cost_breakdown.maple_point_allowed
                    ? "메포 가능"
                    : "메포 불가"}{" "}
                  · {item.bm_cost_breakdown.tradable ? "거래 가능" : "교환 불가"})
                </span>
              </div>
            </div>
          )}

          {item.persona_impacts.length > 0 && (
            <div className="grid grid-cols-[3rem_1fr] items-baseline gap-x-2 ui-ink-sub">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                대상
              </strong>
              <div className="min-w-0 ko-wrap leading-relaxed lg:line-clamp-1">
                {item.persona_impacts.map((pi, idx) => {
                  const imp = IMPACT_LABEL[pi.impact];
                  const who =
                    pi.group === "job_specific" && pi.job
                      ? pi.job
                      : PERSONA_GROUP_LABEL[pi.group];
                  return (
                    <span key={idx} className="inline-flex items-baseline gap-1">
                      {idx > 0 && <span className="mr-1.5 ui-ink-muted">·</span>}
                      <span className={`font-semibold ${imp.toneClass}`}>
                        [{imp.label}]
                      </span>
                      <span className="ui-ink">{who}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {item.warnings.length > 0 && (
            <div className="grid grid-cols-[3rem_1fr] items-baseline gap-x-2 ui-ink-muted">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                주의
              </strong>
              <span className="min-w-0 ko-wrap line-clamp-1 leading-relaxed">
                {item.warnings.join(" · ")}
              </span>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
