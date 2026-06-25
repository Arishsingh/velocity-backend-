"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
  Move,
  Copy,
  Check,
  Trash2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { getSupabase } from "@/lib/supabase";

// Attaches the Supabase access token so /api/conversations can identify the user.
async function authFetch(path: string): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { headers });
}

// Pull the most recent workflow JSON out of a conversation's assistant messages.
function extractWorkflowJson(
  messages: { role: string; content: string }[],
): string | null {
  const fence = /```(?:\w*)\n?([\s\S]*?)```/g;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    let match: RegExpExecArray | null;
    let found: string | null = null;
    fence.lastIndex = 0;
    while ((match = fence.exec(m.content))) {
      const code = match[1].trim();
      if (/^[[{]/.test(code)) found = code;
    }
    if (found) return found;
  }
  return null;
}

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

const ZOOM_MIN = 0.4;
const ZOOM_MAX = 1.6;
const clampZoom = (z: number) =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +z.toFixed(3)));

export default function ExecutionsPage() {
  const [wf, setWf] = useState<Workflow | null>(null);
  const [hydrated, setHydrated] = useState(false);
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

  const scrollRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  const pendingZoom = useRef<{
    contentX: number;
    contentY: number;
    cx: number;
    cy: number;
  } | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Zoom to `next`, keeping the content point under (cx, cy) — measured from the
  // scroll viewport's top-left — fixed in place. The scroll position is corrected
  // in the layout effect below, once the new scale has been applied to the DOM.
  function zoomTo(next: number, cx: number, cy: number) {
    const el = scrollRef.current;
    if (el) {
      const z = zoomRef.current;
      pendingZoom.current = {
        contentX: (el.scrollLeft + cx) / z,
        contentY: (el.scrollTop + cy) / z,
        cx,
        cy,
      };
    }
    setZoom(clampZoom(next));
  }

  // Zoom anchored on the viewport center — used by the +/−/reset buttons.
  function zoomFromCenter(next: number) {
    const el = scrollRef.current;
    if (!el) {
      setZoom(clampZoom(next));
      return;
    }
    zoomTo(next, el.clientWidth / 2, el.clientHeight / 2);
  }

  // Ctrl/⌘ + wheel and trackpad pinch (which reports ctrlKey) zoom toward the
  // pointer; a plain wheel keeps panning via native scroll. Attached natively so
  // we can preventDefault the browser's page zoom — React's onWheel is passive.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el!.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const z = zoomRef.current;
      const next = clampZoom(z * Math.exp(-e.deltaY * 0.0015));
      if (next === z) return;
      pendingZoom.current = {
        contentX: (el!.scrollLeft + cx) / z,
        contentY: (el!.scrollTop + cy) / z,
        cx,
        cy,
      };
      setZoom(next);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // After a zoom change, shift the scroll position so the anchored content point
  // stays under the cursor (runs before paint to avoid a visible jump).
  useLayoutEffect(() => {
    const p = pendingZoom.current;
    const el = scrollRef.current;
    if (!p || !el) return;
    el.scrollLeft = p.contentX * zoom - p.cx;
    el.scrollTop = p.contentY * zoom - p.cy;
    pendingZoom.current = null;
  }, [zoom]);

  // Dragging the canvas either pans the view (left/right and up/down) or, in
  // "move workflow" mode, relocates every node together so the whole workflow
  // moves from one place to another. Node drags call stopPropagation so grabbing
  // a single node never starts one of these — except in move mode, where
  // startNodeDrag bows out so the drag moves the whole workflow instead.
  const [moveMode, setMoveMode] = useState(false);
  const [panning, setPanning] = useState(false);
  const panRef = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    pointerId: number;
  } | null>(null);
  const moveAllRef = useRef<{
    startX: number;
    startY: number;
    base: Record<string, { dx: number; dy: number }>;
    pointerId: number;
  } | null>(null);

  function startPan(e: React.PointerEvent) {
    const el = scrollRef.current;
    if (e.button !== 0 || !wf || !el) return;
    el.setPointerCapture?.(e.pointerId);
    setPanning(true);
    if (moveMode) {
      const base: Record<string, { dx: number; dy: number }> = {};
      wf.nodes.forEach((n) => {
        base[n.name] = offsetOf(n.name);
      });
      moveAllRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        base,
        pointerId: e.pointerId,
      };
    } else {
      panRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        pointerId: e.pointerId,
      };
    }
  }

  function onPan(e: React.PointerEvent) {
    const el = scrollRef.current;
    if (!el) return;
    const m = moveAllRef.current;
    if (m) {
      const dx = (e.clientX - m.startX) / zoom;
      const dy = (e.clientY - m.startY) / zoom;
      const next: Record<string, { dx: number; dy: number }> = {};
      for (const name in m.base) {
        next[name] = { dx: m.base[name].dx + dx, dy: m.base[name].dy + dy };
      }
      setOffsets(next);
      return;
    }
    const p = panRef.current;
    if (!p) return;
    el.scrollLeft = p.scrollLeft - (e.clientX - p.startX);
    el.scrollTop = p.scrollTop - (e.clientY - p.startY);
  }

  function endPan() {
    const el = scrollRef.current;
    const id = panRef.current?.pointerId ?? moveAllRef.current?.pointerId;
    if (el && id != null) el.releasePointerCapture?.(id);
    panRef.current = null;
    moveAllRef.current = null;
    setPanning(false);
  }

  // Copy the whole workflow JSON to the clipboard (paste straight into n8n).
  const [copied, setCopied] = useState(false);
  async function copyWorkflow() {
    if (!wf) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(wf, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable (e.g. insecure context) — silently ignore
    }
  }

  // Clear the canvas back to the empty drop state and forget the stored
  // workflow so it doesn't auto-restore on the next visit.
  function clearWorkflow() {
    setWf(null);
    setStatus({});
    setLogs([]);
    setOffsets({});
    setParseError("");
    setMoveMode(false);
    setZoom(1);
    try {
      localStorage.removeItem("velocity_editor_workflow");
    } catch {
      // storage unavailable — nothing to clear
    }
  }

  // Download the workflow JSON to disk.
  function saveWorkflow() {
    if (!wf) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(wf, null, 2)], { type: "application/json" })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${wf.name ?? "workflow"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Native share sheet when available, otherwise copy the JSON to the clipboard.
  async function shareWorkflow() {
    if (!wf) return;
    const text = JSON.stringify(wf, null, 2);
    try {
      if (navigator.share) {
        await navigator.share({ title: wf.name ?? "Workflow", text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      // share cancelled or unavailable — ignore
    }
  }

  const [tags, setTags] = useState<string[]>([]);
  function addTag() {
    const t = window.prompt("Add a tag")?.trim();
    if (t) setTags((prev) => (prev.includes(t) ? prev : [...prev, t]));
  }

  function startNodeDrag(e: React.PointerEvent, name: string) {
    if (moveMode) return; // let the drag bubble up and move the whole workflow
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

  // On mount: load a freshly opened workflow (one-shot handoff), else restore
  // the workflow that was on the canvas before navigating away. A brand-new
  // visit with nothing loaded stays empty. The ref guard makes this run once
  // (safe under React StrictMode's double-invoke).
  const editorLoadedRef = useRef(false);
  useEffect(() => {
    if (editorLoadedRef.current) return;
    editorLoadedRef.current = true;
    let raw: string | null = null;
    try {
      const handoff = localStorage.getItem("velocity_editor_workflow");
      if (handoff) {
        localStorage.removeItem("velocity_editor_workflow");
        raw = handoff;
      } else {
        raw = localStorage.getItem("velocity_canvas_workflow");
      }
    } catch {
      raw = null;
    }
    const stored = raw;
    setTimeout(() => {
      if (stored) loadWorkflow(stored);
      setHydrated(true);
    }, 0);
  }, []);

  // Persist whatever is on the canvas so it survives leaving the page.
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (wf) localStorage.setItem("velocity_canvas_workflow", JSON.stringify(wf));
      else localStorage.removeItem("velocity_canvas_workflow");
    } catch {
      // ignore storage errors
    }
  }, [wf, hydrated]);

  function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) file.text().then(loadWorkflow);
  }
  // Load a workflow dragged from the "My workflows" bell onto the canvas.
  async function loadFromConversation(id: string) {
    try {
      const res = await authFetch(`/api/conversations/${id}`);
      const json = await res.json();
      if (!res.ok) {
        setParseError(json.error ?? "Could not load that workflow.");
        return;
      }
      const code = extractWorkflowJson(json.messages ?? []);
      if (code) loadWorkflow(code);
      else setParseError("That workflow has no JSON yet.");
    } catch {
      setParseError("Network error loading the workflow.");
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const convId = e.dataTransfer.getData("application/x-velocity-conversation");
    if (convId) {
      void loadFromConversation(convId);
      return;
    }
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
          {tags.map((t) => (
            <span
              key={t}
              className="ml-1 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-foreground"
            >
              {t}
              <button
                onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                className="text-muted-foreground transition-colors hover:text-foreground"
                aria-label={`Remove ${t}`}
              >
                ×
              </button>
            </span>
          ))}
          <button
            onClick={addTag}
            className="ml-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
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
          {wf && (
            <button
              onClick={copyWorkflow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-card font-body"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
          )}
          {wf && (
            <button
              onClick={clearWorkflow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 font-body"
            >
              <Trash2 className="h-4 w-4" />
              Clear
            </button>
          )}
          {wf && (
            <button
              onClick={shareWorkflow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-card font-body"
            >
              <Share2 className="h-4 w-4" />
              Share
            </button>
          )}
          <button
            onClick={saveWorkflow}
            disabled={!wf}
            className="rounded-lg bg-white px-4 py-1.5 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-50 font-body"
          >
            Save
          </button>
        </div>
      </header>

      {/* Canvas — controls live OUTSIDE the scroll area so they stay pinned */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={scrollRef}
          onPointerDown={startPan}
          onPointerMove={onPan}
          onPointerUp={endPan}
          onPointerLeave={endPan}
          className={`absolute inset-0 overflow-auto bg-[radial-gradient(circle,theme(colors.border)_1px,transparent_1px)] [background-size:24px_24px] ${
            wf
              ? panning
                ? "cursor-grabbing"
                : moveMode
                  ? "cursor-move"
                  : "cursor-grab"
              : ""
          }`}
        >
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
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-medium text-black transition-opacity hover:opacity-90 font-body"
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
              // Only render notes that actually have text — skip empty
              // frame-style stickies entirely so they don't show as blank cards.
              .filter((n) => n.sticky && (n.parameters?.content ?? "").trim() !== "")
              .map((n, idx) => {
                const off = offsetOf(n.name);
                // Trim the blank lines n8n authors often pad notes with so the
                // text isn't pushed out of view and looks "empty".
                const text = (n.parameters?.content ?? "").replace(/^\s+|\s+$/g, "");
                const clean = (s: string) =>
                  s.replace(/\[(.+?)\]\((.+?)\)/g, "$1").replace(/\*\*(.+?)\*\*/g, "$1");
                const lines = text.split("\n");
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
                    className="absolute z-0 cursor-grab touch-none select-none overflow-hidden rounded-xl border border-black/10 p-3 text-[0.7rem] leading-snug text-neutral-800 shadow-sm active:cursor-grabbing font-body"
                  >
                    {lines.map((line, i) =>
                      line.startsWith("## ") || line.startsWith("# ") ? (
                        <p key={i} className="mb-1 text-sm font-semibold">
                          {clean(line.replace(/^#+\s*/, ""))}
                        </p>
                      ) : (
                        <p key={i} className="whitespace-pre-wrap">
                          {clean(line)}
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
                    <Link
                      href="/dashboard/workflows"
                      title="Add a step in the builder"
                      style={{ left: ex + NODE + 36, top: ey + NODE / 2 - 12 }}
                      className="absolute grid h-6 w-6 place-items-center rounded-md border border-dashed border-border text-muted-foreground transition-colors hover:border-muted-foreground hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Link>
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
              onClick={() => setMoveMode((m) => !m)}
              title={moveMode ? "Move workflow: on" : "Move whole workflow"}
              aria-pressed={moveMode}
              className={`grid h-9 w-9 place-items-center rounded-lg border transition-colors ${
                moveMode
                  ? "border-accent bg-accent text-white"
                  : "border-border bg-card text-muted-foreground hover:bg-muted"
              }`}
            >
              <Move className="h-4 w-4" />
            </button>
            <button
              onClick={() => zoomFromCenter(1)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => zoomFromCenter(zoom + 0.1)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              onClick={() => zoomFromCenter(zoom - 0.1)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                setOffsets({});
                zoomFromCenter(1);
              }}
              title="Tidy up — reset node positions"
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
            >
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
