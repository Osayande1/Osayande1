import type { ReactNode } from "react";
import { DIVISION_GUIDANCE, FAMILY_LABELS } from "../../server/src/projectTypes";
import { missingProfileLabels, parseProfileData, profileHeadline, profileRows, projectFamily } from "./global";
import { Panel } from "./ui";

export type TypeProject = {
  name: string;
  type: string;
  profileData?: string;
  floors?: number | null;
  location?: string;
  country?: string;
  jurisdiction?: string;
};

function value(data: Record<string, string | number>, key: string): number | null {
  const raw = data[key];
  const parsed = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(parsed) && raw !== undefined && raw !== "" ? parsed : null;
}

function Label({ x, y, children, anchor = "middle" }: { x: number; y: number; children: string; anchor?: "start" | "middle" | "end" }) {
  return (
    <text x={x} y={y} textAnchor={anchor} fill="var(--text)" fontSize="15" fontFamily="IBM Plex Mono, monospace" fontWeight="700">
      {children}
    </text>
  );
}

function Grid() {
  return (
    <>
      <rect width="800" height="360" fill="var(--surface-2)" />
      {Array.from({ length: 17 }, (_, i) => <line key={`v${i}`} x1={i * 50} y1="0" x2={i * 50} y2="360" stroke="color-mix(in srgb, var(--accent) 10%, transparent)" />)}
      {Array.from({ length: 8 }, (_, i) => <line key={`h${i}`} x1="0" y1={i * 50} x2="800" y2={i * 50} stroke="color-mix(in srgb, var(--accent) 10%, transparent)" />)}
      <ellipse cx="400" cy="322" rx="330" ry="24" fill="color-mix(in srgb, var(--accent) 16%, transparent)" />
    </>
  );
}

