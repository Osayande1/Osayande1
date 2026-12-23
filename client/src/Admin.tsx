import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { StatusPill } from "./ProjectRecord";
import { BillingRegister, PermissionMatrix } from "./AdminOps";
import { AcceptancePanel, DeploymentPanel, MonitoringPanel, SecurityPanel } from "./AdminProduction";
import { LaunchRequests } from "./LaunchRequests";

type Admin = ApiResponse<typeof api, "getAdmin">;
type AccessUser = Admin["users"][number];

/**
 * Roles are defined by what they may do, not by a job title. Accounts are
 * real: anyone can sign up and gets their own workspace, separated on the
 * server. This register tracks who has joined and who is staged for team
 * roles inside shared projects, which are still being built.
 */
const ROLES: { name: string; can: string[]; cannot: string }[] = [
  { name: "Owner", can: ["Everything, including billing, export and deletion", "Approve on the record", "Manage roles and integrations"], cannot: "—" },
  { name: "Organisation admin", can: ["Users, roles and project access", "Audit log and data export", "Integrations"], cannot: "Transfer ownership or delete the organisation" },
  { name: "Project lead", can: ["Run assigned projects end to end", "Issue revisions, request and record approvals", "Invite the project team"], cannot: "See projects they aren't on, or change billing" },
  { name: "Architect / engineer", can: ["Author in their divisions", "Raise and resolve coordination issues", "Review AI answers in their discipline"], cannot: "Approve their own work where a second pair of eyes is required" },
  { name: "Quantity surveyor / contractor", can: ["BOQ, programme, procurement and site records", "Quotations and variations"], cannot: "Alter issued design revisions" },
  { name: "Client / investor", can: ["Progress, costs they've been shown, reports", "Decide approvals addressed to them"], cannot: "See internal rates, other clients, or draft work" },
  { name: "Supplier", can: ["Their own catalogue and quotations"], cannot: "See project internals or rival quotations" },
  { name: "Viewer", can: ["Read what's shared with them"], cannot: "Change anything" },
];

const INTEGRATIONS: { key: string; name: string; what: string; note: string }[] = [
  { key: "ifc", name: "IFC4 + BCF 3.0 (open BIM)", what: "The Phase-1 interoperability milestone", note: "IFC4 export with extruded solids for walls and placed elements, and import of the same subset, work today. Federated models becoming real elements in the grid, and native Revit/Archicad links, are still the milestone." },
  { key: "bcf", name: "BCF coordination topics", what: "Issues that travel between tools", note: "Packaged BCF 3.0 export (.bcf with a viewpoint file per topic) and import work today. Snapshots are not written yet." },
  { key: "saf", name: "Structural analysis (SAF / IFC)", what: "SCIA, Tekla, Bentley analysis", note: "A preliminary in-app frame solver runs today and saves its runs as calculation sheets. SAF/IFC exchange is not built — analysis carries professional liability, so ARCHSPHERE exchanges with it and keeps the topics and approvals." },
  { key: "procore", name: "Procore / ProjectSight", what: "Construction platforms contractors live in", note: "Our RFI-to-change chain works standalone; sync where a pilot contractor insists." },
  { key: "trimble-connect", name: "Trimble Connect", what: "Coordination, Tekla and field layout", note: "The Trimble integration that matters, after IFC4." },
  { key: "dwg-dxf", name: "DWG / DXF", what: "2D drawing import and export", note: "DXF plan export works today as the CAD handoff. DWG licensing and fidelity need checking before any promise." },
  { key: "revit", name: "Autodesk Revit & AutoCAD", what: "BIM and CAD workflows, cloud collaboration", note: "Depends on Autodesk APIs and commercial terms." },
  { key: "archicad", name: "Graphisoft Archicad", what: "Architectural BIM and documentation", note: "Likely via IFC first, native later if pilots ask for it." },
  { key: "sketchup-rhino", name: "SketchUp & Rhino", what: "Concept modelling and parametric design", note: "Where many concepts actually start." },
  { key: "gis", name: "GIS & geospatial (Esri and peers)", what: "Boundaries, terrain, climate, flood and planning layers", note: "OpenStreetMap place, nearby features and map tiles are live now. Authoritative zoning, cadastral and flood layers still need the authority's data — the Site panel names the exact source for each. Coverage varies enormously by country." },
  { key: "rendering", name: "Rendering & real-time 3D", what: "V-Ray, Corona, Unreal Engine presentations", note: "Shaded rendering with real sun and shadows runs in-app now, and the model exports as OBJ for Blender Cycles. No path-traced render engine or licence is connected." },
  { key: "construction", name: "Construction management", what: "Procore, Trimble and site workflows", note: "Integrate where contractors already live, rather than rebuilding field tools." },
  { key: "accounting", name: "Accounting & procurement", what: "Invoicing, payments, purchase orders", note: "Follows the commercial model, once packaging is validated." },
  { key: "api", name: "ARCHSPHERE API", what: "Documented API and a developer ecosystem", note: "Export already works today; a public API needs identity and permissions first." },
];

const INT_STATUS: Record<string, string> = {
  not_started: "Not started", evaluating: "Evaluating", planned: "Planned", manual_exchange: "Manual file exchange",
};

const SECTIONS = [
  ["users", "Users & roles"], ["permissions", "Permissions"], ["billing", "Billing"],
  ["integrations", "Integrations"], ["health", "Health & performance"],
  ["security", "Security checklist"], ["acceptance", "Acceptance report"],
  ["deployment", "Deployment"], ["audit", "Audit log"], ["data", "Data & security"],
] as const;

