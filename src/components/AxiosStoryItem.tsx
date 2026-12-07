import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  formatKrw,
  formatStructuralTag,
  personaWhoLabel,
} from "@/lib/labels";
import {
  revisionKindLabel,
  type ResolvedItemRevision,
} from "@/lib/revisions";
import type { PatchItem } from "@/lib/schema";

interface AxiosStoryItemProps {
  item: PatchItem;
  revision?: ResolvedItemRevision | null;
  isFocused: boolean;
  onHoverChange: (hovered: boolean) => void;
  onOpenDetail: () => void;
  onRegisterElement?: (id: string, el: HTMLElement | null) => void;
}

export function AxiosStoryItem({
  item,
  revision,
  isFocused,
  onHoverChange,
  onOpenDetail,
  onRegisterElement,
}: AxiosStoryItemProps) {
  const effectiveRevision =
    revision ??
    (item.diff_from_prev
      ? {
          kind: item.changeType ?? ("modified" as const),
          dateIso: null,
          dateShort: null,
          text: item.diff_from_prev,
        }
      : null);
  const hasMeta =
    Boolean(item.balance_analysis) ||
    Boolean(item.bm_cost_breakdown) ||
    Boolean(item.subtitle) ||
    item.persona_impacts.length > 0 ||
    item.warnings.length > 0;

  return (
    <article
      ref={(el) => {
        onRegisterElement?.(item.id, el);
      }}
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
      {/* 1. Top Header Bar */}
      <div className="pb-3 border-b ui-divider flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {item.categories.map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[var(--pill-bg)] text-xs font-semibold tracking-[-0.01em] text-[var(--accent)]"
            >
              {CATEGORY_LABEL[cat]}
            </span>
          ))}
          {effectiveRevision && (
            <span
              className={`text-xs font-semibold tabular-nums ${
                effectiveRevision.kind === "added"
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-amber-700 dark:text-amber-300"
              }`}
            >
              · {effectiveRevision.dateShort ? `${effectiveRevision.dateShort} ` : ""}
              {revisionKindLabel(effectiveRevision.kind)}
            </span>
          )}
        </div>
        <span
          aria-hidden="true"
          className="inline-flex shrink-0 items-center text-xs font-medium ui-ink-muted transition-colors group-hover:text-[var(--accent)]"
        >
          자세히 보기
        </span>
      </div>

      {/* 2. Headline & Summary */}
      <div className="py-3.5 space-y-2">
        <h2
          id={`item-title-${item.id}`}
          className="line-clamp-2 text-[1.125rem] sm:text-[1.25rem] font-bold leading-[1.38] tracking-[-0.02em] ui-ink ko-heading"
        >
          {item.title}
        </h2>
        <p className="text-[0.9375rem] leading-[1.6] ui-ink-sub ko-wrap">
          {item.summary}
        </p>

        {effectiveRevision && (
          <p className="rounded-lg bg-[var(--bg-inset)] px-3 py-2 text-[0.8125rem] leading-[1.55] ui-ink ko-wrap">
            <strong
              className={`font-semibold ${
                effectiveRevision.kind === "added"
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-[var(--accent)]"
              }`}
            >
              {effectiveRevision.kind === "added" ? "추가 내역 · " : "수정 내역 · "}
            </strong>
            {effectiveRevision.text}
          </p>
        )}
      </div>

      {/* 3. Core Details */}
      {item.details.length > 0 && (
        <ul className="border-t ui-divider py-3.5 flex-1 space-y-2 text-sm leading-[1.6] ui-ink-sub">
          {item.details.slice(0, 3).map((d, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-[0.58em] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ink-muted)]/70"
              />
              <span className="min-w-0 ko-wrap line-clamp-2">{d}</span>
            </li>
          ))}
        </ul>
      )}

      {/* 4. Scannable Metadata */}
      {hasMeta && (
        <div className="mt-auto border-t ui-divider pt-3.5 space-y-2 text-[0.8125rem] leading-[1.55]">
          {item.balance_analysis && (
            <div className="grid grid-cols-[2.5rem_1fr] items-baseline gap-x-2.5 ui-ink-sub">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                수치
              </strong>
              <div className="min-w-0 ko-wrap">
                {item.balance_analysis.theoretical_damage_delta_pct !== null && (
                  <span className="tabular-nums font-semibold ui-ink">
                    이론 총딜{" "}
                    {item.balance_analysis.theoretical_damage_delta_pct > 0
                      ? "+"
                      : ""}
                    {item.balance_analysis.theoretical_damage_delta_pct}%
                  </span>
                )}
                {item.balance_analysis.structural_tags.map((tag, i) => (
                  <span key={i}>
                    {(item.balance_analysis!.theoretical_damage_delta_pct !==
                      null ||
                      i > 0) && (
                      <span
                        className="mx-1.5 ui-ink-muted"
                        aria-hidden="true"
                      >
                        ·
                      </span>
                    )}
                    {formatStructuralTag(tag)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {item.bm_cost_breakdown ? (
            <div className="grid grid-cols-[2.5rem_1fr] items-baseline gap-x-2.5 ui-ink-sub">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                비용
              </strong>
              <div className="min-w-0 ko-wrap">
                <span className="tabular-nums font-semibold ui-ink">
                  총 {formatKrw(item.bm_cost_breakdown.max_milestone_total)}
                </span>{" "}
                <span className="tabular-nums ui-ink-muted">
                  ({formatKrw(item.bm_cost_breakdown.unit_price)} ×{" "}
                  {item.bm_cost_breakdown.max_milestone_count}회 ·{" "}
                  {item.bm_cost_breakdown.maple_point_allowed
                    ? "메포 가능"
                    : "메포 불가"}{" "}
                  · {item.bm_cost_breakdown.tradable ? "거래 가능" : "교환 불가"})
                </span>
              </div>
            </div>
          ) : (
            item.subtitle && (
              <div className="grid grid-cols-[2.5rem_1fr] items-baseline gap-x-2.5 ui-ink-sub">
                <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                  비용
                </strong>
                <span className="min-w-0 ko-wrap line-clamp-1 text-[var(--accent)] font-medium">
                  {item.subtitle}
                </span>
              </div>
            )
          )}

          {item.persona_impacts.length > 0 && (
            <div className="grid grid-cols-[2.5rem_1fr] items-baseline gap-x-2.5 ui-ink-sub">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                대상
              </strong>
              <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ko-wrap">
                {item.persona_impacts.map((pi, idx) => {
                  const imp = IMPACT_LABEL[pi.impact];
                  const who = personaWhoLabel(pi);
                  return (
                    <span
                      key={idx}
                      className="inline-flex items-baseline gap-1"
                    >
                      {idx > 0 && (
                        <span
                          className="mr-1 ui-ink-muted"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                      )}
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
            <div className="grid grid-cols-[2.5rem_1fr] items-baseline gap-x-2.5 ui-ink-muted">
              <strong className="shrink-0 whitespace-nowrap font-semibold ui-ink">
                주의
              </strong>
              <span className="min-w-0 ko-wrap line-clamp-1">
                {item.warnings.join(" · ")}
              </span>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
