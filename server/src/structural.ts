/**
 * Preliminary 2D linear-elastic frame analysis (direct stiffness method).
 *
 * This is a genuine analysis path, not a closed-form lookup: a planar frame
 * of prismatic members is assembled into a global stiffness matrix, solved
 * for nodal displacements, and member end forces, reactions, shear/moment
 * diagrams and deflections are recovered from the solution. It is checked
 * against closed-form solutions in the acceptance tests (simply supported
 * beam under uniform load, cantilever under a tip load).
 *
 * Units are SI throughout and are carried in the input/output: lengths in
 * metres, forces in kN, moments in kNm, E in kN/m², I in m⁴, A in m²,
 * deflections in millimetres. Loads are vertical (gravity) unless a nodal
 * force is given explicitly.
 *
 * Limits, stated on every result: first-order linear-elastic only — no
 * second-order (P-delta) effects, no buckling check, no dynamic, wind or
 * seismic actions, no cracked-section or nonlinear behaviour, no member
 * design or reinforcement sizing. Results are PRELIMINARY and are never
 * certified engineering; a licensed structural engineer must verify them
 * before they are used for construction.
 */

export type FrameNode = { id: string; x: number; y: number };
export type FrameMember = {
  id: string; from: string; to: string;
  /** Young's modulus, kN/m². */
  E: number;
  /** Second moment of area, m⁴. */
  I: number;
  /** Cross-sectional area, m². */
  A: number;
};
export type SupportType = "pin" | "fixed" | "rollerX" | "rollerY";
export type FrameSupport = { nodeId: string; type: SupportType };
export type FrameNodeLoad = { nodeId: string; fx?: number; fy?: number; m?: number };
export type FrameMemberLoad =
  | { memberId: string; kind: "udl"; w: number }
  | { memberId: string; kind: "point"; p: number; at: number };

export type FrameInput = {
  nodes: FrameNode[];
  members: FrameMember[];
  supports: FrameSupport[];
  nodeLoads?: FrameNodeLoad[];
  memberLoads?: FrameMemberLoad[];
};

export type MemberResult = {
  id: string;
  axialStart: number; axialEnd: number;
  shearStart: number; shearEnd: number;
  momentStart: number; momentEnd: number;
  maxMoment: number; maxMomentAt: number;
  maxShear: number;
  maxDeflectionMm: number; maxDeflectionAt: number;
  samples: { x: number; moment: number; shear: number; deflectionMm: number }[];
};

/** Serviceability check of one member's transverse deflection against
 * the common L/250 and L/360 guidance limits. These are guidance
 * limits, not a code check: the project code and the member's use
 * decide the real limit, and a licensed engineer must confirm it. */
export type DeflectionCheck = {
  memberId: string;
  spanM: number;
  maxDeflectionMm: number;
  limitMm250: number;
  limitMm360: number;
  /** span / deflection, e.g. 2625 means L/2625 — higher is stiffer; null when the member does not deflect. */
  ratio250: number | null;
  ratio360: number | null;
  passes250: boolean;
  passes360: boolean;
};

export type FrameResult = {
  nodes: { id: string; uxMm: number; uyMm: number; rotationMrad: number }[];
  reactions: { nodeId: string; fx: number; fy: number; m: number }[];
  members: MemberResult[];
  maxDeflectionMm: number;
  deflectionChecks: DeflectionCheck[];
  deflectionBasis: string;
  equilibrium: { appliedFx: number; appliedFy: number; reactionFx: number; reactionFy: number; residualKN: number };
  method: string;
};

/** One load case: the loads that belong together (e.g. all dead loads). */
export type LoadCase = {
  name: string;
  nodeLoads?: FrameNodeLoad[];
  memberLoads?: FrameMemberLoad[];
};

/** One combination: a named set of factors, one per load case. */
export type LoadCombination = {
  name: string;
  factors: Record<string, number>;
};

export type CombinationResult = { name: string; result: FrameResult };