export function AdminPage({ onOpenProject, onRoadmap }: {
  onOpenProject: (id: number) => void; onRoadmap: () => void;
}) {
  const [section, setSection] = useState<string>("users");
  const admin = useQuery({ queryKey: ["admin"], queryFn: () => api.getAdmin({}) });
  const d = admin.data;

  return (
    <div className="mx-auto max-w-6xl px-5 pb-20 pt-8">
      <p className="text-xs font-semibold text-[var(--bronze)]">Administration</p>
      <h1 className="mt-2 page-title">Who may do what, and proof of what happened</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
        Role-based permissions, audit logs, version history and data ownership aren't features to
        add later — they're the reason a practice would trust ARCHSPHERE with a live project.
        Here's exactly where each one stands.
      </p>

      {admin.isPending && <p className="mt-8 text-[var(--dim)]">Reading administration…</p>}
      {admin.isError && <p className="mt-8 text-[var(--danger)]">Administration couldn't load. Refresh and try again.</p>}
      {d && (
        <>
          <div className="mt-6">
            <Stats items={[
              ["Signed-up accounts", String(d.accounts.length), d.accounts.length ? "Each with their own workspace" : "Nobody has signed up yet"],
              ["In the register", String(d.users.length), d.users.length ? "Joined or staged for team roles" : "Nobody staged yet"],
              ["Audit entries", String(d.audit.length), "Newest first, below"],
              ["Launch requests", String(d.counts.accessRequests), d.counts.newAccessRequests ? `${d.counts.newAccessRequests} new in Users & roles` : "From the public page"],
            ]} />
          </div>

          <nav className="mt-7 flex flex-wrap gap-1.5" aria-label="Administration sections">
            {SECTIONS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}
                className={`min-h-10 rounded-full px-4 text-sm font-semibold ${
                  section === id ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] bg-[var(--surface)]"
                }`}>
                {label}
              </button>
            ))}
          </nav>

          <div className="mt-6">
            {section === "users" && <div className="space-y-6"><AuthProviderSetupPanel /><Users d={d} /><LaunchRequests /><PasswordResets /><MfaAdminPanel /><EmailVerificationAdminPanel /></div>}
            {section === "permissions" && <div className="space-y-6"><PermissionMatrix /><Permissions /></div>}
            {section === "billing" && <div className="space-y-6"><BillingRegister /><Billing d={d} onRoadmap={onRoadmap} /></div>}
            {section === "integrations" && <Integrations d={d} />}
            {section === "health" && <MonitoringPanel />}
            {section === "security" && <SecurityPanel />}
            {section === "acceptance" && <AcceptancePanel />}
            {section === "deployment" && <DeploymentPanel />}
            {section === "audit" && <Audit d={d} onOpenProject={onOpenProject} />}
            {section === "data" && <DataSecurity d={d} />}
          </div>
        </>
      )}
    </div>
  );
}

