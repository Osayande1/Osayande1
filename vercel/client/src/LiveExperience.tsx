/**
 * Master Directive Phase 5 — Immersive Experience / ARCHSPHERE LIVE.
 *
 * The honest browser version, labelled as such in the panel itself:
 * - Live in your browser: first-person walkthrough, room-to-room and
 *   staircase navigation, day/night, lighting, presentation mode and
 *   design changes applied to the real model while you watch.
 * - Near-live by polling: sessions, participants, comments, saved
 *   viewpoints and design changes are saved records; open sessions
 *   re-read them every few seconds, so they appear without a manual
 *   refresh. That is polling, not instant websocket sync.
 * - Not claimed: shared cursor or presence, voice/video, VR/AR, or a
 *   streamed experience. The sync-route and VR assessments below say
 *   what each would need before it could be built and claimed.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { Detail } from "./analysis";
import type { Element } from "./tools";
import { FURNITURE_TYPES } from "./RenderView";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

type LiveSceneDetail = {
  scene?: string;
  scenario?: string;
  roomId?: number;
  lightMix?: { sun: number; warm: number; cool: number; interior: number };
};

/** Drive the Studio 3D view above — the same real model, not a copy. */
export function liveScene(detail: LiveSceneDetail) {
  window.dispatchEvent(new CustomEvent("archsphere-live-scene", { detail }));
  document.getElementById("studio-render")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const WALL_FINISHES = ["Stone", "Brick", "Timber", "Plaster", "Concrete", "Tile", "Marble", "Granite"];
const WALL_COLOURS = ["Warm white", "Sand", "Cream", "Soft grey", "Deep blue", "Sky blue", "Sage", "Terracotta", "Charcoal"];
const ROOF_FINISHES = [
  "Charcoal roofing sheet", "Terracotta clay tiles", "Timber shingles",
  "Soft grey concrete tiles", "Stone-coated sheets (charcoal)", "Deep blue metal sheet",
];
const WINDOW_DESIGNS = [
  "Dark aluminium frame, tinted glazing", "White uPVC frame, clear glazing",
  "Timber frame, clear glazing", "Bronze aluminium frame, tinted glazing",
  "Steel frame, clear glazing",
];
const FLOORINGS = ["Timber floor", "Marble tile", "Granite tile", "Ceramic tile", "Concrete screed", "Carpet"];
const LIGHTING_DESIGNS = [
  "Warm evening — pendants and wall lights", "Bright task lighting",
  "Soft ambient with feature pendants", "Night lights — low warm glow",
];

const KIND_LABEL: Record<string, string> = {
  exterior_wall: "Exterior wall material",
  window_design: "Window design",
  roof_finish: "Roof finish",
  flooring: "Interior flooring",
  lighting: "Lighting",
  furniture_move: "Furniture repositioned",
  colour_alternative: "Alternative wall colour",
};

const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
};

