"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PageResult } from "@portalflow/shared";
import { Alert, Card, Loading } from "@portalflow/ui";
import { api } from "../lib/api";
import { count } from "../lib/format";
import { SearchBox, useSettled } from "./filters";
import { Pager } from "./parts";
/** A list from the server with a search and pages. The old rows stay while new ones load. */
export function useList<T>(key: string[], path: string, filter = "") {
  const [typed, setTyped] = useState(""),
    [page, setPage] = useState(1);
  const search = useSettled(typed.trim());
  const query = useQuery({
    queryKey: [...key, search, filter, page],
    queryFn: () =>
      api<PageResult<T>>(
        `${path}?page=${page}&limit=20&search=${encodeURIComponent(search)}${filter}`,
      ),
    placeholderData: (previous) => previous,
  });
  return {
    query,
    items: query.data?.items ?? [],
    total: query.data?.total,
    search,
    typed,
    page,
    setPage,
    find(value: string) {
      setTyped(value);
      setPage(1);
    },
  };
}
export function Listing({
  list,
  label,
  placeholder,
  nouns: [one, many],
  filters,
  empty,
  children,
}: React.PropsWithChildren<{
  list: ReturnType<typeof useList<unknown>>;
  label: string;
  placeholder: string;
  nouns: [one: string, many: string];
  filters?: React.ReactNode;
  /** Shown when there is nothing yet, or nothing found. */
  empty: React.ReactNode;
}>) {
  const { query, total } = list;
  return (
    <Card>
      <div className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SearchBox
            label={label}
            placeholder={placeholder}
            className="w-full sm:max-w-sm"
            value={list.typed}
            onChange={list.find}
          />
          {total !== undefined && (
            <p className="text-sm text-muted">
              {count(total)} {total === 1 ? one : many}
            </p>
          )}
        </div>
        {filters}
      </div>
      {query.error && <Alert>{query.error.message}</Alert>}
      {query.isPending && <Loading label={`Loading ${many}`} />}
      {total === 0 ? empty : children}
      {query.data && query.data.total > query.data.limit && (
        <div className="mt-6">
          <Pager
            page={list.page}
            setPage={list.setPage}
            hasNext={list.page * query.data.limit < query.data.total}
          />
        </div>
      )}
    </Card>
  );
}
