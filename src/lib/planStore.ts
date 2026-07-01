// Module-level planner store.
//
// The Workflow Planner request used to run inside the AI Assistant page
// component, so navigating to another route unmounted it and discarded the
// in-flight result. This store hoists the request out of React: the fetch
// lives here and keeps running regardless of which component is mounted, and
// the page subscribes via useSyncExternalStore. Navigate away mid-plan and the
// result is still captured; come back and it's there.

export type PlanApproach = {
  name?: string;
  bestFor?: string;
  steps?: string[];
  tradeoffs?: string;
  buildPrompt?: string;
};

export type PlanResult = {
  summary?: string;
  approaches?: PlanApproach[];
  videoQueries?: string[];
  docTopics?: { title?: string; query?: string }[];
};

export type PlanState = {
  idea: string;
  loading: boolean;
  error: string;
  plan: PlanResult | null;
};

// Persist input + result so they also survive a full page reload.
const STORAGE_IDEA = "velocity_planner_idea";
const STORAGE_PLAN = "velocity_planner_result";

let state: PlanState = { idea: "", loading: false, error: "", plan: null };
const listeners = new Set<() => void>();
let hydrated = false;
// Monotonic id so a superseded (or cleared) request can't overwrite a newer
// one when it eventually resolves.
let activeRequest = 0;

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<PlanState>) {
  state = { ...state, ...patch };
  emit();
}

function persist() {
  try {
    if (state.idea) localStorage.setItem(STORAGE_IDEA, state.idea);
    else localStorage.removeItem(STORAGE_IDEA);
    if (state.plan) localStorage.setItem(STORAGE_PLAN, JSON.stringify(state.plan));
    else localStorage.removeItem(STORAGE_PLAN);
  } catch {
    // ignore storage errors
  }
}

// Restore a saved session. Idempotent; safe to call from every mount.
export function hydratePlanStore() {
  if (hydrated) return;
  hydrated = true;
  try {
    const savedIdea = localStorage.getItem(STORAGE_IDEA);
    const savedPlan = localStorage.getItem(STORAGE_PLAN);
    state = {
      ...state,
      idea: savedIdea ?? state.idea,
      plan: savedPlan ? (JSON.parse(savedPlan) as PlanResult) : state.plan,
    };
    emit();
  } catch {
    // ignore storage / parse errors
  }
}

export function subscribePlan(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPlanSnapshot(): PlanState {
  return state;
}

// Stable server snapshot to avoid an SSR/hydration mismatch.
const serverState: PlanState = { idea: "", loading: false, error: "", plan: null };
export function getPlanServerSnapshot(): PlanState {
  return serverState;
}

export function setIdea(idea: string) {
  setState({ idea });
  if (hydrated) persist();
}

export function clearPlan() {
  activeRequest += 1; // detach any in-flight request from the store
  state = { idea: "", loading: false, error: "", plan: null };
  emit();
  persist();
}

export async function startPlan() {
  const idea = state.idea.trim();
  if (!idea || state.loading) return;
  const requestId = ++activeRequest;
  setState({ loading: true, error: "", plan: null });
  persist();
  try {
    const res = await fetch("/api/plan-workflow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: idea }),
    });
    const json = await res.json();
    if (requestId !== activeRequest) return; // superseded or cleared
    if (!res.ok) setState({ loading: false, error: json.error ?? "Planning failed." });
    else setState({ loading: false, error: "", plan: json });
  } catch {
    if (requestId !== activeRequest) return;
    setState({ loading: false, error: "Network error. Try again." });
  } finally {
    if (requestId === activeRequest) persist();
  }
}
