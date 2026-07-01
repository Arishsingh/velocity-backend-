// Module-level Monitoring (workflow analysis) store.
//
// The "Analyze workflow" request used to run inside the Monitoring page
// component, so navigating away unmounted it and discarded the result. This
// store hoists the request out of React: the fetch runs here and keeps going
// regardless of which component is mounted, and the page subscribes via
// useSyncExternalStore. Navigate away mid-analysis and the result is still
// captured; come back and it's there.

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

const STORAGE_WF = "velocity_monitoring_workflow";
const STORAGE_ANALYSIS = "velocity_monitoring_analysis";

// A parse/shape failure is a transient error we don't want to persist across
// reloads (re-running usually succeeds).
export function isTransientAnalysisFailure(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const summary = (value as { summary?: unknown }).summary;
  if (typeof summary !== "string") return false;
  return (
    summary.includes("Couldn't parse the analysis response") ||
    summary.includes("The analysis returned an unexpected shape")
  );
}

let state: AnalysisState = { workflow: "", loading: false, error: "", analysis: null };
const listeners = new Set<() => void>();
let hydrated = false;
// Monotonic id so a superseded (or cleared) request can't overwrite a newer one.
let activeRequest = 0;

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<AnalysisState>) {
  state = { ...state, ...patch };
  emit();
}

function persist() {
  try {
    if (state.workflow) localStorage.setItem(STORAGE_WF, state.workflow);
    else localStorage.removeItem(STORAGE_WF);

    if (state.analysis && !isTransientAnalysisFailure(state.analysis)) {
      localStorage.setItem(STORAGE_ANALYSIS, JSON.stringify(state.analysis));
    } else {
      localStorage.removeItem(STORAGE_ANALYSIS);
    }
  } catch {
    // ignore storage errors
  }
}

// Restore a saved session. Idempotent; safe to call from every mount.
export function hydrateAnalysisStore() {
  if (hydrated) return;
  hydrated = true;
  try {
    const savedWf = localStorage.getItem(STORAGE_WF);
    const savedAnalysisRaw = localStorage.getItem(STORAGE_ANALYSIS);
    let savedAnalysis: Analysis | null = null;
    if (savedAnalysisRaw) {
      const parsed = JSON.parse(savedAnalysisRaw) as Analysis;
      if (!isTransientAnalysisFailure(parsed)) savedAnalysis = parsed;
      else localStorage.removeItem(STORAGE_ANALYSIS);
    }
    state = {
      ...state,
      workflow: savedWf ?? state.workflow,
      analysis: savedAnalysis ?? state.analysis,
    };
    emit();
  } catch {
    // ignore storage / parse errors
  }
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
  if (hydrated) persist();
}

export function setAnalysisError(error: string) {
  setState({ error });
}

export function clearAnalysis() {
  activeRequest += 1; // detach any in-flight request from the store
  state = { workflow: "", loading: false, error: "", analysis: null };
  emit();
  persist();
}

export async function startAnalysis() {
  const workflow = state.workflow.trim();
  if (!workflow || state.loading) return;
  const requestId = ++activeRequest;
  setState({ loading: true, error: "", analysis: null });
  try {
    const res = await fetch("/api/analyze-workflow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workflow: state.workflow }),
    });
    const json = await res.json();
    if (requestId !== activeRequest) return; // superseded or cleared
    if (!res.ok) setState({ loading: false, error: json.error ?? "Analysis failed." });
    else setState({ loading: false, error: "", analysis: json });
  } catch {
    if (requestId !== activeRequest) return;
    setState({ loading: false, error: "Network error. Try again." });
  } finally {
    if (requestId === activeRequest) persist();
  }
}
