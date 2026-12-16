import {
  formatDiffCategoryLabel,
  revisionKindLabel,
  revisionToneClass,
} from "@/lib/labels";
import { resolveDiffMeta } from "@/algorithms/revisions";
import type { PatchLifecycleInfo } from "@/lib/patchCycle";
import type { PatchIndexEntry, PatchSummary } from "@/lib/schema";

interface PatchOverviewCardProps {
  patch: PatchSummary;
  fallbackYear: string;
  lifecycle?: PatchLifecycleInfo;
  activeTestPatch?: PatchIndexEntry | null;
  isFocused: boolean;
  onHoverChange: (hovered: boolean) => void;
  onOpen: () => void;
}

export function PatchOverviewCard({
  patch,
  fallbackYear,
  lifecycle,
  activeTestPatch,
  isFocused,
  onHoverChange,
  onOpen,
}: PatchOverviewCardProps) {
  const statusToneClass =
    lifecycle?.status === "active"
      ? "text-[var(--tone-positive)]"
      : lifecycle?.status === "live_standing"
        ? "text-[var(--accent)]"
        : "ui-ink-muted";
  return (
    <article
      data-focused={isFocused ? "true" : "false"}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") onHoverChange(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") onHoverChange(false);
      }}
      onClick={(e) => {
        e.currentTarget.blur();
        onOpen();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label="패치 전체 요약 자세히 보기"
      className="axios-article group rounded-2xl p-5 sm:p-6 cursor-pointer text-left"
    >
      <div className="pb-3 border-b ui-divider flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[var(--pill-bg)] text-xs font-semibold tracking-[-0.01em] text-[var(--pill-ink)]">
            패치 전체 요약
          </span>
          {lifecycle && (
            <span className="inline-flex items-center gap-1.5 text-xs tabular-nums">
              <span className={`font-semibold ${statusToneClass}`}>
                {lifecycle.badgeLabel}
              </span>
              <span className="ui-ink-muted" aria-hidden="true">
                ·
              </span>
              <span className="ui-ink-muted">{lifecycle.periodLabel}</span>
            </span>
          )}
          {activeTestPatch && patch.server === "live" && (
            <a
              href={`/patches/${activeTestPatch.id}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--pill-bg)] hover:bg-[var(--pill-hover)] text-xs font-semibold text-[var(--tone-positive)] transition-colors"
            >
              v{activeTestPatch.version} 테섭 주간 보기 →
            </a>
          )}
        </div>
        <span
          aria-hidden="true"
          className="inline-flex shrink-0 items-center text-xs font-medium ui-ink-muted transition-colors group-hover:text-[var(--accent)]"
        >
          자세히 보기
        </span>
      </div>

      <ol className="divide-y divide-[var(--line-inner)] text-[0.9375rem] leading-[1.65] ui-ink">
        {patch.tldr.map((line, idx) => (
          <li
            key={idx}
            className="grid grid-cols-[1.5rem_1fr] items-baseline gap-x-2.5 py-3 first:pt-3.5 last:pb-0.5"
          >
            <span className="text-xs font-bold tabular-nums text-[var(--accent)]">
              0{idx + 1}
            </span>
            <span className="min-w-0 ko-wrap">{line}</span>
          </li>
        ))}
      </ol>

      {patch.diff_from_prev.length > 0 && (
        <div className="mt-3.5 border-t ui-divider pt-3.5 space-y-2 text-[0.8125rem] leading-[1.6]">
          <div className="text-xs font-bold tracking-[-0.01em] ui-ink-muted">
            수정 공지 변경점
          </div>
          {patch.diff_from_prev.map((d, idx) => {
            const meta = resolveDiffMeta(d, fallbackYear);
            return (
              <div
                key={idx}
                className="flex flex-wrap items-center gap-x-1.5 gap-y-1 ui-ink-sub ko-wrap"
              >
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--pill-bg)] text-xs font-semibold tabular-nums ${revisionToneClass(meta.kind)}`}
                >
                  {meta.dateShort ? `${meta.dateShort} ` : ""}
                  {revisionKindLabel(meta.kind)}
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  {d.categories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--pill-bg)] text-xs font-semibold text-[var(--pill-ink)]"
                    >
                      {formatDiffCategoryLabel(cat)}
                    </span>
                  ))}
                </span>
                <span className="ui-ink font-medium">{d.summary}</span>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