function Users({ d }: { d: Admin }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<AccessUser | "new" | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteAccessUser({ id }), onSettled: refresh });
  return (
    <Panel title="Accounts & access register"
      sub="Real accounts are open: anyone can sign up from the launch page and gets their own clean workspace, separated on the server from yours. The register below tracks who has joined, plus people you stage for team roles inside shared projects."
      action={editing === null ? <button type="button" onClick={() => setEditing("new")} className={primaryBtn}>Stage a user</button> : undefined}>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-[var(--surface-3)] px-4 py-3 text-[var(--text)]">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bronze)] font-mono text-[11px] font-bold text-[var(--on-bronze)]" aria-hidden>FO</span>
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-tight">Fatai Ogianalu</p>
          <p className="text-xs font-semibold text-[var(--bronze-bright)]">Founder · your workspace stays private to you</p>
        </div>
        <StatusPill label="Active" cls="bg-[color-mix(in_srgb,var(--success)_20%,transparent)] text-[var(--success)]" />
      </div>
      {d.accounts.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs font-semibold text-[var(--dim)]">
            Signed-up accounts · {d.accounts.length}
          </h3>
          <ul className="mt-2 space-y-2">
            {d.accounts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--success)_35%,transparent)] px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_15%,transparent)] font-mono text-[11px] font-bold text-[var(--success)]" aria-hidden>
                  {a.name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-bold leading-tight">{a.name}</span>
                  <span className="block break-words text-sm text-[var(--dim)]">
                    {a.email} · {a.profession}{a.organisation ? ` · ${a.organisation}` : ""}
                  </span>
                </span>
                <span className="text-xs text-[var(--dim)]">Joined <span className="code-label">{a.createdAt.slice(0, 10)}</span></span>
                <StatusPill label="Own workspace" cls="bg-[color-mix(in_srgb,var(--success)_20%,transparent)] text-[var(--success)]" />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            Their project contents stay theirs — this list shows who joined, never what they're
            working on.
          </p>
        </div>
      )}
      {editing !== null && (
        <UserForm existing={editing === "new" ? null : editing}
          onDone={() => { setEditing(null); refresh(); }} onCancel={() => setEditing(null)} />
      )}
      {d.users.length === 0 ? (
        <Empty title="Nobody in the register yet">
          When someone signs up in the app they appear here automatically. You can also stage a
          collaborator — an engineer, a quantity surveyor, a client — with the role they should
          hold when shared-project team access opens.
        </Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {d.users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg)] font-mono text-[11px] font-bold" aria-hidden>
                {u.name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-tight">{u.name}</p>
                <p className="break-words text-sm text-[var(--dim)]">{[u.email, u.organisation, u.notes].filter(Boolean).join(" · ") || "No email or organisation recorded"}</p>
              </div>
              <span className="text-xs font-bold capitalize text-[var(--accent)]">{u.role}</span>
              <StatusPill label={u.status} cls={u.status === "suspended" ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"} />
              <button type="button" onClick={() => setEditing(u)} className="min-h-9 px-2 text-[13px] font-bold text-[var(--accent)]">Edit</button>
              <DeleteBtn label={`Remove ${u.name} from the register`} onClick={() => remove.mutate(u.id)} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}


/**
 * Email, Google and Apple connection state, founder side. This reads
 * the live host configuration: connected/configured is true only when
 * the deployment secrets are present and usable. Secret values are
 * never shown. Until email is connected, founder-issued codes below
 * remain the fallback; Google/Apple buttons stay hidden until each
 * provider is configured.
 */
function AuthProviderSetupPanel() {
  const [testEmail, setTestEmail] = useState("");
  const [testResult, setTestResult] = useState("");
  const [testError, setTestError] = useState("");
  const setup = useQuery({
    queryKey: ["auth-provider-setup"],
    queryFn: () => api.getAuthProviderSetup({}),
  });
  const sendTest = useMutation({
    mutationFn: (email: string) => api.sendEmailDeliveryTest({ email }),
    onSuccess: (r) => { setTestError(""); setTestResult(r.message); },
    onError: (e) => { setTestResult(""); setTestError(errMsg(e, "Couldn't send the test email.")); },
  });
  const d = setup.data;
  const rows = d ? [
    {
      name: "Email — Resend first",
      ok: d.email.connected,
      status: d.email.connected
        ? `Connected through ${d.email.provider} from ${d.email.from}. Verification and reset codes email automatically.`
        : "Not connected — no verification or reset email is sent; founder-issued codes below are the fallback.",
      missing: d.email.missing,
      steps: d.email.steps,
    },
    {
      name: "Google sign-in",
      ok: d.google.configured,
      status: d.google.configured
        ? `Configured. Redirect URI: ${d.google.redirectUri}. The Google button shows on sign-up/sign-in.`
        : "Not configured — the Google button stays hidden.",
      missing: d.google.missing,
      steps: d.google.steps,
    },
    {
      name: "Apple sign-in",
      ok: d.apple.configured,
      status: d.apple.configured
        ? `Configured. Return URL: ${d.apple.redirectUri}. The Apple button shows on sign-up/sign-in.`
        : "Not configured — the Apple button stays hidden.",
      missing: d.apple.missing,
      steps: d.apple.steps,
    },
  ] : [];
  return (
    <Panel title="Email, Google & Apple sign-in — connection setup"
      sub="Connect email first (Resend), then Google, then Apple. Provider keys belong only in deployment secrets — never in chat, client code or the app database. This panel reads the live configuration and names exactly what is still missing.">
      {setup.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Reading provider configuration…</p>}
      {setup.isError && <p className="mt-4 text-sm text-[var(--danger-soft)]">Provider configuration couldn't be loaded.</p>}
      <div className="mt-4 space-y-3">
        {rows.map((row) => (
          <section key={row.name} className="rounded-xl border border-[var(--border)] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold">{row.name}</h3>
              <StatusPill label={row.ok ? "Connected" : "Not connected"}
                cls={row.ok
                  ? "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]"
                  : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"} />
            </div>
            <p className="mt-1.5 break-words text-sm leading-relaxed text-[var(--dim)]">{row.status}</p>
            {row.missing.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[var(--dim)]">
                {row.missing.map((m) => <li key={m} className="break-words">{m}</li>)}
              </ul>
            )}
            <details className="explain mt-1">
              <summary>Step-by-step setup</summary>
              <ol className="list-decimal space-y-1.5 pb-1 pl-5 text-sm leading-relaxed text-[var(--dim)]">
                {row.steps.map((step) => <li key={step} className="break-words">{step}</li>)}
              </ol>
            </details>
          </section>
        ))}
      </div>
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(testEmail.trim())) {
          setTestError("Enter an inbox you control for the delivery test."); return;
        }
        setTestError(""); setTestResult(""); sendTest.mutate(testEmail.trim());
      }}>
        <label className="min-w-0 flex-1">
          <span className="text-xs font-semibold text-[var(--dim)]">Send a real delivery test email to</span>
          <input aria-label="Email address for delivery test" type="email" value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)} placeholder="you@example.com"
            className={`${inputCls} mt-1.5`} {...FIELDS.sendEmailDeliveryTest.email} />
        </label>
        <button type="submit" disabled={sendTest.isPending || !d?.email.connected}
          className="min-h-11 rounded-md bg-[var(--bronze)] px-4 text-sm font-bold text-[var(--on-bronze)] disabled:opacity-60">
          {sendTest.isPending ? "Sending…" : "Send test email"}
        </button>
      </form>
      {!d?.email.connected && !setup.isPending && (
        <p className="mt-2 text-sm text-[var(--dim)]">The test button activates once email reports Connected above.</p>
      )}
      <ErrorLine error={testError} />
      {testResult && <p role="status" className="mt-2 text-sm font-semibold leading-relaxed text-[var(--success)]">{testResult}</p>}
    </Panel>
  );
}

/**
 * Password recovery, founder side. With email connected, requesting a
 * reset emails the code automatically and issuing here emails it too;
 * the code is still shown once as the hand-delivery fallback until
 * delivery is proven. Codes expire in 2 hours, work once, and issuing
 * a new one revokes earlier unused codes for that account.
 */
