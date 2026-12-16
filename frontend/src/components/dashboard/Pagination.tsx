import { buttonClass } from "@/components/ui/styles";

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
};

/** "Showing 21–40 of 53" with previous/next buttons. Hidden when everything fits on one page. */
export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (pageCount <= 1) return null;

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <nav aria-label="Saved links pages" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">
        Showing {first}–{last} of {total}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className={`${buttonClass("secondary", "sm")} disabled:pointer-events-none disabled:opacity-50`}
        >
          Previous
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          className={`${buttonClass("secondary", "sm")} disabled:pointer-events-none disabled:opacity-50`}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