export type MemberEnvelope = {
  id: string;
  maxMoment: number;
  minMoment: number;
  maxShear: number;
  minShear: number;
  maxDeflectionMm: number;
  governingCombination: string;
};

export type CombinationEnvelope = {
  combinations: CombinationResult[];
  envelope: MemberEnvelope[];
};

function solveDense(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[pivot]![col]!)) pivot = r;
    if (Math.abs(M[pivot]![col]!) < 1e-9) {
      throw new Error("The frame is unstable with these supports — it has a mechanism. Add or change a support and run it again.");
    }
    if (pivot !== col) { const t = M[col]!; M[col] = M[pivot]!; M[pivot] = t; }
    const div = M[col]![col]!;
    for (let r = col + 1; r < n; r++) {
      const f = M[r]![col]! / div;
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r]![c]! -= f * M[col]![c]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r]![n]!;
    for (let c = r + 1; c < n; c++) s -= M[r]![c]! * x[c]!;
    x[r] = s / M[r]![r]!;
  }
  return x;
}

const round = (v: number, d = 3) => {
  const f = 10 ** d;
  return Math.round(v * f) / f;
};

/** Fixed-end force vector (local coords) for a member's transverse loads. */
function fixedEndForces(
  L: number, cos: number, sin: number, loads: FrameMemberLoad[],
): { fe: number[]; qTrans: number; udlW: number } {
  // Vertical load w (kN/m, downward positive) resolves into local
  // transverse q = -w * cos(theta) (local +y is 90° CCW from the member).
  let qTrans = 0;
  let udlW = 0;
  for (const ld of loads) {
    if (ld.kind === "udl") { qTrans += -ld.w * cos; udlW += ld.w; }
  }
  // Equivalent nodal loads for a uniform transverse load q (local +y):
  // [0, qL/2, qL²/12, 0, qL/2, -qL²/12].
  const fe = [0, (qTrans * L) / 2, (qTrans * L * L) / 12, 0, (qTrans * L) / 2, (-qTrans * L * L) / 12];
  // Axial component of a vertical UDL on an inclined member is ignored:
  // members are expected near-horizontal or near-vertical, and the solver
  // says so in its method note when a member is inclined.
  void sin;
  return { fe, qTrans, udlW };
}

/** Fixed-fixed transverse deflection (m) at position x from local transverse loads. */
function fixedDeflection(x: number, L: number, EI: number, loads: FrameMemberLoad[], cos: number): number {
  let d = 0;
  for (const ld of loads) {
    if (ld.kind === "udl") {
      const q = -ld.w * cos; // local +y
      d += (q * x * x * (L - x) * (L - x)) / (24 * EI);
    } else {
      const P = -ld.p * cos;
      const a = ld.at * L, b = L - a;
      if (x <= a) d += (P * b * b * x * x * (3 * a * L - 3 * a * x - b * x)) / (6 * EI * L * L * L);
      else d += (P * a * a * (L - x) * (L - x) * (3 * b * L - 3 * b * (L - x) - a * (L - x))) / (6 * EI * L * L * L);
    }
  }
  return d;
}