function PasswordResets() {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [issued, setIssued] = useState<{ code: string; email: string; expiresAt: string; emailed: boolean } | null>(null);
  const [error, setError] = useState("");
  const delivery = useQuery({
    queryKey: ["email-delivery-status"],
    queryFn: () => api.getEmailDeliveryStatus({}),
  });
  const resets = useQuery({
    queryKey: ["password-resets"],
    queryFn: () => api.getPasswordResetRequests({}),
  });
  const issue = useMutation({
    mutationFn: (target: string) => api.issuePasswordReset({ email: target }),
    onSuccess: (r) => {
      setError(""); setIssued(r);
      qc.invalidateQueries({ queryKey: ["password-resets"] });
    },
    onError: (e) => { setIssued(null); setError(errMsg(e, "Couldn't issue a reset code.")); },
  });
  const rows = resets.data?.requests ?? [];
  return (
    <Panel title={delivery.data?.connected ? "Password recovery — emailed codes, founder fallback" : "Password recovery — founder-issued codes"}
      sub={delivery.data?.connected
        ? `Email is connected through ${delivery.data.provider}: “Forgot your password?” emails a one-time reset code automatically. Issuing a code here emails it too, and still shows it once so you can pass it directly if the email does not arrive. Codes expire in 2 hours, work once, and issuing a new one cancels earlier unused codes.`
        : "No email provider is connected yet, so there is no automatic reset email. When a user taps “Forgot your password?” on the sign-in screen, their request appears here. Issue a one-time code and pass it to them directly (for example by phone or message); they enter it on the sign-in screen with a new password. Codes expire in 2 hours, work once, and issuing a new one cancels earlier unused codes."}>
      {resets.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Reading reset requests…</p>}
      {resets.isError && (
        <div className="mt-4" role="alert">
          <p className="text-sm font-semibold text-[var(--danger-soft)]">Couldn't load reset requests.</p>
          <button type="button" disabled={resets.isFetching} onClick={() => void resets.refetch()}
            className="mt-2 min-h-11 rounded-md bg-[var(--bronze)] px-5 text-sm font-bold text-[var(--on-bronze)] disabled:opacity-60">
            {resets.isFetching ? "Retrying…" : "Retry"}
          </button>
        </div>
      )}
      {resets.data && rows.length === 0 && (
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          No reset requests waiting and no live codes. A forgotten password is recoverable from here.
        </p>
      )}
      {rows.length > 0 && (
        <ul className="mt-4 space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-bold leading-tight">{r.email}</span>
                <span className="block text-sm text-[var(--dim)]">
                  {r.status === "requested"
                    ? `Requested ${r.createdAt.slice(0, 10)} — waiting for you to issue a code`
                    : `Code issued — expires ${r.expiresAt ? new Date(r.expiresAt).toLocaleString() : "soon"}`}
                </span>
              </span>
              <button type="button" disabled={issue.isPending} onClick={() => issue.mutate(r.email)}
                className="min-h-11 rounded-md bg-[var(--bronze)] px-4 text-sm font-bold text-[var(--on-bronze)] disabled:opacity-60">
                {r.status === "requested" ? "Issue reset code" : "Issue a fresh code"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
          setError("Enter the account email to issue a code for."); return;
        }
        setError(""); issue.mutate(email.trim());
      }}>
        <label className="min-w-0 flex-1">
          <span className="text-xs font-semibold text-[var(--dim)]">Issue a code for an account email</span>
          <input aria-label="Account email for reset code" type="email" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com"
            className={`${inputCls} mt-1.5`} {...FIELDS.issuePasswordReset.email} />
        </label>
        <button type="submit" disabled={issue.isPending}
          className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--bronze)_70%,transparent)] px-4 text-sm font-bold text-[var(--bronze-bright)] disabled:opacity-60">
          {issue.isPending ? "Issuing…" : "Issue code"}
        </button>
      </form>
      <ErrorLine error={error} />
      {issued && (
        <div className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,transparent)] px-4 py-3" role="status">
          <p className="text-sm font-bold">
            {issued.emailed
              ? `Reset code emailed to ${issued.email} — shown once here as the fallback if it does not arrive:`
              : `Reset code for ${issued.email} — shown once, pass it to the user directly:`}
          </p>
          <p className="mt-2 select-all break-all rounded-md bg-black/30 px-3 py-2 font-mono text-sm font-bold tracking-wider">{issued.code}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Expires {new Date(issued.expiresAt).toLocaleString()}. They enter it under
            “Forgot your password?” on the sign-in screen, with a new password.
          </p>
        </div>
      )}
    </Panel>
  );
}

/**
 * MFA, founder side: who has it on, who must enrol, recovery requests
 * waiting for a code, and the switch that marks an account MFA-required
 * (which signs that account out everywhere until they enrol).
 */
