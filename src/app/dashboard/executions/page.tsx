"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Upload,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Wand2,
  Loader2,
  Zap,
  Plus,
  ChevronDown,
  Share2,
  MousePointer2,
  Pencil,
  HelpCircle,
  Webhook,
  Mail,
  MessageSquare,
  Database,
  Code2,
  GitBranch,
  Clock,
  Globe,
  Table,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type N8nNode = {
  id?: string;
  name: string;
  type: string;
  typeVersion?: number;
  position?: [number, number];
  parameters?: { content?: string; width?: number; height?: number; color?: number };
};

const isSticky = (type: string) => type.toLowerCase().includes("stickynote");

const NOTE_BG = [
  "#FEF3C7",
  "#DBEAFE",
  "#DCFCE7",
  "#FFE4E6",
  "#EDE9FE",
  "#F1F5F9",
  "#FFEDD5",
];
const noteBg = (color?: number) => NOTE_BG[((color ?? 1) - 1 + 7) % 7];

type N8nConnections = Record<
  string,
  Record<string, { node: string; type: string; index: number }[][]>
>;

type Workflow = {
  name?: string;
  nodes: N8nNode[];
  connections?: N8nConnections;
};

type Status = "idle" | "running" | "success";

const NODE = 96;

function iconFor(type: string): LucideIcon {
  const t = type.toLowerCase();
  if (t.includes("manualtrigger") || t.includes("start")) return MousePointer2;
  if (t.includes("set") || t.includes("editfields")) return Pencil;
  if (t.includes("webhook")) return Webhook;
  if (t.includes("gmail") || t.includes("email")) return Mail;
  if (t.includes("slack") || t.includes("telegram") || t.includes("whatsapp"))
    return MessageSquare;
  if (t.includes("sheet") || t.includes("airtable")) return Table;
  if (t.includes("postgres") || t.includes("database") || t.includes("vectorstore"))
    return Database;
  if (t.includes("code") || t.includes("function")) return Code2;
  if (t.includes("if") || t.includes("switch") || t.includes("filter"))
    return GitBranch;
  if (t.includes("schedule") || t.includes("cron")) return Clock;
  if (t.includes("http") || t.includes("request")) return Globe;
  if (t.includes("langchain") || t.includes("openai") || t.includes("agent"))
    return Sparkles;
  if (t.includes("trigger")) return Zap;
  return HelpCircle;
}

function orderNodes(wf: Workflow): string[] {
  const names = wf.nodes.map((n) => n.name);
  const adj: Record<string, string[]> = {};
  const indeg: Record<string, number> = {};
  names.forEach((n) => {
    adj[n] = [];
    indeg[n] = 0;
  });
  const conns = wf.connections ?? {};
  for (const source of Object.keys(conns)) {
    for (const group of Object.values(conns[source])) {
      for (const arr of group) {
        for (const link of arr) {
          if (adj[source] && indeg[link.node] !== undefined) {
            adj[source].push(link.node);
            indeg[link.node] += 1;
          }
        }
      }
    }
  }
  const queue = names.filter((n) => indeg[n] === 0);
  const order: string[] = [];
  const seen = new Set<string>();
  while (queue.length) {
    const n = queue.shift()!;
    if (seen.has(n)) continue;
    seen.add(n);
    order.push(n);
    for (const next of adj[n]) {
      indeg[next] -= 1;
      if (indeg[next] <= 0 && !seen.has(next)) queue.push(next);
    }
  }
  names.forEach((n) => {
    if (!seen.has(n)) order.push(n);
  });
  return order;
}

