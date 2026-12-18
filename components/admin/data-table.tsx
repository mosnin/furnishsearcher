"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { cardClass } from "./page-header";

/** Mirrors convex/react usePaginatedQuery status. */
export type PageStatus = "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";

type Breakpoint = "sm" | "md" | "lg";
const HIDE: Record<Breakpoint, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
};

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** Applied to th and td. */
  className?: string;
  /** Hide below this breakpoint to keep 360px layouts readable. */
  hideBelow?: Breakpoint;
  /** Width of the skeleton bar for this column. */
  skeleton?: string;
  align?: "left" | "right";
}

export interface Selection<T> {
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  isSelectable?: (row: T) => boolean;
}

/**
 * Shared admin table: header, skeleton rows while the first page loads, empty
 * state, row selection, and a "Load more" footer driven by usePaginatedQuery.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowId,
  status,
  onLoadMore,
  empty,
  onRowClick,
  activeRowId,
  selection,
  skeletonRows = 6,
  panelId,
  className,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  getRowId: (row: T) => string;
  status: PageStatus;
  onLoadMore?: () => void;
  empty: React.ReactNode;
  onRowClick?: (row: T) => void;
  activeRowId?: string | null;
  selection?: Selection<T>;
  skeletonRows?: number;
  panelId?: string;
  className?: string;
}) {
  const loading = status === "LoadingFirstPage" || rows === undefined;
  const list = rows ?? [];
  const selectable = selection ? list.filter((r) => selection.isSelectable?.(r) ?? true) : [];
  const allSelected = !!selection && selectable.length > 0 && selectable.every((r) => selection.selected.has(getRowId(r)));
  const someSelected = !!selection && selectable.some((r) => selection.selected.has(getRowId(r)));

  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (allSelected) selectable.forEach((r) => next.delete(getRowId(r)));
    else selectable.forEach((r) => next.add(getRowId(r)));
    selection.onChange(next);
  };
  const toggleOne = (id: string) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  };

  return (
    <div
      id={panelId}
      role={panelId ? "tabpanel" : undefined}
      aria-busy={loading || status === "LoadingMore"}
      className={cn(cardClass, "overflow-hidden", className)}
    >
      {!loading && list.length === 0 ? (
        empty
      ) : (
        <Table>
          <caption className="sr-only">{caption}</caption>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {selection ? (
                <TableHead className="w-10 pl-4">
                  <Checkbox
                    aria-label="Select all rows on screen"
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={toggleAll}
                    disabled={loading || selectable.length === 0}
                  />
                </TableHead>
              ) : null}
              {columns.map((c) => (
                <TableHead
                  key={c.key}
                  scope="col"
                  className={cn(
                    "h-10 whitespace-nowrap text-xs font-medium uppercase tracking-wide",
                    c.hideBelow && HIDE[c.hideBelow],
                    c.align === "right" && "text-right",
                    c.className
                  )}
                >
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading
              ? Array.from({ length: skeletonRows }, (_, i) => (
                  <TableRow key={`sk-${i}`} className="hover:bg-transparent">
                    {selection ? (
                      <TableCell className="pl-4">
                        <Skeleton className="h-4 w-4" />
                      </TableCell>
                    ) : null}
                    {columns.map((c) => (
                      <TableCell key={c.key} className={cn(c.hideBelow && HIDE[c.hideBelow], c.className)}>
                        <Skeleton className={cn("h-4 max-sm:max-w-[7rem]", c.skeleton ?? "w-24", c.align === "right" && "ml-auto")} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : list.map((row) => {
                  const id = getRowId(row);
                  const isSelectable = selection ? (selection.isSelectable?.(row) ?? true) : false;
                  return (
                    <TableRow
                      key={id}
                      data-state={selection?.selected.has(id) || activeRowId === id ? "selected" : undefined}
                      onClick={
                        onRowClick
                          ? (e) => {
                              // Let buttons, links and inputs inside the row handle their own clicks.
                              if ((e.target as HTMLElement).closest("a,button,input,[role=checkbox],[role=menuitem]")) return;
                              onRowClick(row);
                            }
                          : undefined
                      }
                      className={cn(onRowClick && "cursor-pointer")}
                    >
                      {selection ? (
                        <TableCell className="pl-4">
                          <Checkbox
                            aria-label="Select row"
                            checked={selection.selected.has(id)}
                            onCheckedChange={() => toggleOne(id)}
                            disabled={!isSelectable}
                          />
                        </TableCell>
                      ) : null}
                      {columns.map((c) => (
                        <TableCell
                          key={c.key}
                          className={cn("py-3", c.hideBelow && HIDE[c.hideBelow], c.align === "right" && "text-right", c.className)}
                        >
                          {c.cell(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      )}
      {!loading && list.length > 0 ? <LoadMoreFooter status={status} onLoadMore={onLoadMore} count={list.length} /> : null}
    </div>
  );
}

/** Footer with item count and "Load more" for paginated lists (tables and card lists). */
export function LoadMoreFooter({
  status,
  onLoadMore,
  count,
  className,
}: {
  status: PageStatus;
  onLoadMore?: () => void;
  count: number;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 border-t border-border px-4 py-3", className)}>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Showing {count.toLocaleString("en-US")}
        {status === "Exhausted" ? " (all loaded)" : ""}
      </p>
      {status === "CanLoadMore" || status === "LoadingMore" ? (
        <Button
          variant="outline"
          size="sm"
          className="press max-sm:h-11"
          onClick={onLoadMore}
          disabled={status === "LoadingMore"}
        >
          {status === "LoadingMore" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
          Load more
        </Button>
      ) : null}
    </div>
  );
}