function MfaAdminPanel() {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [issued, setIssued] = useState<{ code: string; email: string; expiresAt: string } | null>(null);
  const [error, setError] = useState("");
  const overview = useQuery({
    queryKey: ["account-security-overview"],
    queryFn: () => api.getAccountSecurityOverview({}),
  });
  const recovery = useQuery({
    queryKey: ["mfa-recovery-requests"],
    queryFn: () => api.getMfaRecoveryRequests({}),
  });
  const issue = useMutation({
    mutationFn: (target: string) => api.issueMfaRecovery({ email: target }),
    onSuccess: (r) => {
      setError(""); setIssued(r);
      qc.invalidateQueries({ queryKey: ["mfa-recovery-requests"] });
    },
    onError: (e) => { setIssued(null); setError(errMsg(e, "Couldn't issue a recovery code.")); },
  });
  const setRequired = useMutation({
    mutationFn: (args: { email: string; required: boolean }) => api.setMfaRequired(args),
    onSuccess: () => {
      setError("");
      qc.invalidateQueries({ queryKey: ["account-security-overview"] });
    },
    onError: (e) => setError(errMsg(e, "Couldn't change the MFA requirement.")),
  });
  const accounts = overview.data?.accounts ?? [];
  const rows = recovery.data?.requests ?? [];
  return (
    <Panel title="Two-factor authentication — accounts & recovery"
      sub="TOTP authenticator-app codes (6 digits, 30-second steps) with single-use backup codes. MFA is required for accounts you mark required and for accounts holding an active admin grant on a shared project; optional for everyone else. The founder's owner workspace is verified by the platform, not by a password, so MFA applies to password accounts — your own account included, once you mark it required. Recovery: a user who lost their authenticator and their backup codes asks from the sign-in screen; you issue a one-time code here and pass it to them directly. Using it switches MFA off for that account and signs out every session.">
      {overview.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Reading account security…</p>}
      {overview.isError && <p className="mt-4 text-sm text-[var(--danger-soft)]">Account security couldn't be loaded.</p>}
      {accounts.length > 0 && (
        <ul className="mt-4 space-y-2">
          {accounts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-bold leading-tight">{a.name} · {a.email}</span>
                <span className="block text-sm text-[var(--dim)]">
                  {a.mfaEnabled
                    ? `MFA on${a.backupCodesRemaining ? ` · ${a.backupCodesRemaining} unused backup code${a.backupCodesRemaining === 1 ? "" : "s"}` : " · no unused backup codes"}`
                    : "MFA off"}
                  {a.mfaRequired ? ` · Required${a.mfaEnabled ? "" : " — must enrol at next sign-in"}` : " · Optional"}
                  {a.mfaRequiredReason && !a.mfaEnabled ? ` · ${a.mfaRequiredReason}` : ""}
                  {" · "}{a.emailVerified ? "Email verified" : "Email not verified"}
                </span>
              </span>
              <button type="button" disabled={setRequired.isPending}
                onClick={() => setRequired.mutate({ email: a.email, required: !a.mfaRequired })}
                className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--bronze)_70%,transparent)] px-4 text-sm font-bold text-[var(--bronze-bright)] disabled:opacity-60">
                {a.mfaRequired ? "Lift MFA requirement" : "Require MFA"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {accounts.length === 0 && !overview.isPending && (
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">No signed-up accounts yet. Your own founder workspace is verified by the platform, not by a password.</p>
      )}
      {rows.length > 0 && (
        <>
          <h4 className="mt-5 text-xs font-semibold text-[var(--dim)]">Recovery requests waiting</h4>
          <ul className="mt-2 space-y-2">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-bold leading-tight">{r.email}</span>
                  <span className="block text-sm text-[var(--dim)]">
                    {r.status === "requested"
                      ? `Requested ${r.createdAt.slice(0, 10)} — waiting for you to issue a code`
                      : `Code issued — expires ${r.expiresAt ? new Date(r.expiresAt).toLocaleString() : "soon"}`}
                  </span>
                </span>
                <button type="button" disabled={issue.isPending} onClick={() => issue.mutate(r.email)}
                  className="min-h-11 rounded-md bg-[var(--bronze)] px-4 text-sm font-bold text-[var(--on-bronze)] disabled:opacity-60">
                  {r.status === "requested" ? "Issue recovery code" : "Issue a fresh code"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
          setError("Enter the account email to issue a code for."); return;
        }
        setError(""); issue.mutate(email.trim());
      }}>
        <label className="min-w-0 flex-1">
          <span className="text-xs font-semibold text-[var(--dim)]">Issue a recovery code for an account email</span>
          <input aria-label="Account email for MFA recovery code" type="email" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com"
            className={`${inputCls} mt-1.5`} {...FIELDS.issueMfaRecovery.email} />
        </label>
        <button type="submit" disabled={issue.isPending}
          className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--bronze)_70%,transparent)] px-4 text-sm font-bold text-[var(--bronze-bright)] disabled:opacity-60">
          {issue.isPending ? "Issuing…" : "Issue code"}
        </button>
      </form>
      <ErrorLine error={error} />
      {issued && (
        <div className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,transparent)] px-4 py-3" role="status">
          <p className="text-sm font-bold">Recovery code for {issued.email} — shown once, pass it to the user directly:</p>
          <p className="mt-2 select-all break-all rounded-md bg-black/30 px-3 py-2 font-mono text-sm font-bold tracking-wider">{issued.code}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Expires {new Date(issued.expiresAt).toLocaleString()}. They enter it under
            “Lost your authenticator?” on the sign-in screen. Using it switches two-factor
            authentication off and signs out every session.
          </p>
        </div>
      )}
    </Panel>
  );
}

/**
 * Email verification, founder side. With email connected, sign-up and
 * self-service requests email the code automatically and issuing here
 * emails it too; until then codes are passed directly. The setup
 * panel above names exactly what unblocks real delivery.
 */
function EmailVerificationAdminPanel() {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [issued, setIssued] = useState<{ code: string; email: string; expiresAt: string; emailed: boolean } | null>(null);
  const [error, setError] = useState("");
  const delivery = useQuery({
    queryKey: ["email-delivery-status"],
    queryFn: () => api.getEmailDeliveryStatus({}),
  });
  const queue = useQuery({
    queryKey: ["email-verification-queue"],
    queryFn: () => api.getEmailVerificationQueue({}),
  });
  const issue = useMutation({
    mutationFn: (target: string) => api.issueEmailVerificationCode({ email: target }),
    onSuccess: (r) => {
      setError(""); setIssued(r);
      qc.invalidateQueries({ queryKey: ["email-verification-queue"] });
    },
    onError: (e) => { setIssued(null); setError(errMsg(e, "Couldn't issue a verification code.")); },
  });
  const rows = queue.data?.requests ?? [];
  return (
    <Panel title={delivery.data?.connected ? "Email verification — emailed codes, founder fallback" : "Email verification — founder-issued codes"}
      sub={delivery.data?.connected
        ? `Email is connected through ${delivery.data.provider}: sign-up and self-service requests email the 6-digit code automatically. Issuing here emails it too and still shows it once as the fallback. Codes expire in 24 hours, work once, and issuing a new one cancels earlier unused codes.`
        : "No email provider is connected yet, so no verification email is sent. When a user signs up or asks to verify their email, their request appears here. Issue a 6-digit code and pass it to them directly; they enter it in Account settings. Codes expire in 24 hours, work once, and issuing a new one cancels earlier unused codes. The setup panel above names the exact Resend steps and deployment secrets needed."}>
      {queue.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Reading verification requests…</p>}
      {queue.isError && <p className="mt-4 text-sm text-[var(--danger-soft)]">Verification requests couldn't be loaded.</p>}
      {rows.length === 0 && !queue.isPending && (
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          No verification requests waiting and no live codes.
        </p>
      )}
      {rows.length > 0 && (
        <ul className="mt-4 space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-bold leading-tight">{r.email}</span>
                <span className="block text-sm text-[var(--dim)]">
                  {r.status === "requested"
                    ? `Requested ${r.createdAt.slice(0, 10)} — waiting for you to issue a code`
                    : `Code issued — expires ${r.expiresAt ? new Date(r.expiresAt).toLocaleString() : "soon"}`}
                </span>
              </span>
              <button type="button" disabled={issue.isPending} onClick={() => issue.mutate(r.email)}
                className="min-h-11 rounded-md bg-[var(--bronze)] px-4 text-sm font-bold text-[var(--on-bronze)] disabled:opacity-60">
                {r.status === "requested" ? "Issue verification code" : "Issue a fresh code"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
          setError("Enter the account email to issue a code for."); return;
        }
        setError(""); issue.mutate(email.trim());
      }}>
        <label className="min-w-0 flex-1">
          <span className="text-xs font-semibold text-[var(--dim)]">Issue a code for an account email</span>
          <input aria-label="Account email for verification code" type="email" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com"
            className={`${inputCls} mt-1.5`} {...FIELDS.issueEmailVerificationCode.email} />
        </label>
        <button type="submit" disabled={issue.isPending}
          className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--bronze)_70%,transparent)] px-4 text-sm font-bold text-[var(--bronze-bright)] disabled:opacity-60">
          {issue.isPending ? "Issuing…" : "Issue code"}
        </button>
      </form>
      <ErrorLine error={error} />
      {issued && (
        <div className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,transparent)] px-4 py-3" role="status">
          <p className="text-sm font-bold">
            {issued.emailed
              ? `Verification code emailed to ${issued.email} — shown once here as the fallback if it does not arrive:`
              : `Verification code for ${issued.email} — shown once, pass it to the user directly:`}
          </p>
          <p className="mt-2 select-all break-all rounded-md bg-black/30 px-3 py-2 font-mono text-sm font-bold tracking-wider">{issued.code}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Expires {new Date(issued.expiresAt).toLocaleString()}. They enter it in Account
            settings under Email verification.
          </p>
        </div>
      )}
    </Panel>
  );
}