export default function ExecutionsPage() {
  const [wf, setWf] = useState<Workflow | null>(null);
  const [parseError, setParseError] = useState("");
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [logs, setLogs] = useState<{ text: string; tone: string }[]>([]);
  const [running, setRunning] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [offsets, setOffsets] = useState<Record<string, { dx: number; dy: number }>>(
    {}
  );
  const dragRef = useRef<{
    name: string;
    startX: number;
    startY: number;
    baseDx: number;
    baseDy: number;
  } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const offsetOf = (name: string) => offsets[name] ?? { dx: 0, dy: 0 };

  function startNodeDrag(e: React.PointerEvent, name: string) {
    e.preventDefault();
    e.stopPropagation();
    const off = offsetOf(name);
    dragRef.current = {
      name,
      startX: e.clientX,
      startY: e.clientY,
      baseDx: off.dx,
      baseDy: off.dy,
    };
  }

  function onCanvasPointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const dx = d.baseDx + (e.clientX - d.startX) / zoom;
    const dy = d.baseDy + (e.clientY - d.startY) / zoom;
    setOffsets((o) => ({ ...o, [d.name]: { dx, dy } }));
  }

  function endNodeDrag() {
    dragRef.current = null;
  }

  function loadWorkflow(raw: string) {
    try {
      const parsed = JSON.parse(raw) as Workflow;
      if (!parsed.nodes || !Array.isArray(parsed.nodes)) {
        setParseError("That JSON has no nodes array.");
        return;
      }
      setWf(parsed);
      setParseError("");
      setStatus({});
      setLogs([]);
      setOffsets({});
    } catch {
      setParseError("Could not parse that workflow JSON.");
    }
  }

  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem("velocity_last_workflow");
    } catch {
      raw = null;
    }
    if (!raw) return;
    const stored = raw;
    const id = setTimeout(() => loadWorkflow(stored), 0);
    return () => clearTimeout(id);
  }, []);

  function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) file.text().then(loadWorkflow);
  }
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) file.text().then(loadWorkflow);
  }
  function onDragOver(e: React.DragEvent) {
    e.preventDefault();
    if (!dragging) setDragging(true);
  }
  function onDragLeave(e: React.DragEvent) {
    if (e.currentTarget === e.target) setDragging(false);
  }

  const layout = useMemo(() => {
    if (!wf) return { nodes: [], width: 1200, height: 700, terminals: new Set<string>() };
    const positioned = wf.nodes.map((n, i) => {
      const sticky = isSticky(n.type);
      return {
        ...n,
        sticky,
        w: sticky ? n.parameters?.width ?? 320 : NODE,
        h: sticky ? n.parameters?.height ?? 240 : NODE,
        x: n.position?.[0] ?? 240 + i * 260,
        y: n.position?.[1] ?? 320,
      };
    });
    const minX = Math.min(...positioned.map((n) => n.x));
    const minY = Math.min(...positioned.map((n) => n.y));
    const nodes = positioned.map((n) => ({
      ...n,
      x: n.x - minX + 120,
      y: n.y - minY + 100,
    }));
    const width = Math.max(...nodes.map((n) => n.x + n.w)) + 220;
    // Extra bottom room so nodes can scroll clear of the floating controls.
    const height = Math.max(...nodes.map((n) => n.y + n.h)) + 320;

    const sources = new Set(Object.keys(wf.connections ?? {}));
    const terminals = new Set(
      nodes.filter((n) => !n.sticky && !sources.has(n.name)).map((n) => n.name)
    );
    return { nodes, width, height, terminals };
  }, [wf]);

  const triggerSet = useMemo(() => {
    if (!wf) return new Set<string>();
    const targets = new Set<string>();
    const conns = wf.connections ?? {};
    for (const src of Object.keys(conns))
      for (const grp of Object.values(conns[src]))
        for (const arr of grp) for (const l of arr) targets.add(l.node);
    return new Set(
      wf.nodes
        .filter((n) => !isSticky(n.type) && !targets.has(n.name))
        .map((n) => n.name)
    );
  }, [wf]);

  const edges = useMemo(() => {
    if (!wf) return [];
    const byName = new Map(layout.nodes.map((n) => [n.name, n]));
    const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const conns = wf.connections ?? {};
    for (const source of Object.keys(conns)) {
      const s = byName.get(source);
      if (!s) continue;
      const so = offsetOf(source);
      const sx = s.x + so.dx;
      const sy = s.y + so.dy;
      for (const group of Object.values(conns[source])) {
        for (const arr of group) {
          for (const link of arr) {
            const t = byName.get(link.node);
            if (!t) continue;
            const to = offsetOf(link.node);
            out.push({
              x1: sx + NODE,
              y1: sy + NODE / 2,
              x2: t.x + to.dx,
              y2: t.y + to.dy + NODE / 2,
            });
          }
        }
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wf, layout, offsets]);

  async function run() {
    if (!wf || running) return;
    setRunning(true);
    const stickyNames = new Set(
      wf.nodes.filter((n) => isSticky(n.type)).map((n) => n.name)
    );
    const order = orderNodes(wf).filter((n) => !stickyNames.has(n));
    setStatus(Object.fromEntries(order.map((n) => [n, "idle"])));
    setLogs([{ text: `▶ Starting test run · ${order.length} nodes`, tone: "muted" }]);
    for (const name of order) {
      setStatus((s) => ({ ...s, [name]: "running" }));
      const ms = 250 + Math.round(Math.random() * 500);
      await new Promise((r) => setTimeout(r, ms));
      setStatus((s) => ({ ...s, [name]: "success" }));
      setLogs((l) => [...l, { text: `✓ ${name} — executed in ${ms}ms`, tone: "ok" }]);
    }
    setLogs((l) => [...l, { text: "● Execution finished successfully", tone: "ok" }]);
    setRunning(false);
  }

  return (
    <div
      className="relative flex h-full flex-col bg-background text-foreground"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-40 m-4 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-accent/10">
          <div className="flex flex-col items-center gap-2 text-center">
            <Upload className="h-8 w-8 text-accent" />
            <p className="text-sm font-medium text-foreground font-body">
              Drop your workflow JSON to load it
            </p>
          </div>
        </div>
      )}

      {/* Top bar */}
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-body">
          <span className="text-muted-foreground">Personal</span>
          <span className="text-border">/</span>
          <span className="font-medium text-foreground">
            {wf?.name ?? "Untitled workflow"}
          </span>
          <button className="ml-1 text-xs text-muted-foreground hover:text-muted-foreground">
            + Add tag
          </button>
        </div>

        <div className="absolute left-1/2 -translate-x-1/2 rounded-lg border border-border bg-card p-0.5">
          <span className="flex items-center gap-0.5 text-sm font-body">
            <span className="rounded-md bg-muted px-3 py-1 text-white">Editor</span>
            <span className="px-3 py-1 text-muted-foreground">Executions</span>
            <span className="px-3 py-1 text-muted-foreground">Evaluations</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="flex items-center gap-2 text-sm text-muted-foreground font-body">
            Inactive
            <span className="h-5 w-9 rounded-full bg-muted p-0.5">
              <span className="block h-4 w-4 rounded-full bg-muted-foreground" />
            </span>
          </span>
          <button className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-card font-body">
            <Share2 className="h-4 w-4" />
            Share
          </button>
          <button className="rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 font-body">
            Save
          </button>
        </div>
      </header>

      {/* Canvas — controls live OUTSIDE the scroll area so they stay pinned */}
      <div className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 overflow-auto bg-[radial-gradient(circle,theme(colors.border)_1px,transparent_1px)] [background-size:24px_24px]">
        {!wf ? (
          <div className="grid h-full place-items-center p-8">
            <div className="flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-border px-10 py-14 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-card">
                <Upload className="h-6 w-6 text-muted-foreground" />
              </span>
              <p className="mt-4 text-sm font-medium text-foreground font-body">
                Drag &amp; drop a workflow here
              </p>
              <p className="mt-1 text-sm text-muted-foreground font-body">
                Drop a workflow JSON from your downloads, or generate one in the
                Workflows chat (it loads here automatically).
              </p>
              <button
                onClick={() => fileInput.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 font-body"
              >
                <Upload className="h-4 w-4" />
                Browse files
              </button>
              {parseError && (
                <p className="mt-3 text-sm text-red-500 font-body">{parseError}</p>
              )}
            </div>
          </div>
        ) : (
          <div
            className="relative origin-top-left"
            style={{ width: layout.width, height: layout.height, transform: `scale(${zoom})` }}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={endNodeDrag}
            onPointerLeave={endNodeDrag}
          >
            <svg
              className="pointer-events-none absolute left-0 top-0"
              width={layout.width}
              height={layout.height}
            >
              {edges.map((e, i) => {
                const mx = (e.x1 + e.x2) / 2;
                return (
                  <path
                    key={i}
                    d={`M ${e.x1} ${e.y1} C ${mx} ${e.y1}, ${mx} ${e.y2}, ${e.x2} ${e.y2}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    className="text-border"
                  />
                );
              })}
            </svg>

            {layout.nodes
              .filter((n) => n.sticky)
              .map((n, idx) => {
                const off = offsetOf(n.name);
                const content = n.parameters?.content ?? "";
                const lines = content.split("\n");
                return (
                  <div
                    key={`sticky-${n.name}-${idx}`}
                    onPointerDown={(e) => startNodeDrag(e, n.name)}
                    style={{
                      left: n.x + off.dx,
                      top: n.y + off.dy,
                      width: n.w,
                      minHeight: n.h,
                      background: noteBg(n.parameters?.color),
                    }}
                    className="absolute z-0 cursor-grab touch-none select-none rounded-xl border border-black/10 p-3 text-[0.7rem] leading-snug text-neutral-800 shadow-sm active:cursor-grabbing font-body"
                  >
                    {lines.map((line, i) =>
                      line.startsWith("## ") ? (
                        <p key={i} className="mb-1 text-sm font-semibold">
                          {line.slice(3)}
                        </p>
                      ) : (
                        <p key={i} className="whitespace-pre-wrap">
                          {line.replace(/\*\*(.+?)\*\*/g, "$1")}
                        </p>
                      )
                    )}
                  </div>
                );
              })}

            {layout.nodes
              .filter((n) => !n.sticky)
              .map((n, idx) => {
              const Icon = iconFor(n.type);
              const st = status[n.name] ?? "idle";
              const isTrigger = triggerSet.has(n.name);
              const ring =
                st === "running"
                  ? "ring-2 ring-amber-400"
                  : st === "success"
                    ? "ring-2 ring-emerald-400"
                    : "ring-1 ring-border";
              const isTerminal = layout.terminals.has(n.name);
              const off = offsetOf(n.name);
              const ex = n.x + off.dx;
              const ey = n.y + off.dy;
              return (
                <div key={`${n.name}-${idx}`}>
                  {isTrigger && (
                    <Zap
                      className="absolute h-4 w-4 text-accent"
                      style={{ left: ex - 22, top: ey + NODE / 2 - 8 }}
                      fill="currentColor"
                    />
                  )}
                  <div
                    onPointerDown={(e) => startNodeDrag(e, n.name)}
                    style={{ left: ex, top: ey, width: NODE, height: NODE }}
                    className={`absolute grid cursor-grab touch-none select-none place-items-center bg-card text-foreground shadow-md active:cursor-grabbing ${ring} ${
                      isTrigger ? "rounded-2xl rounded-l-[2.25rem]" : "rounded-2xl"
                    }`}
                  >
                    {st === "running" ? (
                      <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
                    ) : (
                      <Icon className="h-7 w-7 text-muted-foreground" />
                    )}
                    <span
                      aria-hidden="true"
                      className="absolute -right-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-border bg-background"
                    />
                  </div>
                  <span
                    style={{ left: ex - 22, top: ey + NODE + 10, width: NODE + 44 }}
                    className="pointer-events-none absolute text-center text-xs leading-tight text-muted-foreground font-body"
                  >
                    {n.name}
                  </span>
                  {isTerminal && (
                    <button
                      style={{ left: ex + NODE + 36, top: ey + NODE / 2 - 12 }}
                      className="absolute grid h-6 w-6 place-items-center rounded-md border border-dashed border-border text-muted-foreground transition-colors hover:border-muted-foreground hover:text-muted-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        </div>

        {/* Scrim so canvas content fades beneath the floating controls */}
        {wf && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-28 bg-gradient-to-t from-background via-background/85 to-transparent" />
        )}

        {/* Zoom controls bottom-left */}
        {wf && (
          <div className="absolute bottom-4 left-4 z-30 flex items-center gap-1">
            <button
              onClick={() => setZoom(1)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted">
              <Wand2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Execute button center-bottom */}
        {wf && (
          <button
            onClick={run}
            disabled={running}
            className="absolute bottom-5 left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-lg transition-opacity hover:opacity-90 disabled:opacity-60 font-body"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {running ? "Executing…" : "Execute workflow"}
          </button>
        )}
      </div>

      {/* Logs panel */}
      <div className="h-48 shrink-0 border-t border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <span className="text-sm font-medium text-muted-foreground font-body">Logs</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="h-[calc(12rem-2.6rem)] overflow-y-auto px-4 py-3">
          {logs.length === 0 ? (
            <div className="grid h-full place-items-center text-center text-sm text-muted-foreground font-body">
              Nothing to display yet. Execute the workflow to see execution logs.
            </div>
          ) : (
            <div className="flex flex-col gap-1 font-mono text-xs">
              {logs.map((l, i) => (
                <span
                  key={i}
                  className={l.tone === "ok" ? "text-emerald-600" : "text-muted-foreground"}
                >
                  {l.text}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        onChange={onUpload}
        className="hidden"
      />
    </div>
  );
}