export function analyseFrame(input: FrameInput): FrameResult {
  const nodes = input.nodes;
  const nodeIndex = new Map(nodes.map((nd, i) => [nd.id, i]));
  if (nodes.length < 2) throw new Error("A frame needs at least two nodes.");
  if (!input.members.length) throw new Error("A frame needs at least one member.");
  const dof = nodes.length * 3;
  const K: number[][] = Array.from({ length: dof }, () => new Array<number>(dof).fill(0));
  const F = new Array<number>(dof).fill(0);

  // Nodal loads (kN, kNm; fy negative is downward).
  for (const ld of input.nodeLoads ?? []) {
    const i = nodeIndex.get(ld.nodeId);
    if (i == null) throw new Error(`Load refers to unknown node ${ld.nodeId}.`);
    F[i * 3]! += ld.fx ?? 0;
    F[i * 3 + 1]! += ld.fy ?? 0;
    F[i * 3 + 2]! += ld.m ?? 0;
  }

  type MemberCalc = {
    m: FrameMember; i: number; j: number; L: number; cos: number; sin: number;
    kLocal: number[][]; feLocal: number[]; uLocal: number[];
    qTrans: number; loads: FrameMemberLoad[];
  };
  const calcs: MemberCalc[] = [];

  for (const m of input.members) {
    const i = nodeIndex.get(m.from), j = nodeIndex.get(m.to);
    if (i == null || j == null) throw new Error(`Member ${m.id} refers to an unknown node.`);
    const ni = nodes[i]!, nj = nodes[j]!;
    const dx = nj.x - ni.x, dy = nj.y - ni.y;
    const L = Math.hypot(dx, dy);
    if (L < 0.05) throw new Error(`Member ${m.id} is too short (${L.toFixed(2)} m).`);
    if (!(m.E > 0 && m.I > 0 && m.A > 0)) throw new Error(`Member ${m.id} needs positive E, I and A.`);
    const cos = dx / L, sin = dy / L;
    const EA = m.E * m.A, EI = m.E * m.I;
    const kLocal = [
      [EA / L, 0, 0, -EA / L, 0, 0],
      [0, 12 * EI / L ** 3, 6 * EI / L ** 2, 0, -12 * EI / L ** 3, 6 * EI / L ** 2],
      [0, 6 * EI / L ** 2, 4 * EI / L, 0, -6 * EI / L ** 2, 2 * EI / L],
      [-EA / L, 0, 0, EA / L, 0, 0],
      [0, -12 * EI / L ** 3, -6 * EI / L ** 2, 0, 12 * EI / L ** 3, -6 * EI / L ** 2],
      [0, 6 * EI / L ** 2, 2 * EI / L, 0, -6 * EI / L ** 2, 4 * EI / L],
    ];
    const loads = (input.memberLoads ?? []).filter((l) => l.memberId === m.id);
    for (const ld of loads) {
      if (ld.kind === "point" && (ld.at < 0 || ld.at > 1)) throw new Error(`Point load on ${m.id} needs a position between 0 and 1 along the member.`);
    }
    const { fe } = fixedEndForces(L, cos, sin, loads);
    // Transform: T maps local DOFs to global; K_global = Tᵀ k_local T.
    const T = [
      [cos, sin, 0, 0, 0, 0],
      [-sin, cos, 0, 0, 0, 0],
      [0, 0, 1, 0, 0, 0],
      [0, 0, 0, cos, sin, 0],
      [0, 0, 0, -sin, cos, 0],
      [0, 0, 0, 0, 0, 1],
    ];
    const idx = [i * 3, i * 3 + 1, i * 3 + 2, j * 3, j * 3 + 1, j * 3 + 2];
    for (let a = 0; a < 6; a++) {
      for (let b = 0; b < 6; b++) {
        let v = 0;
        for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) v += T[p]![a]! * kLocal[p]![q]! * T[q]![b]!;
        K[idx[a]!]![idx[b]!]! += v;
      }
      // Equivalent nodal loads: the distributed loads act on the structure,
      // so their equivalent vector is ADDED to the global load vector.
      let feG = 0;
      for (let p = 0; p < 6; p++) feG += T[p]![a]! * fe[p]!;
      F[idx[a]!]! += feG;
    }
    calcs.push({ m, i, j, L, cos, sin, kLocal, feLocal: fe, uLocal: [0, 0, 0, 0, 0, 0], qTrans: 0, loads });
  }

  // Restrained DOFs.
  const restrained = new Set<number>();
  for (const s of input.supports) {
    const i = nodeIndex.get(s.nodeId);
    if (i == null) throw new Error(`Support refers to unknown node ${s.nodeId}.`);
    if (s.type === "pin" || s.type === "fixed") { restrained.add(i * 3); restrained.add(i * 3 + 1); }
    if (s.type === "fixed") restrained.add(i * 3 + 2);
    if (s.type === "rollerX") restrained.add(i * 3 + 1); // free in x, restrained in y
    if (s.type === "rollerY") restrained.add(i * 3); // free in y, restrained in x
  }
  if (!input.supports.length) throw new Error("A frame needs at least one support.");
  const free = Array.from({ length: dof }, (_, k) => k).filter((k) => !restrained.has(k));
  const Kf = free.map((r) => free.map((c) => K[r]![c]!));
  const Ff = free.map((r) => F[r]!);
  const uf = solveDense(Kf, Ff);
  const u = new Array<number>(dof).fill(0);
  free.forEach((d, k) => { u[d] = uf[k]!; });

  // Reactions: R = K·u − F at restrained DOFs.
  const reactions = input.supports.map((s) => {
    const i = nodeIndex.get(s.nodeId)!;
    const idx = [i * 3, i * 3 + 1, i * 3 + 2];
    const r = idx.map((d) => {
      let v = 0;
      for (let c = 0; c < dof; c++) v += K[d]![c]! * u[c]!;
      return v - F[d]!;
    });
    return { nodeId: s.nodeId, fx: round(r[0]!, 3), fy: round(r[1]!, 3), m: round(r[2]!, 3) };
  });

  // Member end forces and diagrams.
  const members: MemberResult[] = [];
  const rawMaxDeflections: number[] = [];
  let maxDeflectionMm = 0;
  for (const c of calcs) {
    const idx = [c.i * 3, c.i * 3 + 1, c.i * 3 + 2, c.j * 3, c.j * 3 + 1, c.j * 3 + 2];
    const uG = idx.map((d) => u[d]!);
    const T = [
      [c.cos, c.sin, 0, 0, 0, 0],
      [-c.sin, c.cos, 0, 0, 0, 0],
      [0, 0, 1, 0, 0, 0],
      [0, 0, 0, c.cos, c.sin, 0],
      [0, 0, 0, -c.sin, c.cos, 0],
      [0, 0, 0, 0, 0, 1],
    ];
    const uLocal = T.map((row) => row.reduce((s, v, k) => s + v * uG[k]!, 0));
    const EI = c.m.E * c.m.I;
    // Member end forces (internal, acting on the element): k·u − fe gives
    // the forces the joints apply to the element. Internal shear/moment
    // with the sagging-positive beam convention are:
    // V(0) = f_y(i), M(0) = −f_θ(i), V(L) = −f_y(j), M(L) = f_θ(j);
    // axial is tensile-positive, so N = −f_x(i) = f_x(j).
    const f = c.kLocal.map((row, r) => row.reduce((s, v, k) => s + v * uLocal[k]!, 0) - c.feLocal[r]!);
    const [axialI, shearI, momentI, axialJ, shearJ, momentJ] = [-f[0]!, f[1]!, -f[2]!, f[3]!, -f[4]!, f[5]!] as [number, number, number, number, number, number];
    // Internal diagrams: transverse load q (local +y, kN/m) and point loads.
    const q = -((c.loads.filter((l) => l.kind === "udl") as { w: number }[]).reduce((s, l) => s + l.w, 0)) * c.cos;
    const points = (c.loads.filter((l) => l.kind === "point") as { p: number; at: number }[])
      .map((l) => ({ p: -l.p * c.cos, at: l.at * c.L }));
    const samples: MemberResult["samples"] = [];
    let maxMoment = 0, maxMomentAt = 0, maxShear = 0, maxD = 0, maxDAt = 0;
    for (let sIdx = 0; sIdx <= 10; sIdx++) {
      const x = (c.L * sIdx) / 10;
      // Shear/moment from the start end: V(x) = V_i + q·x − ΣP (x > a);
      // M(x) = M_i + V_i·x + q·x²/2 − ΣP·(x − a).
      let V = shearI + q * x;
      let M = momentI + shearI * x + (q * x * x) / 2;
      for (const pt of points) if (x > pt.at) { V += pt.p; M += pt.p * (x - pt.at); }
      // Deflection: Hermitian interpolation of end transverse
      // displacements/rotations plus the fixed-fixed load deflection.
      const xi = x / c.L;
      const h1 = 1 - 3 * xi * xi + 2 * xi ** 3;
      const h2 = xi * (1 - xi) ** 2 * c.L;
      const h3 = 3 * xi * xi - 2 * xi ** 3;
      const h4 = xi * xi * (xi - 1) * c.L;
      const dHermite = h1 * uLocal[1]! + h2 * uLocal[2]! + h3 * uLocal[4]! + h4 * uLocal[5]!;
      const dFixed = fixedDeflection(x, c.L, EI, c.loads, c.cos);
      const dMm = (dHermite + dFixed) * 1000;
      if (Math.abs(M) > Math.abs(maxMoment)) { maxMoment = M; maxMomentAt = x; }
      if (Math.abs(V) > Math.abs(maxShear)) maxShear = V;
      if (Math.abs(dMm) > Math.abs(maxD)) { maxD = dMm; maxDAt = x; }
      samples.push({ x: round(x, 3), moment: round(M, 3), shear: round(V, 3), deflectionMm: round(dMm, 2) });
    }
    maxDeflectionMm = Math.max(maxDeflectionMm, Math.abs(maxD));
    rawMaxDeflections.push(maxD);
    members.push({
      id: c.m.id,
      axialStart: round(axialI, 3), axialEnd: round(axialJ, 3),
      shearStart: round(shearI, 3), shearEnd: round(shearJ, 3),
      momentStart: round(momentI, 3), momentEnd: round(momentJ, 3),
      maxMoment: round(maxMoment, 3), maxMomentAt: round(maxMomentAt, 3),
      maxShear: round(maxShear, 3),
      maxDeflectionMm: round(maxD, 2), maxDeflectionAt: round(maxDAt, 3),
      samples,
    });
  }

  const appliedFx = (input.nodeLoads ?? []).reduce((s, l) => s + (l.fx ?? 0), 0);
  const appliedFy = (input.nodeLoads ?? []).reduce((s, l) => s + (l.fy ?? 0), 0)
    - (input.memberLoads ?? []).reduce((s, l) => s + (l.kind === "udl" ? l.w * (calcs.find((c) => c.m.id === l.memberId)?.L ?? 0) : l.p), 0);
  const reactionFx = reactions.reduce((s, r) => s + r.fx, 0);
  const reactionFy = reactions.reduce((s, r) => s + r.fy, 0);
  const residualKN = Math.hypot(appliedFx + reactionFx, appliedFy + reactionFy);

  // Serviceability checks: each member's transverse deflection against
  // the common L/250 and L/360 guidance limits.
  const deflectionChecks: DeflectionCheck[] = calcs.map((c, idx) => {
    const m = members[idx]!;
    const d = Math.abs(rawMaxDeflections[idx] ?? m.maxDeflectionMm);
    const spanMm = c.L * 1000;
    const limit250 = spanMm / 250;
    const limit360 = spanMm / 360;
    return {
      memberId: c.m.id,
      spanM: round(c.L, 3),
      maxDeflectionMm: m.maxDeflectionMm,
      limitMm250: round(limit250, 2),
      limitMm360: round(limit360, 2),
      ratio250: d > 0.001 ? Math.round(spanMm / d) : null,
      ratio360: d > 0.001 ? Math.round(spanMm / d) : null,
      passes250: d <= limit250,
      passes360: d <= limit360,
    };
  });

  return {
    nodes: nodes.map((nd, i) => ({
      id: nd.id,
      uxMm: round(u[i * 3]! * 1000, 2),
      uyMm: round(u[i * 3 + 1]! * 1000, 2),
      rotationMrad: round(u[i * 3 + 2]! * 1000, 2),
    })),
    reactions,
    members,
    maxDeflectionMm: round(maxDeflectionMm, 2),
    deflectionChecks,
    deflectionBasis: "Common serviceability guidance (L/250, L/360) applied to each member's transverse deflection. Guidance only — the project code and the member's use decide the real limit; a licensed structural engineer must confirm it. Not a code check, never certified.",
    equilibrium: {
      appliedFx: round(appliedFx, 3), appliedFy: round(appliedFy, 3),
      reactionFx: round(reactionFx, 3), reactionFy: round(reactionFy, 3),
      residualKN: round(residualKN, 4),
    },
    method: "First-order linear-elastic frame analysis by the direct stiffness method (3 DOF per node, prismatic members, no shear deformation). Gravity loads only; inclined members carry their vertical UDL resolved into local transverse load. No P-delta, buckling, dynamic or seismic effects. PRELIMINARY — not certified engineering.",
  };
}

