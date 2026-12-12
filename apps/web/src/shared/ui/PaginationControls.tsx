"use client";

import { useId, type FormEvent } from "react";

interface PaginationControlsProps {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  ariaLabel?: string;
  pageSizeOptions?: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
}

export function PaginationControls({
  page,
  pageSize,
  totalItems,
  totalPages,
  ariaLabel = "Phân trang",
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
}: PaginationControlsProps) {
  const inputId = useId();
  if (totalItems === 0 || totalPages === 0) return null;

  const firstItem = (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalItems);

  const handleJump = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestedPage = Number(new FormData(event.currentTarget).get("page"));
    if (
      Number.isInteger(requestedPage) &&
      requestedPage >= 1 &&
      requestedPage <= totalPages
    ) {
      onPageChange(requestedPage);
    }
  };

  return (
    <nav
      aria-label={ariaLabel}
      className="flex flex-col gap-3 border-t border-hairline pt-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:justify-start">
        <p className="text-sm text-ink-secondary">
          Hiển thị{" "}
          <span className="font-semibold tabular-nums text-ink">
            {firstItem}–{lastItem}
          </span>{" "}
          trên <span className="tabular-nums text-ink">{totalItems}</span>
        </p>
        {pageSizeOptions && onPageSizeChange && (
          <label className="flex min-h-11 items-center gap-2 text-xs text-ink-secondary">
            Mỗi trang
            <select
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              className="min-h-11 border border-hairline bg-canvas px-2.5 text-sm text-ink outline-none transition focus:border-vermilion"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
          title="Trang trước"
          className="inline-flex min-h-11 min-w-11 items-center justify-center border border-hairline bg-canvas text-ink-secondary transition hover:border-vermilion hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="h-4 w-4"
            fill="none"
          >
            <path
              d="m12.5 4.5-5.5 5.5 5.5 5.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
          </svg>
        </button>
        <form
          onSubmit={handleJump}
          className="flex min-h-11 items-center gap-2 border border-hairline bg-canvas px-2"
        >
          <label
            htmlFor={inputId}
            className="whitespace-nowrap text-xs text-ink-secondary"
          >
            Đến trang
          </label>
          <input
            key={page}
            id={inputId}
            name="page"
            type="number"
            min={1}
            max={totalPages}
            step={1}
            required
            defaultValue={page}
            aria-label="Nhập số trang cần đến"
            className="min-h-9 w-14 border border-hairline bg-canvas px-1 text-center font-mono text-sm text-ink outline-none transition focus:border-vermilion"
          />
          <span className="whitespace-nowrap font-mono text-xs text-ink-secondary">
            /{totalPages}
          </span>
          <button
            type="submit"
            aria-label="Đi đến trang đã nhập"
            title="Đi đến trang đã nhập"
            className="min-h-9 bg-ink px-2.5 text-xs font-semibold text-canvas transition hover:bg-vermilion"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-4 w-4"
              fill="none"
            >
              <path
                d="M3.5 10h12m-5-5 5 5-5 5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.7"
              />
            </svg>
          </button>
        </form>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang sau"
          title="Trang sau"
          className="inline-flex min-h-11 min-w-11 items-center justify-center border border-hairline bg-canvas text-ink-secondary transition hover:border-vermilion hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="h-4 w-4"
            fill="none"
          >
            <path
              d="m7.5 4.5 5.5 5.5-5.5 5.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
          </svg>
        </button>
      </div>
    </nav>
  );
}
