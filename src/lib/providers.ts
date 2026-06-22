// Single source of truth for connectable services and OAuth providers.
// Pure config (no I/O) — imported by both server routes and the Connections page.

export type ServiceKind = "oauth" | "api_key" | "connection_string" | "none";
export type OAuthProvider = "google" | "slack" | "github";

export type ServiceDef = {
  id: string;
  name: string;
  category: string;
  kind: ServiceKind;
  oauthProvider?: OAuthProvider;
  scopes?: string[];
  secretLabel?: string;
  guide: string;
};

export const SERVICES: ServiceDef[] = [
  {
    id: "gmail",
    name: "Gmail",
    category: "Email",
    kind: "oauth",
    oauthProvider: "google",
    scopes: ["https://www.googleapis.com/auth/gmail.modify"],
    guide: "Connect with Google to let workflows read and send email.",
  },
  {
    id: "google_sheets",
    name: "Google Sheets",
    category: "Spreadsheets",
    kind: "oauth",
    oauthProvider: "google",
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    guide: "Connect with Google to read and write spreadsheets.",
  },
  {
    id: "slack",
    name: "Slack",
    category: "Chat",
    kind: "oauth",
    oauthProvider: "slack",
    scopes: ["chat:write", "channels:read"],
    guide: "Authorize the Velocity app in your Slack workspace.",
  },
  {
    id: "github",
    name: "GitHub",
    category: "Dev",
    kind: "oauth",
    oauthProvider: "github",
    scopes: ["repo"],
    guide: "Authorize Velocity and choose the repos to expose.",
  },
  {
    id: "notion",
    name: "Notion",
    category: "Docs",
    kind: "api_key",
    secretLabel: "Internal integration secret",
    guide: "Create an internal integration in Notion and paste its secret.",
  },
  {
    id: "stripe",
    name: "Stripe",
    category: "Payments",
    kind: "api_key",
    secretLabel: "Secret API key (sk_…)",
    guide: "Copy a restricted API key from the Stripe dashboard.",
  },
  {
    id: "postgres",
    name: "Postgres",
    category: "Database",
    kind: "connection_string",
    secretLabel: "Connection string (postgres://…)",
    guide: "Paste a read-only connection string.",
  },
  {
    id: "http",
    name: "HTTP / Webhook",
    category: "Generic",
    kind: "none",
    guide: "No credential needed — point a webhook at your flow.",
  },
];

export type OAuthProviderDef = {
  authorizeUrl: string;
  tokenUrl: string;
  extra?: Record<string, string>;
};

export const OAUTH_PROVIDERS: Record<OAuthProvider, OAuthProviderDef> = {
  google: {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    extra: { access_type: "offline", prompt: "consent" },
  },
  slack: {
    authorizeUrl: "https://slack.com/oauth/v2/authorize",
    tokenUrl: "https://slack.com/api/oauth.v2.access",
  },
  github: {
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
  },
};

export function getService(id: string): ServiceDef | undefined {
  return SERVICES.find((s) => s.id === id);
}

export function oauthProviderFor(serviceId: string): OAuthProvider | undefined {
  return getService(serviceId)?.oauthProvider;
}
