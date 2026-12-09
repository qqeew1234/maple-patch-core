import { CATEGORY_FILTER_ORDER } from "@/lib/labels";
import type { Category } from "@/lib/schema";

export type CategoryFilter = Category | "all" | "revised";

interface CategoryFilterStripProps {
  category: CategoryFilter;
  revisedCount: number;
  onCategoryChange: (category: CategoryFilter) => void;
}

export function CategoryFilterStrip({
  category,
  revisedCount,
  onCategoryChange,
}: CategoryFilterStripProps) {
  return (
    <nav
      aria-label="카테고리 필터"
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1"
    >
      {CATEGORY_FILTER_ORDER.map((c) => {
        const active = category === c.id;
        return (
          <button
            key={c.id}
            type="button"
            data-active={active ? "true" : "false"}
            aria-pressed={active}
            onClick={() => onCategoryChange(c.id)}
            className="obs-trigger-btn inline-flex flex-col items-center gap-1 text-xs sm:text-[13px] font-semibold tracking-tight whitespace-nowrap cursor-pointer"
          >
            <span className="leading-none">{c.label}</span>
            <span className="obs-trigger-indicator" aria-hidden="true" />
          </button>
        );
      })}
      {revisedCount > 0 && (
        <button
          type="button"
          data-active={category === "revised" ? "true" : "false"}
          aria-pressed={category === "revised"}
          onClick={() => onCategoryChange("revised")}
          className="obs-trigger-btn inline-flex flex-col items-center gap-1 text-xs sm:text-[13px] font-semibold tracking-tight whitespace-nowrap cursor-pointer"
        >
          <span className="leading-none tabular-nums">
            수정·추가 ({revisedCount})
          </span>
          <span className="obs-trigger-indicator" aria-hidden="true" />
        </button>
      )}
    </nav>
  );
}