/**
 * Load combinations over named load cases. Each combination scales each
 * case by its factor and runs the same first-order solver, then the
 * envelope takes the worst moment, shear and deflection per member
 * across all combinations, naming the combination that governs.
 * The base frame's own loads are the permanent (dead) loads; cases add
 * on top. Factors are the designer's — e.g. ULS 1.35 × Dead + 1.5 ×
 * Live, SLS 1.0 × Dead + 1.0 × Live — and are stored with the result.
 */
export function analyseLoadCombinations(
  base: FrameInput,
  cases: LoadCase[],
  combinations: LoadCombination[],
): CombinationEnvelope {
  if (!cases.length) throw new Error("At least one load case is needed for combinations.");
  if (!combinations.length) throw new Error("At least one combination is needed.");
  const known = new Set(cases.map((c) => c.name));
  for (const combo of combinations) {
    for (const name of Object.keys(combo.factors)) {
      if (!known.has(name)) throw new Error(`Combination "${combo.name}" refers to unknown load case "${name}".`);
    }
  }
  const scaleLoads = <T extends { [k: string]: unknown }>(loads: T[] | undefined, f: number): T[] =>
    (loads ?? []).map((l) => {
      const out = { ...l } as Record<string, unknown>;
      for (const k of ["fx", "fy", "m", "w", "p"]) if (typeof out[k] === "number") out[k] = (out[k] as number) * f;
      return out as T;
    });
  const results: CombinationResult[] = combinations.map((combo) => {
    const nodeLoads = [...(base.nodeLoads ?? [])];
    const memberLoads = [...(base.memberLoads ?? [])];
    for (const c of cases) {
      const f = combo.factors[c.name] ?? 0;
      if (f === 0) continue;
      nodeLoads.push(...scaleLoads(c.nodeLoads, f));
      memberLoads.push(...scaleLoads(c.memberLoads, f));
    }
    return { name: combo.name, result: analyseFrame({ ...base, nodeLoads, memberLoads }) };
  });
  const envelope: MemberEnvelope[] = (base.members).map((m) => {
    let maxMoment = -Infinity, minMoment = Infinity, maxShear = 0, maxDeflectionMm = 0;
    let governing = combinations[0]!.name;
    let governingAbs = -Infinity;
    for (const { name, result } of results) {
      const mr = result.members.find((x) => x.id === m.id);
      if (!mr) continue;
      const sampleMin = Math.min(...mr.samples.map((s) => s.moment), mr.momentStart, mr.momentEnd);
      const sampleMax = Math.max(...mr.samples.map((s) => s.moment), mr.momentStart, mr.momentEnd);
      maxMoment = Math.max(maxMoment, sampleMax, mr.maxMoment);
      minMoment = Math.min(minMoment, sampleMin);
      maxShear = Math.max(maxShear, Math.abs(mr.maxShear), Math.abs(mr.shearStart), Math.abs(mr.shearEnd));
      maxDeflectionMm = Math.max(maxDeflectionMm, Math.abs(mr.maxDeflectionMm));
      const abs = Math.max(Math.abs(sampleMax), Math.abs(sampleMin));
      if (abs > governingAbs) { governingAbs = abs; governing = name; }
    }
    return {
      id: m.id,
      maxMoment: round(maxMoment, 3), minMoment: round(minMoment, 3),
      maxShear: round(maxShear, 3), minShear: round(-maxShear, 3),
      maxDeflectionMm: round(maxDeflectionMm, 2),
      governingCombination: governing,
    };
  });
  return { combinations: results, envelope };
}