function UserForm({ existing, onDone, onCancel }: {
  existing: AccessUser | null; onDone: () => void; onCancel: () => void;
}) {
  const [f, setF] = useState({
    name: existing?.name ?? "", email: existing?.email ?? "",
    role: existing?.role ?? "Viewer", organisation: existing?.organisation ?? "",
    status: existing?.status ?? ("planned" as AccessUser["status"]), notes: existing?.notes ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveAccessUser({ id: existing?.id ?? null, ...f, name: f.name.trim() }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the user.")),
  });
  return (
    <form className="mt-4 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.name.trim()) { setError("Who is this? A name is the minimum."); return; }
      setError(""); save.mutate();
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} {...FIELDS.saveAccessUser.name} /></Field>
        <Field label="Email"><input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} inputMode="email" className={inputCls} {...FIELDS.saveAccessUser.email} /></Field>
        <Field label="Role">
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className={inputCls}>
            {ROLES.filter((r) => r.name !== "Owner").map((r) => <option key={r.name}>{r.name}</option>)}
          </select>
        </Field>
        <Field label="Organisation"><input value={f.organisation} onChange={(e) => setF({ ...f, organisation: e.target.value })} className={inputCls} {...FIELDS.saveAccessUser.organisation} /></Field>
        <Field label="Status">
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as AccessUser["status"] })} className={inputCls}>
            <option value="planned">Planned</option><option value="invited">Invited</option>
            <option value="active">Active</option><option value="suspended">Suspended</option>
          </select>
        </Field>
        <Field label="Notes"><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Which projects, and why" className={inputCls} {...FIELDS.saveAccessUser.notes} /></Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? "Saving…" : "Save user"}</button>
        <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
      </div>
    </form>
  );
}

