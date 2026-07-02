// Module-level Monitoring (workflow analysis) store.
//
// The "Analyze workflow" request used to run inside the Monitoring page
// component, so navigating away unmounted it and discarded the result. This
// store hoists the request out of React: the fetch runs here and keeps going
// regardless of which component is mounted, and the page subscribes via
// useSyncExternalStore. Navigate away mid-analysis and the result is still
// captured; come back and it's there.

import { anthropicKeyHeader } from "@/lib/aiKey";

export type Severity = "error" | "warning";
export type Status = "error" | "warning" | "healthy";

export type Issue = {
  node?: string | null;
  nodeType?: string | null;
  severity?: Severity;
  cause?: string;
  fix?: string;
  patch?: string | null;
};

export type Analysis = {
  status?: Status;
  summary?: string;
  issues?: Issue[];
};

export type AnalysisState = {
  workflow: string;
  loading: boolean;
  error: string;
  analysis: Analysis | null;
};

// Deliberately NOT persisted to storage: monitoring should start empty on a
// fresh page load. The module-level state below only spans client-side
// navigation within one session.
let state: AnalysisState = { workflow: "", loading: false, error: "", analysis: null };
const listeners = new Set<() => void>();
// Monotonic id so a superseded (or cleared) request can't overwrite a newer one.
let activeRequest = 0;

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<AnalysisState>) {
  state = { ...state, ...patch };
  emit();
}

export function subscribeAnalysis(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAnalysisSnapshot(): AnalysisState {
  return state;
}

const serverState: AnalysisState = {
  workflow: "",
  loading: false,
  error: "",
  analysis: null,
};
export function getAnalysisServerSnapshot(): AnalysisState {
  return serverState;
}

export function setWorkflow(workflow: string) {
  setState({ workflow });
}

export function setAnalysisError(error: string) {
  setState({ error });
}

export function clearAnalysis() {
  activeRequest += 1; // detach any in-flight request from the store
  state = { workflow: "", loading: false, error: "", analysis: null };
  emit();
}

export async function startAnalysis() {
  const workflow = state.workflow.trim();
  if (!workflow || state.loading) return;
  const requestId = ++activeRequest;
  setState({ loading: true, error: "", analysis: null });
  try {
    const res = await fetch("/api/analyze-workflow", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...anthropicKeyHeader() },
      body: JSON.stringify({ workflow: state.workflow }),
    });
    const json = await res.json();
    if (requestId !== activeRequest) return; // superseded or cleared
    if (!res.ok) setState({ loading: false, error: json.error ?? "Analysis failed." });
    else setState({ loading: false, error: "", analysis: json });
  } catch {
    if (requestId !== activeRequest) return;
    setState({ loading: false, error: "Network error. Try again." });
  }
}