export function TypeSchematic({ project, className = "h-full w-full" }: { project: TypeProject; className?: string }) {
  const family = projectFamily(project.type);
  const data = parseProfileData(project.profileData);
  const headline = profileHeadline(project.type, project.profileData, project.floors);
  const title = `${project.type} schematic${headline ? ` — ${headline}` : " — profile values not recorded yet"}`;

  let drawing: ReactNode;
  if (family === "bridge") {
    const spans = Math.max(1, Math.min(8, Math.round(value(data, "spanCount") ?? 3)));
    const deckY = 168;
    const left = 70;
    const right = 730;
    const spanWidth = (right - left) / spans;
    const structural = String(data.structuralSystem ?? "").toLowerCase();
    const cable = /cable|suspension|stayed/.test(structural);
    drawing = (
      <>
        <path d="M0 292 C130 272 230 306 360 290 S610 270 800 294 L800 360 L0 360 Z" fill="color-mix(in srgb, var(--accent) 20%, transparent)" />
        <path d="M0 292 C130 272 230 306 360 290 S610 270 800 294" fill="none" stroke="var(--accent)" strokeWidth="3" />
        <rect x={left - 35} y={deckY - 8} width={right - left + 70} height="16" rx="3" fill="var(--text)" />
        <line x1={left - 35} y1={deckY - 24} x2={right + 35} y2={deckY - 24} stroke="var(--bronze-bright)" strokeWidth="4" />
        {Array.from({ length: spans + 1 }, (_, i) => {
          const x = left + i * spanWidth;
          return (
            <g key={i}>
              <rect x={x - 10} y={deckY + 8} width="20" height="112" fill="var(--dim)" />
              <rect x={x - 24} y={deckY + 112} width="48" height="12" fill="var(--faint)" />
              {cable && i > 0 && i < spans && (
                <>
                  <rect x={x - 5} y="58" width="10" height={deckY - 58} fill="var(--text)" />
                  <line x1={x} y1="66" x2={x - spanWidth * 0.82} y2={deckY - 10} stroke="var(--accent-soft)" strokeWidth="2" />
                  <line x1={x} y1="66" x2={x + spanWidth * 0.82} y2={deckY - 10} stroke="var(--accent-soft)" strokeWidth="2" />
                </>
              )}
            </g>
          );
        })}
        {Array.from({ length: spans }, (_, i) => (
          <path key={`arc${i}`} d={`M${left + i * spanWidth} ${deckY + 34} Q${left + (i + 0.5) * spanWidth} ${deckY + 78} ${left + (i + 1) * spanWidth} ${deckY + 34}`} fill="none" stroke="color-mix(in srgb, var(--bronze-bright) 75%, transparent)" strokeWidth="3" />
        ))}
        <Label x={400} y={38}>{data.totalLengthM ? `TOTAL LENGTH ${data.totalLengthM} m` : "TOTAL LENGTH NOT RECORDED"}</Label>
        <Label x={400} y={342}>{`${spans} SPAN${spans === 1 ? "" : "S"}${data.longestSpanM ? ` · LONGEST ${data.longestSpanM} m` : ""}${data.clearanceM ? ` · CLEARANCE ${data.clearanceM} m` : ""}`}</Label>
      </>
    );
  } else if (family === "tower") {
    const floors = Math.max(6, Math.min(42, Math.round(project.floors ?? value(data, "floors") ?? 24)));
    const height = 268;
    const top = 52;
    const floorStep = height / floors;
    drawing = (
      <>
        <path d="M92 112 H238 M72 152 H218 M112 192 H248" stroke="var(--accent-soft)" strokeWidth="4" strokeLinecap="round" />
        <path d="M238 112 l-18 -10 M238 112 l-18 10" stroke="var(--accent-soft)" strokeWidth="4" fill="none" />
        <rect x="322" y={top} width="156" height={height} fill="color-mix(in srgb, var(--accent) 20%, transparent)" stroke="var(--accent-soft)" strokeWidth="3" />
        <rect x="382" y={top} width="36" height={height} fill="color-mix(in srgb, var(--bronze-bright) 38%, transparent)" stroke="var(--bronze-bright)" />
        {Array.from({ length: floors + 1 }, (_, i) => (
          <line key={i} x1="322" y1={top + i * floorStep} x2="478" y2={top + i * floorStep} stroke="var(--dim)" strokeOpacity="0.45" />
        ))}
        {[342, 438].map((x) => <rect key={x} x={x} y={top + 18} width="18" height={height - 36} fill="none" stroke="var(--accent)" strokeWidth="2" />)}
        <rect x="282" y="286" width="236" height="34" fill="color-mix(in srgb, var(--bronze-bright) 20%, transparent)" stroke="var(--bronze-bright)" />
        <line x1="520" y1={top} x2="520" y2={top + height} stroke="var(--bronze-bright)" strokeWidth="3" />
        <Label x={400} y={34}>{data.heightM ? `HEIGHT ${data.heightM} m` : "HEIGHT NOT RECORDED"}</Label>
        <Label x={400} y={344}>{`${project.floors ?? floors} FLOORS${data.cores ? ` · ${data.cores} CORES` : ""}${data.lifts ? ` · ${data.lifts} LIFTS` : ""} · WIND →`}</Label>
      </>
    );
  } else if (family === "road" || family === "transport") {
    const lanes = Math.max(2, Math.min(8, Math.round(value(data, "lanes") ?? 4)));
    drawing = (
      <>
        <polygon points="318,360 482,360 438,86 362,86" fill="var(--surface-3)" stroke="var(--accent-soft)" strokeWidth="3" />
        {Array.from({ length: lanes - 1 }, (_, i) => {
          const t = (i + 1) / lanes;
          return <line key={i} x1={318 + 164 * t} y1="360" x2={362 + 76 * t} y2="86" stroke={i === Math.floor(lanes / 2) - 1 ? "var(--bronze-bright)" : "var(--text)"} strokeWidth="3" strokeDasharray="16 14" />;
        })}
        <path d="M250 360 C300 260 292 170 330 86 M550 360 C500 260 508 170 470 86" fill="none" stroke="var(--success)" strokeWidth="7" />
        {[130, 205, 285].map((y) => (
          <g key={y}>
            <line x1="286" y1={y} x2="330" y2={y - 28} stroke="var(--accent-soft)" strokeWidth="4" />
            <circle cx="282" cy={y} r="7" fill="var(--warning-text)" />
            <line x1="514" y1={y} x2="470" y2={y - 28} stroke="var(--accent-soft)" strokeWidth="4" />
            <circle cx="518" cy={y} r="7" fill="var(--warning-text)" />
          </g>
        ))}
        <Label x={400} y={44}>{data.lengthKm ? `ROUTE ${data.lengthKm} km` : "ROUTE LENGTH NOT RECORDED"}</Label>
        <Label x={400} y={344}>{`${lanes} LANES${data.designSpeedKmh ? ` · DESIGN SPEED ${data.designSpeedKmh} km/h` : ""} · DRAINAGE BOTH SIDES`}</Label>
      </>
    );
  } else if (family === "infrastructure") {
    drawing = (
      <>
        <path d="M70 250 C210 170 330 285 470 190 S665 130 735 190" fill="none" stroke="var(--accent)" strokeWidth="14" strokeLinecap="round" />
        <path d="M70 250 C210 170 330 285 470 190 S665 130 735 190" fill="none" stroke="var(--bronze-bright)" strokeWidth="3" strokeDasharray="18 14" />
        {[150, 315, 485, 640].map((x, i) => (
          <g key={x}>
            <rect x={x - 34} y={i % 2 ? 178 : 218} width="68" height="58" fill="color-mix(in srgb, var(--accent) 22%, transparent)" stroke="var(--accent-soft)" strokeWidth="3" />
            <circle cx={x} cy={i % 2 ? 207 : 247} r="15" fill="none" stroke="var(--bronze-bright)" strokeWidth="4" />
          </g>
        ))}
        <Label x={400} y={52}>{data.lengthKm ? `EXTENT ${data.lengthKm} km` : "EXTENT NOT RECORDED"}</Label>
        <Label x={400} y={336}>{data.capacity ? `CAPACITY ${String(data.capacity).toUpperCase()}` : "CAPACITY NOT RECORDED"}</Label>
      </>
    );
  } else if (family === "landscape") {
    drawing = (
      <>
        <rect x="92" y="78" width="616" height="220" fill="color-mix(in srgb, var(--success) 13%, transparent)" stroke="var(--success)" strokeWidth="3" />
        <path d="M92 188 H708 M282 78 V298 M510 78 V298" stroke="var(--text)" strokeWidth="16" />
        <path d="M92 188 H708 M282 78 V298 M510 78 V298" stroke="var(--bronze-bright)" strokeWidth="2" strokeDasharray="16 12" />
        {[150, 205, 350, 435, 580, 650].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 238 : 128} r="24" fill="color-mix(in srgb, var(--success) 45%, transparent)" stroke="var(--success)" strokeWidth="3" />)}
        <path d="M120 286 C250 250 360 292 500 258 S650 226 690 248" fill="none" stroke="var(--accent)" strokeWidth="8" />
        <Label x={400} y={44}>{data.siteAreaM2 ? `SITE ${data.siteAreaM2} m²` : "SITE AREA NOT RECORDED"}</Label>
        <Label x={400} y={338}>Plots · movement · water · planting</Label>
      </>
    );
  } else {
    const floors = Math.max(1, Math.min(18, Math.round(project.floors ?? 4)));
    const blockHeight = Math.min(250, 54 + floors * 13);
    const top = 320 - blockHeight;
    drawing = (
      <>
        <rect x="238" y={top} width="250" height={blockHeight} fill="color-mix(in srgb, var(--accent) 20%, transparent)" stroke="var(--accent-soft)" strokeWidth="3" />
        <rect x="488" y={top + 42} width="112" height={blockHeight - 42} fill="color-mix(in srgb, var(--bronze-bright) 18%, transparent)" stroke="var(--bronze-bright)" strokeWidth="3" />
        {Array.from({ length: floors }, (_, i) => (
          <line key={i} x1="238" y1={top + ((i + 1) * blockHeight) / floors} x2="600" y2={top + ((i + 1) * blockHeight) / floors} stroke="color-mix(in srgb, var(--text) 38%, transparent)" />
        ))}
        {[282, 338, 394, 450, 526].map((x) => <line key={x} x1={x} y1={top} x2={x} y2="320" stroke="color-mix(in srgb, var(--text) 25%, transparent)" />)}
        <rect x="342" y="282" width="42" height="38" fill="var(--bronze-bright)" />
        <path d="M118 320 H682" stroke="var(--accent-soft)" strokeWidth="4" />
        {[150, 650].map((x) => (
          <g key={x}><line x1={x} y1="320" x2={x} y2="258" stroke="var(--success)" strokeWidth="6" /><circle cx={x} cy="238" r="30" fill="color-mix(in srgb, var(--success) 42%, transparent)" /></g>
        ))}
        <Label x={400} y={40}>{headline ? headline.toUpperCase() : `${FAMILY_LABELS[family].toUpperCase()} · PROFILE NOT RECORDED`}</Label>
        <Label x={400} y={346}>{`${project.floors ?? floors} FLOORS / LEVELS · ${project.type.toUpperCase()}`}</Label>
      </>
    );
  }

  return (
    <svg viewBox="0 0 800 360" className={className} role="img" aria-label={title} preserveAspectRatio="xMidYMid slice">
      <Grid />
      {drawing}
    </svg>
  );
}

