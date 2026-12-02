import { useState } from "react";
import { Eye, Heart, MessageSquare, Send } from "lucide-react";
import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  PERSONA_GROUP_LABEL,
  formatKrw,
} from "@/lib/labels";
import type { RankedPatchItem } from "@/lib/ranking";
import type { CommentEntry, PersonaGroup } from "@/lib/schema";

interface AxiosStoryItemProps {
  item: RankedPatchItem;
  isLead?: boolean;
  activePersona: PersonaGroup;
  activeJob: string | null;
  comments: CommentEntry[];
  hasReacted: boolean;
  onView: (itemId: string) => void;
  onReact: (itemId: string) => void;
  onAddComment: (itemId: string, body: string) => void;
}

export function AxiosStoryItem({
  item,
  isLead = false,
  activePersona,
  activeJob,
  comments,
  hasReacted,
  onView,
  onReact,
  onAddComment,
}: AxiosStoryItemProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [viewedInSession, setViewedInSession] = useState(false);

  const registerViewOnce = () => {
    if (!viewedInSession) {
      setViewedInSession(true);
      onView(item.id);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    registerViewOnce();
    onAddComment(item.id, trimmed);
    setDraft("");
    setCommentsOpen(true);
  };

  return (
    <article
      id={`item-${item.id}`}
      onClick={registerViewOnce}
      className={`axios-article flex flex-col justify-between rounded-2xl p-5 sm:p-6 ${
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
              <span className="rounded px-1.5 py-0.5 text-[11px] font-medium border border-[var(--line)] bg-[var(--pill-bg)] ui-ink-sub">
                수정 반영
              </span>
            )}
          </div>
          <span
            className="font-mono text-[11px] ui-ink-muted"
            title={`기본 ${item.baseScore} + 반응 ${item.engagementScore}`}
          >
            노출 지수 {item.exposureScore.toFixed(1)}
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
              <div className="flex flex-wrap gap-1.5">
                {item.balance_analysis.structural_tags.map((tag, i) => (
                  <span
                    key={i}
                    className="rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] ui-ink-sub"
                  >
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
                  const matched =
                    (activePersona !== "all" && pi.group === activePersona) ||
                    (activeJob !== null && pi.job === activeJob);
                  const imp = IMPACT_LABEL[pi.impact];
                  const who =
                    pi.group === "job_specific" && pi.job
                      ? pi.job
                      : PERSONA_GROUP_LABEL[pi.group];
                  return (
                    <div
                      key={idx}
                      className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                        matched
                          ? "border border-[var(--accent)] bg-[var(--pill-bg)] ui-ink"
                          : "border border-transparent ui-ink-sub"
                      }`}
                    >
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${imp.toneClass}`}
                      >
                        {imp.label}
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

          {/* Warnings (calm factual constraints) */}
          {item.warnings.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
              <strong className="font-semibold ui-ink mr-1">주의 조건:</strong>
              {item.warnings.map((w, idx) => (
                <span
                  key={idx}
                  className="rounded-md border border-[var(--line)] bg-[var(--pill-bg)] px-2 py-0.5 text-[11px] ui-ink-sub"
                >
                  {w}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Engagement Bar (feeds into exposureScore) */}
      <div className="mt-5 pt-3 border-t ui-divider">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs ui-ink-muted">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Eye className="h-3.5 w-3.5" />
              <span>{item.effectiveMetrics.views}</span>
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                registerViewOnce();
                onReact(item.id);
              }}
              className={`inline-flex items-center gap-1.5 font-mono transition-colors cursor-pointer ${
                hasReacted
                  ? "text-[var(--accent)] font-semibold"
                  : "hover:ui-ink"
              }`}
              aria-pressed={hasReacted}
            >
              <Heart
                className={`h-3.5 w-3.5 ${hasReacted ? "fill-current" : ""}`}
              />
              <span>공감 {item.effectiveMetrics.reactions}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                registerViewOnce();
                setCommentsOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 font-mono hover:ui-ink transition-colors cursor-pointer"
              aria-expanded={commentsOpen}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>댓글 {item.effectiveMetrics.comments}</span>
            </button>
          </div>
        </div>

        {commentsOpen && (
          <div
            className="mt-3 space-y-2.5 border-t ui-divider pt-3"
            onClick={(e) => e.stopPropagation()}
          >
            {comments.length === 0 ? (
              <p className="text-xs ui-ink-muted">
                아직 댓글이 없습니다. 첫 의견을 남기면 노출 순위에 반영됩니다.
              </p>
            ) : (
              <ul className="space-y-2">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-lg border border-[var(--line)] bg-[var(--pill-bg)] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 ui-ink-muted text-[11px]">
                      <span className="font-semibold ui-ink-sub">{c.author}</span>
                      <span className="font-mono">{c.createdAt}</span>
                    </div>
                    <p className="mt-1 ui-ink leading-relaxed">{c.body}</p>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="한줄 의견 남기기..."
                maxLength={200}
                className="flex-1 rounded-lg border border-[var(--line)] bg-transparent px-3 py-1.5 text-xs ui-ink placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--pill-bg)] px-3 py-1.5 text-xs font-semibold ui-ink hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <Send className="h-3 w-3" />
                <span>등록</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </article>
  );
}