function Permissions() {
  return (
    <div className="space-y-6">
      <Panel title="The permission model"
        sub="Enforced on the server today: workspace boundaries separate every account; invited collaborators sign in with their invited email and open only the project shared with them, at their access level (viewer, contributor, approver, admin); active internal members open their organisation's projects at their matrix role. A solo account owns its workspace. The capability matrix below gates writes on shared projects.">
        <ul className="mt-4 divide-y divide-[var(--border)]">
          {ROLES.map((r) => (
            <li key={r.name} className="grid gap-2 py-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
              <p className="font-bold tracking-tight">{r.name}</p>
              <div className="text-sm leading-relaxed text-[var(--dim)]">
                <ul className="space-y-1">{r.can.map((c) => <li key={c}>✓ {c}</li>)}</ul>
                {r.cannot !== "—" && <p className="mt-1.5"><span className="font-semibold text-[var(--text)]">Cannot:</span> {r.cannot}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Rules that don't bend">
        <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[var(--dim)]">
          {[
            ["AI never approves.", "An approval record requires a named person, enforced on the server. Agents propose actions; a human accepts each one."],
            ["Approved work isn't silently changed.", "A newer revision supersedes the old one visibly, and change propagation creates review items rather than editing professional calculations."],
            ["Hidden isn't protected.", "Access checks live in every server action. A button the interface doesn't show is presentation, not a boundary."],
            ["Safety-critical decisions need a qualified professional.", "Structural, fire and electrical answers arrive flagged, and the flag is logged."],
            ["Regulatory and cost data carries its provenance.", "Jurisdiction, source, date, assumptions and confidence — or an honest blank."],
          ].map(([k, v]) => (
            <li key={k}><span className="font-bold text-[var(--text)]">{k}</span> {v}</li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Billing({ d, onRoadmap }: { d: Admin; onRoadmap: () => void }) {
  return (
    <div className="space-y-6">
      <Panel title="Where billing stands"
        sub="The complete commercial model is live: individual, company and supplier subscriptions, marketplace commissions, AI/rendering credits and enterprise services. Annual billing saves 15%. Paystack (primary for NGN) and Flutterwave checkout connect in the Billing section above with publishable keys only; paid plans activate after provider verification or founder confirmation against an invoice — never a pretend charge.">
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {([
            ["Current access", "Founder workspace", "Owner-private, everything switched on"],
            ["Launch requests", String(d.counts.accessRequests), d.counts.newAccessRequests ? `${d.counts.newAccessRequests} still new — reply from Users & roles above` : "Collected by the public launch page"],
            ["Pricing", "Published launch catalogue", "Proposed NGN prices; annual −15%; regional prices to publish per market"],
          ] as [string, string, string][]).map(([k, v, note]) => (
            <div key={k} className="rounded-xl border border-[var(--border)] px-4 py-3">
              <p className="text-xs font-semibold text-[var(--dim)]">{k}</p>
              <p className="mt-1 font-bold">{v}</p>
              <p className="text-[13px] leading-relaxed text-[var(--dim)]">{note}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          The public page publishes the full catalogue and collects walkthrough, enterprise and regional
          pricing requests. Validate the proposed launch prices against operating costs, customer demand
          and actual capabilities before general availability.
        </p>
      </Panel>
      <Panel title="Six revenue streams"
        sub="The founder-approved commercial structure. Actuals are measured above; the ₦7.35m/month scenario is illustrative only.">
        <ul className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {[
            ["Individual subscriptions", "Explorer free · Student ₦2,500/mo · Professional ₦15,000/mo"],
            ["Company subscriptions", "Team ₦12,000/seat/mo (min 5) · Business ₦25,000/seat/mo (min 10) · Enterprise custom"],
            ["Supplier listings", "Basic free · Professional ₦10,000/mo · Premium ₦30,000/mo"],
            ["Marketplace commissions", "Materials 1–3% · equipment rental 2–4% · professional services 3–5%"],
            ["AI & resource credits", "Defined allowances included; extra AI/rendering/processing credits are not yet priced — requests recorded, nothing charged"],
            ["Enterprise services", "Custom integrations, onboarding, support, infrastructure and contracts"],
          ].map(([k, v]) => (
            <li key={k} className="border-b border-[var(--border)] py-2">
              <span className="font-semibold">{k}</span>
              <span className="block text-[var(--dim)]">{v}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          Value has to be measured before it's claimed: reduced rework, faster access to project
          information, better cost visibility. The roadmap's success measures say what to measure.
        </p>
        <button type="button" onClick={onRoadmap} className={`${ghostBtn} mt-3`}>See the roadmap and success measures</button>
      </Panel>
    </div>
  );
}

function Integrations({ d }: { d: Admin }) {
  const qc = useQueryClient();
  const set = useMutation({
    mutationFn: (v: { key: string; status: "not_started" | "evaluating" | "planned" | "manual_exchange"; notes: string }) =>
      api.setIntegration(v),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });
  return (
    <Panel title="Integrations & interoperability"
      sub="Professionals shouldn't have to abandon the tools they already use. The Integrations view carries the proven status of each one (Working / Partially working / Roadmap / Not connected); here you record your intention for each, so the roadmap argues from evidence instead of logos.">
      <p className="mt-3 rounded-lg bg-[var(--bg)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
        <span className="font-bold text-[var(--text)]">What exchanges today:</span> DXF plans and
        concept handoffs, plan SVG and schedule-of-areas CSV from Studio, the BIM Explorer grid as
        a spreadsheet that re-imports, BCF-style coordination topics, CDE transmittal cover sheets,
        a feasibility report from Site, document versions, and a full workspace JSON export below.
        Manual file exchange is a real status, and an honest one. The Roadmap carries the full
        build-versus-integrate argument.
      </p>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {INTEGRATIONS.map((i) => {
          const saved = d.integrations.find((x) => x.key === i.key);
          const status = saved?.status ?? "not_started";
          return (
            <li key={i.key} className="grid gap-2 py-4 sm:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
              <div>
                <p className="font-bold tracking-tight">{i.name}</p>
                <p className="text-sm font-medium text-[var(--accent)]">{i.what}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{i.note}</p>
                {saved && <p className="mt-1 text-xs text-[var(--dim)]">Status recorded <span className="code-label">{saved.updatedAt.slice(0, 10)}</span></p>}
              </div>
              <label className="block">
                <span className="sr-only">Status of {i.name}</span>
                <select value={status} disabled={set.isPending}
                  onChange={(e) => set.mutate({ key: i.key, status: e.target.value as typeof status, notes: saved?.notes ?? "" })}
                  className={inputCls}>
                  {Object.entries(INT_STATUS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
        Vendor APIs, licences and export rights change. Review the current terms before promising
        any of these to a customer.
      </p>
    </Panel>
  );
}

function Audit({ d, onOpenProject }: { d: Admin; onOpenProject: (id: number) => void }) {
  const [query, setQuery] = useState("");
  const rows = d.audit.filter((a) =>
    `${a.action} ${a.entity} ${a.detail} ${a.projectName}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <Panel title="Audit log"
      sub="Important actions across the workspace: revisions, approval decisions, issues, AI questions and reviews, uploads, access changes and exports.">
      <input aria-label="Search the audit log" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder="Search actions, projects, people…" className={`${inputCls} mt-4`} />
      {d.audit.length === 0 ? (
        <Empty title="The trail starts now">
          Your next important action — recording a revision, deciding an approval, asking an agent,
          exporting your data — becomes the first entry. Each project's record also reads earlier
          milestones back from the documents and briefs themselves.
        </Empty>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--dim)]">Nothing in the log matches “{query}”.</p>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--border)] text-sm">
          {rows.map((a) => (
            <li key={a.id} className="grid gap-1 py-3 sm:grid-cols-[150px_minmax(0,1fr)]">
              <span className="code-label text-[var(--dim)]">
                {new Date(a.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </span>
              <div>
                <p><span className="font-bold">{a.action}</span>{a.entity ? <> — {a.entity}</> : null}</p>
                <p className="text-[var(--dim)]">
                  {a.actor}
                  {a.projectName && a.projectId ? (
                    <> · <button type="button" onClick={() => onOpenProject(a.projectId!)} className="font-semibold text-[var(--accent)]">{a.projectName}</button></>
                  ) : " · Workspace"}
                  {a.detail ? ` · ${a.detail}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function DataSecurity({ d }: { d: Admin }) {
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const exportAll = useMutation({
    mutationFn: () => api.exportWorkspace({}),
    onSuccess: (r) => {
      const url = URL.createObjectURL(new Blob([r.json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = r.filename; a.click();
      URL.revokeObjectURL(url);
      setDone(`${r.filename} downloaded — every project and record, in open JSON.`);
      setError("");
    },
    onError: (e) => setError(errMsg(e, "The export couldn't be prepared. Try again.")),
  });
  return (
    <div className="space-y-6">
      <Panel title="Your data, exportable"
        sub="Data ownership you can act on, not a paragraph in a policy. One file holds every project, model, cost, revision, approval, conversation and audit entry.">
        <div className="mt-4">
          <Stats items={[
            ["Projects", String(d.counts.projects), `${d.counts.tasks} tasks`],
            ["Documents", String(d.counts.documents), d.counts.documentBytes ? `${(d.counts.documentBytes / 1024 / 1024).toFixed(1)} MB stored` : "None uploaded"],
            ["Revisions & approvals", `${d.counts.revisions} · ${d.counts.approvals}`],
            ["AI conversations", String(d.counts.conversations), `${d.counts.directory} firms in Connect`],
          ]} />
        </div>
        <button type="button" disabled={exportAll.isPending} onClick={() => exportAll.mutate()} className={`${primaryBtn} mt-4`}>
          {exportAll.isPending ? "Preparing the export…" : "Export the whole workspace (JSON)"}
        </button>
        {done && <p className="mt-2.5 text-sm text-[var(--success)]" role="status">{done}</p>}
        <ErrorLine error={error} />
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
          Uploaded file contents stay downloadable individually from each project's Documents
          register; the export carries their metadata and revision links. Every export is itself
          written to the audit log.
        </p>
      </Panel>

      <PlatformHealth />

      <Panel title="Security, as it stands">
        <ul className="mt-3 space-y-3 text-sm leading-relaxed">
          {([
            ["Working today", "Workspaces are private on the server: every action checks the authenticated owner or account, so projects, documents, costs and requests can't be reached by guessing a screen. The permission matrix is enforced server-side on gated writes — an account an organisation lists as an active internal member holds that role, and a team member recorded as viewer or contributor cannot be named as an approver. Approvals require a named person, AI citations are restricted to records you hold, and important actions are audited."],
            ["Sessions, honestly", "A signed-in account's session token is held in the browser's local storage and sent with each action; this runtime offers no httpOnly-cookie channel for action calls, so any script running in the page context could read it. The mitigations in place: only a hash of the token is stored on the server, sessions expire after 14 days, the token rotates daily while in use, sign-out and password change revoke it, and expired sessions are purged on a schedule. The founder workspace needs no token at all."],
            ["Not yet, and needed before teams", "Multi-factor authentication, shared-project login for invited team members (the matrix gates organisation-mapped accounts today), read-side rate masking per role, backup and disaster-recovery commitments, security monitoring and an incident response plan."],
            ["Before customer data", "Contracts that make data ownership and permitted use explicit, privacy obligations by jurisdiction, encryption commitments, retention and deletion rules, and qualified legal review of liability boundaries."],
          ] as [string, string][]).map(([k, v]) => (
            <li key={k}>
              <p className="text-xs font-semibold text-[var(--bronze)]">{k}</p>
              <p className="mt-1 text-[var(--dim)]">{v}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function PlatformHealth() {
  const qc = useQueryClient();
  const health = useQuery({
    queryKey: ["platform-health"],
    queryFn: () => api.getPlatformHealth({}),
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const maintenance = useMutation({
    mutationFn: () => api.runPlatformMaintenance({}),
    onSuccess: (r) => {
      setMessage(
        `Maintenance ran: ${r.purgedSessions} expired session${r.purgedSessions === 1 ? "" : "s"} purged, ` +
        `${r.totalOrphans} orphaned record${r.totalOrphans === 1 ? "" : "s"} found.`,
      );
      setError("");
      qc.invalidateQueries({ queryKey: ["platform-health"] });
    },
    onError: (e) => setError(errMsg(e, "Maintenance couldn't run. Try again.")),
  });
  const h = health.data;
  return (
    <Panel title="Platform health & maintenance"
      sub="Founder-only. Expired sessions are purged and the database is checked for orphaned records — rows pointing at a project, room, document or account that no longer exists — on a daily schedule and on demand here.">
      {health.isPending ? (
        <p className="mt-3 text-sm text-[var(--dim)]" role="status">Reading platform health…</p>
      ) : health.isError || !h ? (
        <>
          <ErrorLine error={errMsg(health.error, "Platform health couldn't load.")} />
          <button type="button" onClick={() => health.refetch()} className={`${ghostBtn} mt-2`}>Retry</button>
        </>
      ) : (
        <>
          <div className="mt-4">
            <Stats items={[
              ["Accounts", String(h.accounts)],
              ["Active sessions", String(h.activeSessions), `${h.sessionDays}-day lifetime, daily rotation`],
              ["Expired sessions waiting", String(h.expiredSessions)],
              ["Orphaned records", String(h.totalOrphans),
                h.totalOrphans ? "see breakdown below" : "every reference resolves"],
            ]} />
          </div>
          {h.totalOrphans > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-[var(--dim)]">
              {h.orphans.map((row) => (
                <li key={row.table}>
                  <span className="font-mono text-xs">{row.table}</span> — {row.count} row{row.count === 1 ? "" : "s"} point at a missing parent
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
            Checked {new Date(h.checkedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.
            The orphan check stands in for database foreign keys, which can't be retrofitted onto
            live tables without rebuilding them; it reports, it never deletes your records.
          </p>
        </>
      )}
      <button type="button" disabled={maintenance.isPending}
        onClick={() => maintenance.mutate()} className={`${primaryBtn} mt-4`}>
        {maintenance.isPending ? "Running maintenance…" : "Run maintenance now"}
      </button>
      {message && <p className="mt-2.5 text-sm text-[var(--success)]" role="status">{message}</p>}
      <ErrorLine error={error} />
    </Panel>
  );
}
