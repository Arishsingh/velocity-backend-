"use client";

import { useEffect, useRef, useState } from "react";
import { Search, Download, Eye, Loader2, Workflow } from "lucide-react";

type Template = {
  id: number;
  name: string;
  views: number;
  author: string;
  nodes: string[];
};

export default function TemplatesPage() {
  const [items, setItems] = useState<Template[]>([]);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloadId, setDownloadId] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const reqId = useRef(0);

  async function load(p: number, q: string, append: boolean) {
    const myReq = ++reqId.current;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/templates?page=${p}${q ? `&q=${encodeURIComponent(q)}` : ""}`
      );
      const json = await res.json();
      if (myReq !== reqId.current) return;
      if (!res.ok) {
        setError(json.error ?? "Failed to load templates.");
        return;
      }
      const list: Template[] = json.workflows ?? [];
      setItems((prev) => (append ? [...prev, ...list] : list));
      setDone(list.length === 0);
    } catch {
      if (myReq === reqId.current) setError("Network error.");
    } finally {
      if (myReq === reqId.current) setLoading(false);
    }
  }

  useEffect(() => {
    const id = setTimeout(() => load(1, "", false), 0);
    return () => clearTimeout(id);
  }, []);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setActiveQuery(query);
    load(1, query, false);
  }

  function loadMore() {
    const next = page + 1;
    setPage(next);
    load(next, activeQuery, true);
  }

  async function download(t: Template) {
    if (downloadId) return;
    setDownloadId(t.id);
    try {
      const res = await fetch(`/api/templates/${t.id}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not download that template.");
        return;
      }
      const blob = new Blob([JSON.stringify(json.workflow, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(json.name ?? "workflow").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Network error while downloading.");
    } finally {
      setDownloadId(null);
    }
  }

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
            Templates
          </h1>
          <p className="mt-1 text-sm text-muted-foreground font-body">
            {items.length} ready-made automations from the n8n library — click to
            download the workflow.
          </p>
        </div>
        <form onSubmit={submitSearch} className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates…"
            className="h-10 w-64 rounded-lg border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
          />
        </form>
      </div>

      {error && <p className="mt-4 text-sm text-red-500 font-body">{error}</p>}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((t, i) => (
          <button
            key={`${t.id}-${i}`}
            onClick={() => download(t)}
            disabled={downloadId === t.id}
            className="group flex flex-col rounded-2xl border border-border bg-card p-5 text-left transition-colors hover:bg-muted/40"
          >
            <div className="flex items-center justify-between">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-foreground">
                <Workflow className="h-[18px] w-[18px]" />
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground font-body">
                <Eye className="h-3.5 w-3.5" />
                {t.views.toLocaleString()}
              </span>
            </div>

            <h2 className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm font-medium text-foreground font-body">
              {t.name}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground font-body">
              by @{t.author}
            </p>

            <div className="mt-3 flex flex-wrap gap-1">
              {t.nodes.slice(0, 3).map((n, i) => (
                <span
                  key={i}
                  className="rounded-md bg-muted px-1.5 py-0.5 text-[0.65rem] text-muted-foreground font-body"
                >
                  {n}
                </span>
              ))}
              {t.nodes.length > 3 && (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[0.65rem] text-muted-foreground font-body">
                  +{t.nodes.length - 3}
                </span>
              )}
            </div>

            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-foreground font-body">
              {downloadId === t.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {downloadId === t.id ? "Downloading…" : "Download"}
            </span>
          </button>
        ))}
      </div>

      {loading && (
        <div className="mt-8 flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {!loading && items.length > 0 && !done && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={loadMore}
            className="rounded-full border border-border bg-card px-5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted font-body"
          >
            Load more
          </button>
        </div>
      )}

      {!loading && items.length === 0 && !error && (
        <p className="mt-12 text-center text-sm text-muted-foreground font-body">
          No templates found.
        </p>
      )}
    </div>
  );
}