export function TypeProfilePanel({ project, division }: { project: TypeProject; division?: string }) {
  const family = projectFamily(project.type);
  const rows = profileRows(project.type, project.profileData);
  const missing = missingProfileLabels(project.type, project.profileData);
  const guidance = division ? DIVISION_GUIDANCE[family][division] : null;
  return (
    <Panel
      title={`${FAMILY_LABELS[family]} profile`}
      sub={`${project.type}${project.location || project.country ? ` · ${[project.location, project.jurisdiction, project.country].filter(Boolean).join(", ")}` : ""}. The divisions below work to this type, not to a house template.`}
    >
      <div className="mt-4 overflow-hidden rounded-lg border border-[color-mix(in_srgb,var(--accent)_30%,transparent)]">
        <TypeSchematic project={project} className="block aspect-[20/9] w-full" />
      </div>
      {guidance && <p className="mt-3 rounded-md bg-[var(--accent)]/[0.07] px-3 py-2.5 text-sm leading-relaxed text-[var(--text)]">{guidance}</p>}
      {rows.length ? (
        <dl className="mt-3 grid gap-px overflow-hidden rounded-md bg-[var(--surface-3)] sm:grid-cols-2 lg:grid-cols-4">
          {rows.map((row) => (
            <div key={row.label} className="bg-[var(--surface-2)] px-3 py-2.5">
              <dt className="text-xs font-semibold text-[var(--dim)]">{row.label}</dt>
              <dd className="mt-0.5 text-sm font-bold">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          No measurable type profile recorded yet. Edit the project foundation to add {missing.slice(0, 4).join(", ").toLowerCase()} — unknown values stay blank, never invented.
        </p>
      )}
      {rows.length > 0 && missing.length > 0 && (
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">Not recorded yet: {missing.join(", ")}.</p>
      )}
    </Panel>
  );
}