export function LivePanel({ data, elements, invalidate }: {
  data: Detail; elements: Element[]; invalidate: () => void;
}) {
  const p = data.project!;
  const qc = useQueryClient();
  const [autoRefresh, setAutoRefresh] = useState(true);
  const live = useQuery({
    queryKey: ["live-state", p.id],
    queryFn: () => api.getLiveState({ projectId: p.id }),
    refetchInterval: autoRefresh ? 5000 : false,
  });
  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["live-state", p.id] });
    qc.invalidateQueries({ queryKey: ["workflow", p.id] });
    qc.invalidateQueries({ queryKey: ["tools", p.id] });
    invalidate();
  };
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [consequences, setConsequences] = useState<string[]>([]);
  const [author, setAuthor] = useState(p.client || "");
  const [sessionId, setSessionId] = useState<string>("");

  const openSessions = (live.data?.sessions ?? []).filter((s) => s.status === "open");

  /* ---- Presentation mode: a stepped client presentation over the
     real model — exterior, interiors, exploded, guided tour. ---- */
  const steps = useMemo(() => {
    const find = (re: RegExp) => data.rooms.find((r) => re.test(`${r.name} ${r.kind}`));
    const list: { caption: string; detail: LiveSceneDetail }[] = [
      { caption: `Welcome — ${p.name} from the street, midday`, detail: { scene: "exterior", scenario: "midday" } },
      { caption: "The same arrival at dusk — warm rooms through the glass", detail: { scene: "exterior", scenario: "dusk" } },
    ];
    const living = find(/living|lounge|family/i);
    if (living) list.push({ caption: `Inside — ${living.name}`, detail: { scene: "room", roomId: living.id, scenario: "midday" } });
    const kitchen = find(/kitchen/i);
    if (kitchen) list.push({ caption: `Inside — ${kitchen.name}`, detail: { scene: "room", roomId: kitchen.id, scenario: "midday" } });
    const bedroom = find(/primary bedroom|bedroom 1/i) ?? find(/bedroom/i);
    if (bedroom) list.push({
      caption: `Upstairs — ${bedroom.name} (staircase navigation is in the walkthrough)`,
      detail: { scene: "room", roomId: bedroom.id, scenario: "dusk" },
    });
    list.push(
      { caption: "How it is put together — the exploded model", detail: { scene: "exploded", scenario: "midday" } },
      { caption: "The guided tour — sit back and watch the camera move", detail: { scene: "tour", scenario: "golden" } },
      { caption: "Thank you — questions and comments are welcome below", detail: { scene: "exterior", scenario: "dusk" } },
    );
    return list;
  }, [data.rooms, p.name]);
  const [step, setStep] = useState(0);
  const [presenting, setPresenting] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const goStep = (i: number) => {
    const next = Math.max(0, Math.min(steps.length - 1, i));
    setStep(next);
    const s = steps[next];
    if (s) liveScene(s.detail);
  };
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    if (!presenting || !autoPlay) return;
    const t = setInterval(() => {
      if (stepRef.current >= steps.length - 1) { setAutoPlay(false); return; }
      goStep(stepRef.current + 1);
    }, 7000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting, autoPlay, steps.length]);

  /* ---- Interactive design changes ---- */
  const [wallFinish, setWallFinish] = useState(WALL_FINISHES[0]!);
  const [wallColour, setWallColour] = useState(WALL_COLOURS[0]!);
  const [roofFinish, setRoofFinish] = useState(ROOF_FINISHES[0]!);
  const [windowDesign, setWindowDesign] = useState(WINDOW_DESIGNS[0]!);
  const [floorRoom, setFloorRoom] = useState<string>("");
  const [flooring, setFlooring] = useState(FLOORINGS[0]!);
  const [lighting, setLighting] = useState(LIGHTING_DESIGNS[0]!);
  const furniture = elements.filter((e) =>
    FURNITURE_TYPES.has(e.elementType) && e.xM != null && e.yM != null);
  const [furnitureId, setFurnitureId] = useState<string>("");

  const apply = useMutation({
    mutationFn: (v: { kind: "exterior_wall" | "window_design" | "roof_finish" | "flooring" | "lighting" | "furniture_move" | "colour_alternative"; value: string; targetId?: number | null }) =>
      api.applyLiveDesignChange({
        projectId: p.id,
        sessionId: sessionId ? Number(sessionId) : null,
        kind: v.kind, value: v.value,
        targetId: v.targetId ?? null,
        author: author.trim(),
      }),
    onSuccess: (r, v) => {
      setError("");
      setDone(`${KIND_LABEL[v.kind]} applied — ${r.targetLabel}: ${r.beforeValue} → ${r.afterValue}. The 3D view above now shows it; other open sessions pick it up on their next automatic refresh.`);
      setConsequences(r.consequences);
      if (v.kind === "lighting") {
        if (/night/i.test(v.value)) liveScene({ scenario: "night", lightMix: { sun: 0.5, warm: 1.3, cool: 0.7, interior: 1.5 } });
        else if (/warm|soft/i.test(v.value)) liveScene({ scenario: "dusk", lightMix: { sun: 0.8, warm: 1.25, cool: 0.85, interior: 1.35 } });
        else liveScene({ scenario: "midday", lightMix: { sun: 1.15, warm: 1, cool: 1.1, interior: 0.9 } });
      } else {
        document.getElementById("studio-render")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    onError: (e) => { setDone(""); setConsequences([]); setError(errMsg(e, "That design change couldn't be applied.")); },
    onSettled: refreshAll,
  });

  const revert = useMutation({
    mutationFn: (id: number) => api.revertLiveDesignChange({ id, author: author.trim() }),
    onSuccess: () => { setError(""); setDone("Change reverted — the model is back to its recorded before-state."); setConsequences([]); },
    onError: (e) => setError(errMsg(e, "That change couldn't be reverted.")),
    onSettled: refreshAll,
  });

  /* ---- Collaborative review: quick comment into the same record ---- */
  const [commentRoom, setCommentRoom] = useState<string>("");
  const [commentBody, setCommentBody] = useState("");
  const addComment = useMutation({
    mutationFn: () => {
      const room = data.rooms.find((r) => r.id === Number(commentRoom));
      return api.addReviewComment({
        projectId: p.id, roomId: room ? room.id : null,
        roomName: room ? room.name : "Whole project",
        viewLabel: presenting ? `Presentation step ${step + 1}: ${steps[step]?.caption ?? ""}` : "ARCHSPHERE LIVE",
        authorName: author.trim(), body: commentBody.trim(),
      });
    },
    onSuccess: () => {
      setCommentBody(""); setError("");
      setDone("Comment saved. Other open sessions see it on their next automatic refresh (every few seconds) — near-live by polling, not instant.");
    },
    onError: (e) => setError(errMsg(e, "That comment couldn't be saved.")),
    onSettled: refreshAll,
  });
  const submitComment = (e: FormEvent) => {
    e.preventDefault();
    if (!author.trim()) { setError("Who is commenting? Type your name in “Your name” above first."); return; }
    if (!commentBody.trim()) { setError("Write the comment first."); return; }
    addComment.mutate();
  };

  /* ---- VR assessment: a real device check, honestly reported ---- */
  const [xrResult, setXrResult] = useState("");
  const checkWebXr = async () => {
    const nav = navigator as Navigator & {
      xr?: { isSessionSupported?: (mode: string) => Promise<boolean> };
    };
    if (!nav.xr?.isSessionSupported) {
      setXrResult("This browser does not expose WebXR, so no VR session can start here. That is the honest answer for this device — VR is not available in ARCHSPHERE today.");
      return;
    }
    try {
      const vr = await nav.xr.isSessionSupported("immersive-vr");
      const ar = await nav.xr.isSessionSupported("immersive-ar").catch(() => false);
      setXrResult(vr || ar
        ? `This device reports WebXR support (${[vr ? "immersive VR" : "", ar ? "immersive AR" : ""].filter(Boolean).join(", ")}). ARCHSPHERE has not built or tested a VR mode yet, so nothing starts from this check — it only proves the hardware route exists for a future phase.`
        : "This browser exposes WebXR but reports no immersive VR or AR session support on this device. VR is not available in ARCHSPHERE today.");
    } catch {
      setXrResult("The WebXR check failed on this device, so VR support cannot be confirmed here. VR is not available in ARCHSPHERE today.");
    }
  };

  const changeCard = (
    title: string, what: string, control: React.ReactNode, onApply: () => void, applyLabel: string,
  ) => (
    <li className="rounded-md border border-[var(--border)] px-3.5 py-3">
      <p className="text-sm font-bold">{title}</p>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{what}</p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        {control}
        <button type="button" disabled={apply.isPending} onClick={onApply} className={primaryBtn}>
          {apply.isPending ? "Applying…" : applyLabel}
        </button>
      </div>
    </li>
  );
  const selectCls = `${inputCls} min-w-0 flex-1`;

  return (
    <Panel id="studio-live" title="ARCHSPHERE LIVE — immersive experience"
      sub="Walk through the design, present it to the client, change it while you watch, and review it together. What is live, what is near-live and what is not built yet is written plainly below — nothing here claims real-time sync, VR or streaming that does not exist.">
      {/* Honest LIVE scope */}
      <p className="mt-3 max-w-3xl text-[13px] leading-relaxed">
        In a review session, you and your client look at the same saved design. Changes appear after a few seconds — not instantly, and not while you watch someone move.
      </p>
      {/* Two plain lists: what a client CAN do in a review session, and
          what they CANNOT do yet. The near-live refresh items belong in the
          CAN list, in plain words — a third "near-live" column read as a
          separate, confusing kind of live. The not-built list stays, word
          for word honest, under its own heading. */}
      <div className="mt-3 grid gap-2 md:grid-cols-2" aria-label="What a client can and cannot do in a review session">
        <div className="rounded-md border border-[color-mix(in_srgb,var(--success)_45%,transparent)] px-3.5 py-3">
          <p className="text-sm font-bold text-[var(--success)]">What a client CAN do in a review session</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
            <li>Walk through the design, inside and outside, room to room</li>
            <li>Go up and down by staircase</li>
            <li>Switch day, dusk and night, and change the lighting</li>
            <li>Try materials and design changes on the real model, and save viewpoints to present</li>
            <li>Join with a code, and leave comments pinned to rooms and viewpoints</li>
            <li>See changes others made after a few seconds — the screen checks on its own, but not instantly</li>
          </ul>
        </div>
        <div className="rounded-md border border-[var(--border)] px-3.5 py-3">
          <p className="text-sm font-bold">What they CANNOT do yet — not built, not claimed</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
            <li>No instant real-time sync: two people do not see each other move</li>
            <li>No shared cursor, no presence indicators</li>
            <li>No voice or video call inside ARCHSPHERE</li>
            <li>No VR, no AR, no streamed experience</li>
          </ul>
        </div>
      </div>

      {/* Presentation mode */}
      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <h4 className="text-sm font-bold">Client presentation mode</h4>
        <p className="mt-0.5 max-w-3xl text-[13px] leading-relaxed text-[var(--dim)]">
          A stepped presentation over the real 3D view above: arrival, interiors, upstairs,
          exploded model and the guided tour. Step through it yourself, or let it play.
          It presents on this screen — sharing your screen with the client happens outside
          ARCHSPHERE, and the panel does not pretend otherwise.
        </p>
        {!presenting ? (
          <button type="button" className={`${primaryBtn} mt-2`}
            onClick={() => { setPresenting(true); goStep(0); }}>
            ▶ Start client presentation
          </button>
        ) : (
          <div className="mt-2 rounded-md border border-[var(--accent)] px-3.5 py-3" role="region" aria-label="Presentation controls">
            <p className="text-xs font-bold text-[var(--accent-soft)]">
              PRESENTING · STEP {step + 1} OF {steps.length}
            </p>
            <p className="mt-1 text-base font-bold leading-snug">{steps[step]?.caption}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button type="button" disabled={step <= 0} onClick={() => goStep(step - 1)} className={`${ghostBtn} disabled:opacity-40`}>← Previous</button>
              <button type="button" disabled={step >= steps.length - 1} onClick={() => goStep(step + 1)} className={`${primaryBtn} disabled:opacity-40`}>Next →</button>
              <button type="button" aria-pressed={autoPlay} onClick={() => setAutoPlay((v) => !v)} className={ghostBtn}>
                {autoPlay ? "❚❚ Pause auto-play" : "▶ Auto-play steps"}
              </button>
              <button type="button" onClick={() => { setPresenting(false); setAutoPlay(false); }} className={ghostBtn}>End presentation</button>
            </div>
            <ol className="mt-2.5 flex flex-wrap gap-1" aria-label="Presentation steps">
              {steps.map((s, i) => (
                <li key={s.caption}>
                  <button type="button" onClick={() => goStep(i)} aria-current={i === step ? "step" : undefined}
                    aria-label={`Step ${i + 1}: ${s.caption}`}
                    className={`min-h-9 min-w-9 rounded-full border px-2 text-[12px] font-bold ${i === step
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                      : "border-[var(--border)] text-[var(--dim)]"}`}>
                    {i + 1}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Day and night, lighting and staircase">
          <span className="text-xs font-semibold text-[var(--dim)]">Light</span>
          {([["midday", "☀ Midday"], ["dusk", "◐ Dusk"], ["night", "☾ Night"]] as const).map(([scenario, label]) => (
            <button key={scenario} type="button" className={ghostBtn}
              onClick={() => liveScene({ scenario })}>{label}</button>
          ))}
          <span className="ml-2 text-xs font-semibold text-[var(--dim)]">Lighting</span>
          <button type="button" className={ghostBtn}
            onClick={() => liveScene({ scenario: "midday", lightMix: { sun: 1.15, warm: 1, cool: 1.1, interior: 0.9 } })}>Bright day</button>
          <button type="button" className={ghostBtn}
            onClick={() => liveScene({ scenario: "dusk", lightMix: { sun: 0.8, warm: 1.25, cool: 0.85, interior: 1.35 } })}>Warm evening</button>
          <button type="button" className={ghostBtn}
            onClick={() => liveScene({ scenario: "night", lightMix: { sun: 0.5, warm: 1.3, cool: 0.7, interior: 1.5 } })}>Night lights</button>
          <span className="ml-2 text-xs font-semibold text-[var(--dim)]">Stairs</span>
          <button type="button" className={ghostBtn} onClick={() => liveScene({ scene: "stairs-down" })}>↓ Down</button>
          <button type="button" className={ghostBtn} onClick={() => liveScene({ scene: "stairs-up" })}>↑ Up the staircase</button>
        </div>
      </div>

      {/* Interactive design changes */}
      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <h4 className="text-sm font-bold">Change the design while you watch</h4>
        <p className="mt-0.5 max-w-3xl text-[13px] leading-relaxed text-[var(--dim)]">
          Every change writes through to the real model — walls, windows, roof, rooms and
          furniture on the record — so drawings, schedules and the walkthrough follow.
          The downstream consequences are identified when you apply, and every change can
          be reverted below. Nothing is silently re-priced.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Field label="Your name (recorded with each change)">
            <input value={author} onChange={(e) => setAuthor(e.target.value)}
              placeholder="e.g. Adaeze Okafor" className={inputCls}
              {...FIELDS.applyLiveDesignChange.author} />
          </Field>
          <Field label="Review session (optional)">
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)}
              className={inputCls} aria-label="Review session for these changes">
              <option value="">No session — just me</option>
              {openSessions.map((s) => (
                <option key={s.id} value={s.id}>{s.name} · code {s.code}</option>
              ))}
            </select>
          </Field>
        </div>
        <ul className="mt-3 grid gap-2 lg:grid-cols-2">
          {changeCard("Exterior wall material",
            "Stone, brick, timber and the other recorded finishes, on every exterior wall.",
            <select value={wallFinish} onChange={(e) => setWallFinish(e.target.value)} className={selectCls} aria-label="Exterior wall material">
              {WALL_FINISHES.map((m) => <option key={m}>{m}</option>)}
            </select>,
            () => apply.mutate({ kind: "exterior_wall", value: wallFinish }), "Apply wall material")}
          {changeCard("Alternative wall colour",
            "Paint colours for the exterior walls, previewed on the model at once.",
            <select value={wallColour} onChange={(e) => setWallColour(e.target.value)} className={selectCls} aria-label="Alternative wall colour">
              {WALL_COLOURS.map((m) => <option key={m}>{m}</option>)}
            </select>,
            () => apply.mutate({ kind: "colour_alternative", value: wallColour }), "Apply colour")}
          {changeCard("Window design",
            "Frame material and glazing on every recorded window. Opening sizes do not move.",
            <select value={windowDesign} onChange={(e) => setWindowDesign(e.target.value)} className={selectCls} aria-label="Window design">
              {WINDOW_DESIGNS.map((m) => <option key={m}>{m}</option>)}
            </select>,
            () => apply.mutate({ kind: "window_design", value: windowDesign }), "Apply window design")}
          {changeCard("Roof finish",
            "The recorded roof element's finish — roof plan, elevations and 3D follow.",
            <select value={roofFinish} onChange={(e) => setRoofFinish(e.target.value)} className={selectCls} aria-label="Roof finish">
              {ROOF_FINISHES.map((m) => <option key={m}>{m}</option>)}
            </select>,
            () => apply.mutate({ kind: "roof_finish", value: roofFinish }), "Apply roof finish")}
          {changeCard("Interior flooring",
            "One room at a time: finish on the plan, the schedule and the walkthrough floor.",
            <>
              <select value={floorRoom} onChange={(e) => setFloorRoom(e.target.value)} className={selectCls} aria-label="Room for flooring">
                <option value="">Choose a room…</option>
                {data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <select value={flooring} onChange={(e) => setFlooring(e.target.value)} className={selectCls} aria-label="Flooring">
                {FLOORINGS.map((m) => <option key={m}>{m}</option>)}
              </select>
            </>,
            () => {
              if (!floorRoom) { setError("Choose the room whose flooring changes first."); return; }
              apply.mutate({ kind: "flooring", value: flooring, targetId: Number(floorRoom) });
            }, "Apply flooring")}
          {changeCard("Lighting design",
            "Recorded on the lighting fittings and previewed in the walkthrough light at once.",
            <select value={lighting} onChange={(e) => setLighting(e.target.value)} className={selectCls} aria-label="Lighting design">
              {LIGHTING_DESIGNS.map((m) => <option key={m}>{m}</option>)}
            </select>,
            () => apply.mutate({ kind: "lighting", value: lighting }), "Apply lighting")}
          <li className="rounded-md border border-[var(--border)] px-3.5 py-3 lg:col-span-2">
            <p className="text-sm font-bold">Reposition furniture</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
              Move a placed furniture piece half a metre at a time, or rotate it — the plan
              and the furnished walkthrough follow.
            </p>
            {furniture.length ? (
              <div className="mt-2 flex flex-wrap items-end gap-1.5">
                <select value={furnitureId} onChange={(e) => setFurnitureId(e.target.value)}
                  className={selectCls} aria-label="Furniture piece to move">
                  <option value="">Choose furniture…</option>
                  {furniture.map((f) => (
                    <option key={f.id} value={f.id}>{f.name} · {f.elementType}</option>
                  ))}
                </select>
                {([["north", "↑ North"], ["south", "↓ South"], ["west", "← West"], ["east", "→ East"], ["rotate", "Rotate 90°"]] as const).map(([dir, label]) => (
                  <button key={dir} type="button" disabled={apply.isPending} className={ghostBtn}
                    onClick={() => {
                      if (!furnitureId) { setError("Choose the furniture piece to move first."); return; }
                      apply.mutate({ kind: "furniture_move", value: dir, targetId: Number(furnitureId) });
                    }}>
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[13px] text-[var(--dim)]">
                No placed furniture on this project yet — furnish a room in Studio and it can
                be moved from here.
              </p>
            )}
          </li>
        </ul>
        {consequences.length > 0 && (
          <div className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--amber)_50%,transparent)] px-3.5 py-3" role="status">
            <p className="text-sm font-bold">Downstream consequences of that change</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
              {consequences.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}
      </div>

      {/* Collaborative review feed (polling) */}
      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-bold">Collaborative design review</h4>
          <span className="rounded-full bg-[color-mix(in_srgb,var(--amber)_18%,transparent)] px-2.5 py-1 text-[11px] font-bold uppercase text-[var(--warning-text)]">
            Near-live · automatic refresh
          </span>
          <span className="text-xs text-[var(--dim)]" role="status">
            {live.data
              ? `Last updated ${fmtTime(live.data.serverTime)}${autoRefresh ? " · re-reading every 5 seconds" : " · automatic refresh off"}`
              : live.isLoading ? "Loading the review feed…" : "The review feed could not be loaded."}
          </span>
          <span className="ml-auto flex gap-1.5">
            <button type="button" aria-pressed={autoRefresh} onClick={() => setAutoRefresh((v) => !v)} className={ghostBtn}>
              {autoRefresh ? "Pause auto-refresh" : "Resume auto-refresh"}
            </button>
            <button type="button" onClick={() => { live.refetch(); refreshAll(); }} className={ghostBtn}>Refresh now</button>
          </span>
        </div>
        <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[var(--dim)]">
          Open or join a session with its code in Workflow → ARCHSPHERE Live below, then
          comment and change the design here. Everyone with this project open sees new
          participants, comments, viewpoints and design changes within a few seconds —
          proved by the timestamps. Nobody sees anyone else's cursor or camera move;
          that needs the real-time service assessed below.
        </p>
        <button type="button" className={`${ghostBtn} mt-2`}
          onClick={() => document.getElementById("workflow-live")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
          Open / join a session with a code ↓
        </button>

        <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
          <div>
            <p className="text-[13px] font-bold">Sessions &amp; participants</p>
            {(live.data?.sessions.length ?? 0) === 0 ? (
              <Empty title="No review sessions yet">Open the first session below and share its code.</Empty>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {live.data!.sessions.map((s) => (
                  <li key={s.id} className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">
                    <span className="font-bold">{s.name}</span>{" "}
                    <span className="font-mono font-bold text-[var(--accent-soft)]">Code {s.code}</span>{" "}
                    <span className="text-xs font-bold">{s.status === "open" ? "OPEN" : "CLOSED"}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
                      {s.participants.length
                        ? s.participants.map((pt) => `${pt.name} (${pt.role})`).join(", ")
                        : "No participants yet — share the code."}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[13px] font-bold">Saved viewpoints</p>
            {(live.data?.viewpoints.length ?? 0) === 0 ? (
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                None saved yet — frame a view in the 3D view above and save it there.
              </p>
            ) : (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {live.data!.viewpoints.map((v) => (
                  <li key={v.id} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--dim)]">
                    {v.name}{v.light ? ` · ${v.light}` : ""}{v.floor != null ? ` · floor ${v.floor}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="text-[13px] font-bold">Latest comments</p>
            {(live.data?.comments.length ?? 0) === 0 ? (
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                No comments yet — leave the first one below, pinned to a room.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {live.data!.comments.slice(0, 6).map((c) => (
                  <li key={c.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm">
                    <span className="font-bold">{c.authorName}</span>
                    {c.roomName ? <> on <span className="font-bold text-[var(--accent-soft)]">{c.roomName}</span></> : null}
                    <span className="text-xs text-[var(--dim)]"> · {fmtTime(c.createdAt)} · {c.status}</span>
                    <span className="mt-0.5 block break-words leading-relaxed">“{c.body}”</span>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={submitComment} className="mt-3 grid gap-2">
              <Field label="Pin the comment to">
                <select value={commentRoom} onChange={(e) => setCommentRoom(e.target.value)}
                  className={inputCls} aria-label="Room for this comment">
                  <option value="">Whole project / this presentation</option>
                  {data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Field>
              <Field label="Comment">
                <input value={commentBody} onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="I like this kitchen / Change this window" className={inputCls}
                  {...FIELDS.addReviewComment.body} />
              </Field>
              <button type="submit" disabled={addComment.isPending} className={primaryBtn}>
                {addComment.isPending ? "Saving…" : "Leave comment for the session"}
              </button>
            </form>
          </div>
        </div>

        <p className="mt-4 text-[13px] font-bold">Design changes in this review</p>
        {(live.data?.designChanges.length ?? 0) === 0 ? (
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            None yet — apply one above and it is recorded here, with its consequences,
            for everyone in the session.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {live.data!.designChanges.map((c) => (
              <li key={c.id} className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{KIND_LABEL[c.kind] ?? c.kind} — {c.targetLabel}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${c.status === "applied"
                    ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]"
                    : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>{c.status}</span>
                  <span className="text-xs text-[var(--dim)]">
                    {c.author ? `by ${c.author} · ` : ""}{fmtTime(c.createdAt)}
                  </span>
                  {c.status === "applied" && (
                    <button type="button" disabled={revert.isPending}
                      onClick={() => revert.mutate(c.id)}
                      className="ml-auto min-h-9 rounded-md border border-[var(--border)] px-3 text-[13px] font-semibold">
                      Revert this change
                    </button>
                  )}
                </span>
                <span className="mt-0.5 block break-words text-[13px] text-[var(--dim)]">
                  {c.beforeValue} → {c.afterValue}
                </span>
                {c.consequences.length > 0 && (
                  <details className="explain">
                    <summary>Downstream consequences ({c.consequences.length})</summary>
                    <ul className="list-disc space-y-1 pb-1 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
                      {c.consequences.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Sync-route + VR assessment */}
      <details className="explain mt-3 border-t border-[var(--border)] pt-1">
        <summary>Real-time sync and VR — the honest assessment, before anything is built</summary>
        <div className="space-y-3 pb-2 text-[13px] leading-relaxed text-[var(--dim)]">
          <p>
            <strong className="text-[var(--text)]">What exists today:</strong> automatic-refresh
            polling (above). No new service, no extra cost, works on every phone — but updates
            land within a few seconds, and there is no shared cursor, presence or camera-follow.
          </p>
          <p>
            <strong className="text-[var(--text)]">Option A — a managed real-time service</strong>{" "}
            (hosted WebSockets with rooms and presence). What it changes: instant comments,
            shared cursors, “follow the presenter” camera, presence avatars. What it needs:
            a provider account chosen and paid for by the founder, a monthly cost that depends
            on the provider and usage (no price is quoted here because none has been chosen),
            server integration, and testing with two live sessions before any “real-time”
            claim. This is the recommended route when instant collaboration matters.
          </p>
          <p>
            <strong className="text-[var(--text)]">Option B — peer-to-peer (WebRTC).</strong>{" "}
            What it changes: direct device-to-device sync and possible voice/video. What it
            needs: a signalling service plus TURN relay servers for real-world networks —
            more moving parts and running cost than Option A for the same collaboration
            features. Not recommended first.
          </p>
          <p>
            <strong className="text-[var(--text)]">VR / AR assessment:</strong> the browser
            route is WebXR. It needs a headset or AR-capable phone, a VR rendering mode built
            for comfort (teleport movement, frame-rate budget), and testing on real hardware
            before any claim. A phone “look around by moving the phone” mode is feasible
            sooner than full VR. Neither exists in ARCHSPHERE today.
          </p>
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={() => void checkWebXr()} className={ghostBtn}>
              Check this device for WebXR (VR/AR)
            </button>
            {xrResult && <p className="min-w-0 flex-1 break-words" role="status">{xrResult}</p>}
          </div>
          <p>
            Decision needed from the founder before building either: choose and fund a
            real-time provider (Option A), or keep near-live polling. Until then, ARCHSPHERE
            LIVE stays exactly as labelled at the top of this panel.
          </p>
        </div>
      </details>

      <ErrorLine error={error} />
      {done && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{done}</p>}
    </Panel>
  );
}
