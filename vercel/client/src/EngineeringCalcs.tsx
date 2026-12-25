import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { gfaOf, siteMetrics, type Detail } from "./analysis";
import { DeleteBtn, Empty, ErrorLine, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn, FIELDS } from "./ui";
import { InfoItem } from "./DivisionChrome";
import { OpsHeading, pill, useOps, useOpsInvalidate } from "./ops";
import { downloadFile, slugName } from "./tools";
import { FrameAnalysis } from "./FrameAnalysis";

/**
 * Preliminary engineering calculation sheets for every discipline.
 *
 * These are transparent arithmetic with the formula on screen and every
 * assumption editable — the sizing a designer does before the engineer
 * opens the analysis package. They are never certified design: a sheet
 * says so, checking one needs a named person, and nothing here feeds an
 * approval record automatically.
 */

type Input = { key: string; label: string; unit: string; def: (c: Ctx) => number; hint?: string };
type Ctx = { gfa: number; floors: number; plot: number; rooms: number; baths: number };
type Result = [string, string, string];
type CalcDef = {
  id: string; discipline: string; name: string; what: string; method: string;
  assumptions: string; references: string;
  inputs: Input[]; run: (v: Record<string, number>) => Result[];
};
const STD_REF = "Verify against the codes adopted in the project jurisdiction (e.g. Eurocodes / BS, ACI/ASCE, local building code) — this sheet names no code as satisfied.";

const n = (x: number, d = 1) => x.toLocaleString("en-GB", { maximumFractionDigits: d, minimumFractionDigits: 0 });

const CALCS: CalcDef[] = [
  {
    id: "column-foundation", discipline: "Structural", name: "Column load & pad footing",
    what: "Take-down for one column and the pad it needs on the recorded soil.",
    method: "Service load = tributary area × floors × (dead + imposed), plus column self-weight. Ultimate uses 1.4DL + 1.6IL. Pad area = service load ÷ allowable bearing pressure — the bearing figure must come from a soil investigation, not a guess.",
    assumptions: "Loads are uniformly distributed over the tributary area; no moments, wind or seismic actions; soil is uniform at foundation depth.",
    references: "Soil investigation report for bearing pressure; Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "trib", label: "Tributary area per floor", unit: "m²", def: (c) => Math.max(9, Math.round((c.gfa / Math.max(1, c.floors)) / 8) || 16) },
      { key: "floors", label: "Floors carried", unit: "no.", def: (c) => Math.max(1, c.floors) },
      { key: "dead", label: "Dead load (slab, finishes, walls)", unit: "kN/m²", def: () => 7.5, hint: "150mm slab + finishes + partitions is typically 6.5–8.5" },
      { key: "imposed", label: "Imposed load", unit: "kN/m²", def: () => 2, hint: "Residential 1.5–2.0, offices 2.5–3.0" },
      { key: "roof", label: "Roof load", unit: "kN/m²", def: () => 2 },
      { key: "bearing", label: "Allowable bearing pressure", unit: "kN/m²", def: () => 150, hint: "From the soil report. Soft clay can be under 75" },
      { key: "depth", label: "Foundation depth", unit: "m", def: () => 1.5 },
    ],
    run: (v) => {
      const floors = Math.max(1, v.floors!);
      const dl = v.trib! * (floors * v.dead! + v.roof!);
      const il = v.trib! * floors * v.imposed!;
      const self = floors * 3.2 * 0.23 * 0.23 * 25;
      const service = dl + il + self;
      const ultimate = 1.4 * (dl + self) + 1.6 * il;
      const area = service / Math.max(1, v.bearing!);
      const side = Math.ceil(Math.sqrt(area) * 10) / 10;
      const thickness = Math.max(0.3, Math.ceil(((side - 0.23) / 2 / 2.5) * 20) / 20);
      return [
        ["Service load on the column", `${n(service, 0)} kN`, `Dead ${n(dl, 0)} + imposed ${n(il, 0)} + self-weight ${n(self, 0)} kN`],
        ["Ultimate design load", `${n(ultimate, 0)} kN`, "1.4DL + 1.6IL, before moments and eccentricity"],
        ["Pad area needed", `${n(area, 2)} m²`, `At ${n(v.bearing!, 0)} kN/m² allowable bearing`],
        ["Suggested square pad", `${n(side, 1)} × ${n(side, 1)} m`, `Rounded up; bearing pressure then ${n(service / (side * side), 0)} kN/m²`],
        ["Indicative pad thickness", `${n(thickness * 1000, 0)} mm`, "Rule of thumb only — punching shear decides it properly"],
        ["Excavation for this pad", `${n((side + 0.6) ** 2 * v.depth!, 1)} m³`, "Including 300mm working space each side"],
        ["Concrete in pad + starter", `${n(side * side * thickness + 0.23 * 0.23 * v.depth!, 2)} m³`, "Excludes blinding and ground beams"],
      ];
    },
  },
  {
    id: "slab-beam", discipline: "Structural", name: "Slab & beam depths",
    what: "Span-to-depth sizing so the floor zone is right before services are coordinated.",
    method: "Span/effective-depth ratios for deflection control, then cover and bar allowance added. Continuous spans earn a shallower section; cantilevers don't.",
    assumptions: "Regular grid, no openings or point loads on the slab; deflection governs, strength checked separately.",
    references: "Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "slabSpan", label: "Slab span (shorter direction)", unit: "m", def: () => 4 },
      { key: "slabRatio", label: "Slab span/depth ratio", unit: "—", def: () => 26, hint: "20 simply supported, 26 continuous, 7 cantilever" },
      { key: "beamSpan", label: "Beam span", unit: "m", def: () => 5 },
      { key: "beamRatio", label: "Beam span/depth ratio", unit: "—", def: () => 15, hint: "12–15 main beams, 15–18 secondary" },
      { key: "cover", label: "Cover + bar allowance", unit: "mm", def: () => 35 },
      { key: "floorToFloor", label: "Floor to floor height", unit: "m", def: () => 3.2 },
      { key: "services", label: "Services & ceiling zone", unit: "mm", def: () => 450 },
    ],
    run: (v) => {
      const slab = Math.max(125, Math.ceil((v.slabSpan! * 1000 / v.slabRatio! + v.cover!) / 25) * 25);
      const beam = Math.ceil((v.beamSpan! * 1000 / v.beamRatio! + v.cover!) / 50) * 50;
      const clear = v.floorToFloor! * 1000 - beam - v.services!;
      return [
        ["Slab thickness", `${n(slab, 0)} mm`, slab <= 150 ? "Standard solid slab territory" : "Consider ribs or a flat slab with drops"],
        ["Beam depth overall", `${n(beam, 0)} mm`, `Downstand below slab ${n(beam - slab, 0)} mm`],
        ["Indicative beam width", `${n(Math.max(225, Math.round(beam / 2.5 / 25) * 25), 0)} mm`, "About 0.4 × depth, minimum 225mm for blockwork"],
        ["Clear ceiling height", `${n(clear / 1000, 2)} m`, clear < 2400 ? "Tight. Raise the floor-to-floor or shrink the services zone" : "Comfortable for rooms and services"],
        ["Slab self-weight", `${n(slab / 1000 * 25, 2)} kN/m²`, "Feeds the column take-down dead load"],
      ];
    },
  },
  {
    id: "electrical", discipline: "Electrical", name: "Load schedule & supply size",
    what: "Connected load, diversified demand, current and the generator question.",
    method: "Lighting and small power by area, fixed appliances by count, then a diversity factor on the whole. Current from kVA at the stated voltage and phases.",
    assumptions: "Loads as scheduled; no motor starting or harmonic allowance; supply voltage as stated.",
    references: "Local wiring regulations and utility requirements; Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "area", label: "Floor area served", unit: "m²", def: (c) => Math.round(c.gfa) || 200 },
      { key: "lighting", label: "Lighting", unit: "W/m²", def: () => 8 },
      { key: "sockets", label: "Sockets & small power", unit: "W/m²", def: () => 15 },
      { key: "ac", label: "Air conditioners", unit: "no.", def: (c) => Math.max(2, c.rooms - c.baths) },
      { key: "acKw", label: "Each air conditioner", unit: "kW", def: () => 1.5, hint: "1.5hp split draws roughly 1.2–1.6kW" },
      { key: "heaters", label: "Water heaters", unit: "no.", def: (c) => Math.max(1, c.baths) },
      { key: "kitchen", label: "Kitchen & laundry", unit: "kW", def: () => 6 },
      { key: "pump", label: "Pumps, gate, external", unit: "kW", def: () => 2.2 },
      { key: "diversity", label: "Diversity factor", unit: "—", def: () => 0.65 },
      { key: "pf", label: "Power factor", unit: "—", def: () => 0.85 },
      { key: "phases", label: "Phases (1 or 3)", unit: "—", def: () => 3 },
    ],
    run: (v) => {
      const lighting = v.area! * v.lighting! / 1000;
      const sockets = v.area! * v.sockets! / 1000;
      const ac = v.ac! * v.acKw!;
      const heaters = v.heaters! * 1.5;
      const connected = lighting + sockets + ac + heaters + v.kitchen! + v.pump!;
      const demand = connected * v.diversity!;
      const kva = demand / Math.max(0.5, v.pf!);
      const amps = v.phases! >= 3 ? kva * 1000 / (Math.sqrt(3) * 415) : kva * 1000 / 230;
      const gen = [10, 15, 20, 30, 40, 60, 80, 100, 150, 200, 300, 500].find((g) => g >= kva * 1.25) ?? 500;
      return [
        ["Connected load", `${n(connected, 1)} kW`, `Lighting ${n(lighting, 1)} · sockets ${n(sockets, 1)} · AC ${n(ac, 1)} · heaters ${n(heaters, 1)} · kitchen ${n(v.kitchen!, 1)} · pumps ${n(v.pump!, 1)}`],
        ["Diversified demand", `${n(demand, 1)} kW`, `At ${v.diversity} diversity — the number the supply sees`],
        ["Apparent power", `${n(kva, 1)} kVA`, `Power factor ${v.pf}`],
        ["Full-load current", `${n(amps, 0)} A`, v.phases! >= 3 ? "Three phase at 415V" : "Single phase at 230V"],
        ["Indicative main switch", `${[32, 40, 63, 80, 100, 125, 160, 200, 250, 400, 630].find((a) => a >= amps * 1.25) ?? 630} A`, "Next standard size above 125% of full load"],
        ["Generator for full backup", `${gen} kVA`, "125% of diversified kVA. Essential-loads-only is usually far cheaper"],
        ["Load density", `${n(connected * 1000 / Math.max(1, v.area!), 0)} W/m²`, "Sanity check against similar buildings"],
      ];
    },
  },
  {
    id: "hvac", discipline: "Mechanical / HVAC", name: "Cooling load",
    what: "Sensible cooling for a space, in kW, BTU/h and split units.",
    method: "Fabric and solar gain by area, people at 75W sensible, lighting and equipment in full, plus fresh air. Shading and roof insulation move the fabric figure more than any machine choice.",
    assumptions: "Steady-state sensible load only; latent load excluded; internal gains at the stated values.",
    references: "Manufacturer selection data; Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "area", label: "Conditioned area", unit: "m²", def: (c) => Math.round(c.gfa * 0.8) || 160 },
      { key: "fabric", label: "Fabric + solar gain", unit: "W/m²", def: () => 70, hint: "45 well shaded and insulated, 70 typical, 110 west glass, no shading" },
      { key: "people", label: "Occupants", unit: "no.", def: () => 8 },
      { key: "lighting", label: "Lighting", unit: "W/m²", def: () => 8 },
      { key: "equipment", label: "Equipment & appliances", unit: "W", def: () => 2500 },
      { key: "freshAir", label: "Fresh air per person", unit: "L/s", def: () => 8 },
      { key: "deltaT", label: "Outside minus inside", unit: "K", def: () => 10 },
      { key: "safety", label: "Safety margin", unit: "%", def: () => 10 },
    ],
    run: (v) => {
      const fabric = v.area! * v.fabric!;
      const people = v.people! * 75;
      const lighting = v.area! * v.lighting!;
      const air = v.people! * v.freshAir! * 1.2 * v.deltaT!;
      const total = (fabric + people + lighting + v.equipment! + air) * (1 + v.safety! / 100);
      const kw = total / 1000;
      return [
        ["Cooling load", `${n(kw, 1)} kW`, `Fabric ${n(fabric / 1000, 1)} · people ${n(people / 1000, 1)} · lighting ${n(lighting / 1000, 1)} · equipment ${n(v.equipment! / 1000, 1)} · fresh air ${n(air / 1000, 1)} kW, plus ${v.safety}%`],
        ["In BTU/h", n(kw * 3412, 0), "How split units are sold locally"],
        ["In horsepower", `${n(kw / 2.64, 1)} hp`, "1hp ≈ 2.64kW of cooling"],
        ["1.5hp split units", `${Math.ceil(kw / 3.96)} no.`, "Before zoning — one unit per closed room regardless"],
        ["Load density", `${n(total / Math.max(1, v.area!), 0)} W/m²`, total / Math.max(1, v.area!) > 180 ? "High. Shading and insulation will pay for themselves" : "Within a sane range for this climate"],
        ["Electrical draw at COP 3", `${n(kw / 3, 1)} kW`, "Feeds the electrical load schedule"],
        ["Latent load", "Not included", "Humid climates add 20–35%. The mechanical engineer sizes dehumidification properly"],
      ];
    },
  },
  {
    id: "water", discipline: "Plumbing & drainage", name: "Water demand & storage",
    what: "Daily demand, tank size and pump duty for the building.",
    method: "Occupants × allowance per head, storage for the days of autonomy you choose, peak flow from a peak factor on the average hour.",
    assumptions: "Occupancy and allowance as stated; no fire-fighting reserve unless added to storage days.",
    references: "Local plumbing code and water authority requirements; Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "people", label: "Occupants", unit: "no.", def: () => 8 },
      { key: "allowance", label: "Allowance per person", unit: "L/day", def: () => 150, hint: "120 frugal, 150–200 comfortable residential" },
      { key: "days", label: "Days of storage", unit: "days", def: () => 2 },
      { key: "garden", label: "Garden, car wash, other", unit: "L/day", def: () => 300 },
      { key: "peak", label: "Peak factor", unit: "—", def: () => 3 },
      { key: "lift", label: "Pump lift to highest outlet", unit: "m", def: (c) => Math.max(6, c.floors * 3.2 + 4) },
      { key: "baths", label: "Bathrooms", unit: "no.", def: (c) => Math.max(1, c.baths) },
    ],
    run: (v) => {
      const daily = v.people! * v.allowance! + v.garden!;
      const storage = daily * v.days!;
      const peakLps = daily * v.peak! / 86400;
      const head = v.lift! + 15;
      const pumpKw = 9.81 * peakLps * head / (0.6 * 1000) * 1000 / 1000;
      return [
        ["Daily demand", `${n(daily, 0)} litres`, `${n(daily / 1000, 2)} m³ a day`],
        ["Storage needed", `${n(storage, 0)} litres`, `${v.days} days of autonomy — ${Math.ceil(storage / 2000)} × 2,000L tanks or one ${n(storage / 1000, 1)} m³ tank`],
        ["Peak flow", `${n(peakLps, 2)} L/s`, `Peak factor ${v.peak} on the average`],
        ["Pump duty", `${n(peakLps * 60, 0)} L/min at ${n(head, 0)} m head`, "Lift plus 15m for pressure and losses"],
        ["Indicative pump power", `${n(Math.max(0.37, pumpKw), 2)} kW`, "At 60% pump efficiency"],
        ["Hot water share", `${n(daily * 0.35, 0)} litres/day`, `About ${Math.ceil(daily * 0.35 / 80)} × 80L heaters across ${v.baths} bathrooms`],
        ["Septic / soakaway inflow", `${n(daily * 0.85, 0)} litres/day`, "85% of supply returns as wastewater"],
      ];
    },
  },
  {
    id: "stormwater", discipline: "Civil & drainage", name: "Stormwater & drain capacity",
    what: "Runoff from the plot in a design storm, and whether the drain carries it.",
    method: "Rational method Q = C·i·A/3600 for the plot, Manning's equation for the pipe running full. Intensity must come from local rainfall data — tropical storms are not gentle.",
    assumptions: "Rational method for a small catchment; uniform rainfall intensity; pipe flows full without surcharge.",
    references: "Local rainfall intensity-duration data; Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "area", label: "Drained area", unit: "m²", def: (c) => Math.round(c.plot) || 600 },
      { key: "coeff", label: "Runoff coefficient", unit: "—", def: () => 0.75, hint: "0.9 roofs and paving, 0.3 grass, blend the plot" },
      { key: "intensity", label: "Rainfall intensity", unit: "mm/h", def: () => 100, hint: "Short tropical bursts regularly pass 100mm/h" },
      { key: "diameter", label: "Drain diameter", unit: "mm", def: () => 225 },
      { key: "slope", label: "Drain fall (1 in …)", unit: "—", def: () => 100 },
      { key: "roughness", label: "Manning n", unit: "—", def: () => 0.013 },
      { key: "stormHours", label: "Storm duration for storage", unit: "h", def: () => 1 },
    ],
    run: (v) => {
      const q = v.coeff! * v.intensity! * v.area! / 3600; // L/s
      const d = v.diameter! / 1000;
      const a = Math.PI * d * d / 4;
      const capacity = (1 / v.roughness!) * a * (d / 4) ** (2 / 3) * Math.sqrt(1 / Math.max(1, v.slope!)) * 1000;
      const velocity = capacity / 1000 / a;
      return [
        ["Peak runoff", `${n(q, 1)} L/s`, `From ${n(v.area!, 0)} m² at ${v.intensity} mm/h`],
        ["Drain capacity, running full", `${n(capacity, 1)} L/s`, `${v.diameter}mm at 1 in ${v.slope}`],
        ["Verdict", capacity >= q ? "Carries it" : "Undersized", capacity >= q
          ? `${n((capacity / q - 1) * 100, 0)}% spare capacity`
          : `Short by ${n(q - capacity, 1)} L/s — go up a size or steepen the fall`],
        ["Velocity full bore", `${n(velocity, 2)} m/s`, velocity < 0.75 ? "Below self-cleansing. Steepen it" : "Self-cleansing"],
        ["Storm volume to hold", `${n(q * v.stormHours! * 3.6, 1)} m³`, "If the outfall can't take the peak, this is the attenuation tank"],
        ["Roof water alone", `${n(0.95 * v.intensity! * v.area! * 0.35 / 3600, 1)} L/s`, "Assuming roof is 35% of the plot — sizes gutters and downpipes"],
      ];
    },
  },
  {
    id: "fire", discipline: "Fire protection", name: "Occupancy & escape width",
    what: "How many people the floor holds and how much exit width they need.",
    method: "Area ÷ occupancy factor, then exit width per person with one exit discounted. Travel distances, compartmentation and alarms need the fire engineer's strategy, not this sheet.",
    assumptions: "Occupancy factor and width-per-person as stated; one exit discounted; no phased evacuation.",
    references: "Local fire code and authority approval; Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "area", label: "Largest floor area", unit: "m²", def: (c) => Math.round(c.gfa / Math.max(1, c.floors)) || 200 },
      { key: "factor", label: "Occupancy factor", unit: "m²/person", def: () => 10, hint: "Offices 6–10, assembly 0.5–1, residential by bedrooms" },
      { key: "perPerson", label: "Exit width per person", unit: "mm", def: () => 5 },
      { key: "exits", label: "Exits provided", unit: "no.", def: () => 2 },
      { key: "exitWidth", label: "Each exit, clear width", unit: "mm", def: () => 900 },
      { key: "travel", label: "Longest travel distance", unit: "m", def: () => 25 },
      { key: "travelLimit", label: "Travel distance limit", unit: "m", def: () => 45 },
    ],
    run: (v) => {
      const people = Math.ceil(v.area! / Math.max(0.3, v.factor!));
      const needed = people * v.perPerson!;
      const provided = Math.max(1, v.exits! - 1) * v.exitWidth!;
      return [
        ["Design occupancy", `${people} people`, `${n(v.area!, 0)} m² at ${v.factor} m² a person`],
        ["Exit width needed", `${n(Math.max(850, needed), 0)} mm`, "Minimum 850mm clear whatever the arithmetic says"],
        ["Width with one exit lost", `${n(provided, 0)} mm`, v.exits! < 2 ? "A single exit is the whole strategy — get advice early" : "The discount every code applies"],
        ["Verdict", provided >= Math.max(850, needed) ? "Enough width" : "Short of width", provided >= Math.max(850, needed) ? "Before door swings and lobbies are drawn" : "Widen exits or add one"],
        ["Travel distance", v.travel! <= v.travelLimit! ? `${v.travel} m — inside the limit` : `${v.travel} m — over the ${v.travelLimit} m limit`, "Measured along the real route, not through walls"],
        ["Extinguishers, rule of thumb", `${Math.ceil(v.area! / 200) + 1} no.`, "One per 200m² plus kitchen and plant provision"],
      ];
    },
  },
  {
    id: "concrete", discipline: "Structural", name: "Concrete mix quantities",
    what: "Cement, sand, granite and water for a pour, with wastage.",
    method: "Dry volume factor 1.54 on the wet volume, split by the mix parts. Site batching varies — test cubes are what make a mix real.",
    assumptions: "Dry volume factor 1.54; aggregates at standard bulking; site batching, not ready-mix design.",
    references: "Mix design and cube testing by the engineer; Verify against the codes adopted in the project jurisdiction — this sheet names no code as satisfied.",
    inputs: [
      { key: "volume", label: "Wet concrete volume", unit: "m³", def: () => 20 },
      { key: "cement", label: "Mix — cement parts", unit: "—", def: () => 1 },
      { key: "sand", label: "Mix — sand parts", unit: "—", def: () => 2 },
      { key: "granite", label: "Mix — granite parts", unit: "—", def: () => 4, hint: "1:2:4 is the usual structural site mix, 1:3:6 blinding" },
      { key: "wc", label: "Water/cement ratio", unit: "—", def: () => 0.55 },
      { key: "wastage", label: "Wastage", unit: "%", def: () => 5 },
    ],
    run: (v) => {
      const parts = v.cement! + v.sand! + v.granite!;
      const dry = v.volume! * 1.54 * (1 + v.wastage! / 100);
      const cementM3 = dry * v.cement! / parts;
      const bags = cementM3 * 1440 / 50;
      return [
        ["Cement", `${Math.ceil(bags)} bags`, `${n(cementM3 * 1440, 0)} kg at 50kg a bag`],
        ["Sand", `${n(dry * v.sand! / parts, 1)} m³`, `About ${n(dry * v.sand! / parts / 5, 1)} five-tonne trips`],
        ["Granite", `${n(dry * v.granite! / parts, 1)} m³`, `About ${n(dry * v.granite! / parts / 5, 1)} trips`],
        ["Water", `${n(cementM3 * 1440 * v.wc!, 0)} litres`, "Less whatever the aggregates already hold"],
        ["Cement per cubic metre", `${n(bags / Math.max(0.1, v.volume!), 1)} bags/m³`, "The figure to argue with on site"],
        ["Mixer batches", `${Math.ceil(v.volume! / 0.4)} no.`, "At 0.4m³ a site mixer batch"],
      ];
    },
  },
  {
    id: "beam-bending", discipline: "Structural", name: "Beam bending & shear (preliminary)",
    what: "Simply-supported beam under uniform load: moment, shear, steel area and deflection.",
    method: "M = wL²/8, V = wL/2 at ultimate load; steel from M ÷ (0.87·fy·0.9·d); deflection from 5wL⁴/384EI at service load with cracked-section stiffness taken as 0.5·Ig.",
    assumptions: "Simply supported, uniform load, no torsion or concentrated loads; singly reinforced section.",
    references: STD_REF,
    inputs: [
      { key: "span", label: "Span", unit: "m", def: () => 5 },
      { key: "dead", label: "Dead load on beam", unit: "kN/m", def: () => 18 },
      { key: "imposed", label: "Imposed load on beam", unit: "kN/m", def: () => 8 },
      { key: "width", label: "Beam width", unit: "mm", def: () => 225 },
      { key: "depth", label: "Beam overall depth", unit: "mm", def: () => 450 },
      { key: "cover", label: "Cover + links + bar allowance", unit: "mm", def: () => 60 },
      { key: "fy", label: "Steel yield strength", unit: "N/mm²", def: () => 460 },
      { key: "fcu", label: "Concrete strength", unit: "N/mm²", def: () => 25 },
    ],
    run: (v) => {
      const L = v.span!;
      const wUlt = 1.4 * v.dead! + 1.6 * v.imposed!;
      const wSer = v.dead! + v.imposed!;
      const M = wUlt * L * L / 8;
      const V = wUlt * L / 2;
      const d = v.depth! - v.cover!;
      const As = M * 1e6 / (0.87 * v.fy! * 0.9 * d);
      const bars = [12, 16, 20, 25].map((dia) => ({ dia, count: Math.ceil(As / (Math.PI * dia * dia / 4)) }));
      const shearStress = V * 1000 / (v.width! * d);
      const Ig = v.width! * v.depth! ** 3 / 12;
      const E = 5000 * Math.sqrt(v.fcu!) ;
      const defl = 5 * wSer * (L * 1000) ** 4 / (384 * E * 0.5 * Ig);
      return [
        ["Ultimate moment", `${n(M, 1)} kNm`, `At ${n(wUlt, 1)} kN/m ultimate`],
        ["Ultimate shear", `${n(V, 1)} kN`, `Shear stress ${n(shearStress, 2)} N/mm²`],
        ["Tension steel needed", `${n(As, 0)} mm²`, bars.map((b) => `${b.count}×T${b.dia}`).join(" or ")],
        ["Steel ratio", `${n(As / (v.width! * d) * 100, 2)}%`, As / (v.width! * d) > 0.04 ? "Over 4% — deepen the beam" : "Within a workable range"],
        ["Service deflection", `${n(defl, 1)} mm`, `Span/${Math.round(L * 1000 / Math.max(0.1, defl))} — most codes ask span/250 or better`],
        ["Links, rule of thumb", shearStress > 0.8 ? "T8 at 150mm centres near supports" : "T8 at 200mm centres minimum", "The engineer designs shear properly, including curtailment"],
      ];
    },
  },
  {
    id: "voltage-drop", discipline: "Electrical", name: "Cable size & voltage drop",
    what: "Whether the run from board to load keeps voltage drop inside limits, and the cable it needs.",
    method: "Drop = 2·I·L·(mV/A/m) ÷ 1000 for single phase (√3 factor for three phase), using typical copper PVC values. Thermal rating and fault protection are separate checks.",
    assumptions: "Copper conductors, resistive load, cable in conduit/trunking at ambient temperature; grouping factors not applied.",
    references: "Local wiring regulations for drop limits (commonly 3% lighting, 5% other); " + STD_REF,
    inputs: [
      { key: "loadKw", label: "Load", unit: "kW", def: () => 7 },
      { key: "length", label: "Cable run length", unit: "m", def: () => 35 },
      { key: "phases", label: "Phases (1 or 3)", unit: "—", def: () => 1 },
      { key: "pf", label: "Power factor", unit: "—", def: () => 0.9 },
      { key: "limit", label: "Voltage drop limit", unit: "%", def: () => 5 },
    ],
    run: (v) => {
      const three = v.phases! >= 3;
      const volts = three ? 415 : 230;
      const amps = v.loadKw! * 1000 / ((three ? Math.sqrt(3) * 415 : 230) * Math.max(0.5, v.pf!));
      const sizes: [number, number, number][] = [
        [1.5, 29, 15], [2.5, 18, 20], [4, 11, 27], [6, 7.3, 36], [10, 4.4, 50],
        [16, 2.8, 68], [25, 1.75, 89], [35, 1.25, 110], [50, 0.93, 134], [70, 0.63, 171],
      ];
      const drop = (mv: number) => (three ? Math.sqrt(3) : 2) * amps * v.length! * mv / 1000;
      const chosen = sizes.find(([, mv, rating]) => drop(mv) <= volts * v.limit! / 100 && rating >= amps);
      return [
        ["Load current", `${n(amps, 1)} A`, three ? "Three phase, 415V" : "Single phase, 230V"],
        ["Cable needed", chosen ? `${chosen[0]} mm² copper` : "Over 70 mm² — split the load or move the board",
          chosen ? `Drop ${n(drop(chosen[1]), 1)} V (${n(drop(chosen[1]) / volts * 100, 1)}%), thermal rating about ${chosen[2]} A` : ""],
        ["Drop on 2.5 mm² for comparison", `${n(drop(18) / volts * 100, 1)}%`, drop(18) / volts * 100 > v.limit! ? "Over the limit — lights would dip" : "Inside the limit"],
        ["Breaker, rule of thumb", `${[6, 10, 16, 20, 32, 40, 63, 80, 100, 125, 160].find((a) => a >= amps * 1.1) ?? 200} A`, "Must also protect the chosen cable — the electrician confirms"],
      ];
    },
  },
  {
    id: "drainage-gradient", discipline: "Plumbing & drainage", name: "Drain gradient & stack sizing",
    what: "Fall for a branch drain, and the stack diameter the discharge units ask for.",
    method: "Gradient from the chosen fall; self-cleansing velocity by Manning at half bore; stack size from total discharge units against standard capacity bands.",
    assumptions: "Smooth plastic pipe, no bends allowance; discharge units as entered; venting designed separately.",
    references: "Local plumbing code for gradients and discharge-unit tables; " + STD_REF,
    inputs: [
      { key: "length", label: "Drain run", unit: "m", def: () => 18 },
      { key: "fall", label: "Gradient (1 in …)", unit: "—", def: () => 60, hint: "1:40 for 100mm WC branches, 1:60–1:100 for larger" },
      { key: "diameter", label: "Pipe diameter", unit: "mm", def: () => 110 },
      { key: "units", label: "Total discharge units", unit: "DU", def: (c) => Math.max(10, c.baths * 14) },
      { key: "fixtures", label: "Fixtures connected", unit: "no.", def: (c) => Math.max(4, c.baths * 4) },
    ],
    run: (v) => {
      const dropMm = v.length! * 1000 / Math.max(1, v.fall!);
      const d = v.diameter! / 1000;
      const velocity = (1 / 0.011) * (d / 4) ** (2 / 3) * Math.sqrt(1 / Math.max(1, v.fall!));
      const stack = v.units! <= 30 ? 75 : v.units! <= 120 ? 110 : v.units! <= 400 ? 160 : 200;
      return [
        ["Total fall over the run", `${n(dropMm, 0)} mm`, `Check the invert levels at both ends actually allow it`],
        ["Velocity at half bore", `${n(velocity, 2)} m/s`, velocity < 0.75 ? "Below self-cleansing — steepen the gradient" : "Self-cleansing"],
        ["Stack diameter", `${stack} mm`, `For ${v.units} discharge units — vented stack, bends at the base radiused`],
        ["Rodding access", `${Math.max(1, Math.ceil(v.length! / 12))} point(s)`, "Access at every change of direction and at most 12m apart"],
        ["Fixtures per stack", `${n(v.fixtures!, 0)} no.`, v.fixtures! > 24 ? "Consider a second stack to shorten branches" : "Reasonable for one stack"],
      ];
    },
  },
  {
    id: "access-ramp", discipline: "Civil & drainage", name: "Access road & ramp gradient",
    what: "Whether vehicles and wheelchairs can actually use the levels you have.",
    method: "Gradient = rise ÷ run. Vehicle ramps are checked against 1:6 maximum (1:10 comfortable); pedestrian ramps against 1:12 maximum with landings, 1:20 preferred.",
    assumptions: "Straight ramp, no transition curves; headroom and turning checked on the drawing, not here.",
    references: "Local highway/accessibility standards and fire-appliance access requirements; " + STD_REF,
    inputs: [
      { key: "rise", label: "Level change", unit: "m", def: () => 1.2 },
      { key: "run", label: "Ramp run available", unit: "m", def: () => 9 },
      { key: "width", label: "Ramp width", unit: "m", def: () => 3.5 },
      { key: "turning", label: "Turning area diameter", unit: "m", def: () => 12 },
    ],
    run: (v) => {
      const grad = v.rise! / Math.max(0.1, v.run!);
      const oneIn = Math.round(1 / Math.max(0.001, grad));
      return [
        ["Gradient", `1 in ${oneIn} (${n(grad * 100, 1)}%)`, ""],
        ["Vehicles", oneIn >= 10 ? "Comfortable" : oneIn >= 6 ? "Steep but passable — check grounding on long cars" : "Too steep for cars",
          "Basement ramps also need drainage at the bottom and headroom of 2.2m+"],
        ["Wheelchair access", oneIn >= 20 ? "Preferred standard met" : oneIn >= 12 ? "Maximum gradient — landings every 10m" : "Not accessible — lengthen or add a lift",
          `Run needed at 1:12 is ${n(v.rise! * 12, 1)} m; at 1:20, ${n(v.rise! * 20, 1)} m`],
        ["Width", v.width! >= 3.5 ? "One vehicle lane" : "Narrow — passing impossible",
          v.width! >= 5.5 ? "Two-way traffic works" : "Two-way needs about 5.5m"],
        ["Turning", v.turning! >= 12 ? "Cars can turn" : "Tight — swept-path check needed",
          "Fire appliances typically need far more; confirm with the authority"],
      ];
    },
  },
  {
    id: "cut-fill", discipline: "Civil & drainage", name: "Terrain cut & fill",
    what: "Earthworks volumes from levels across the plot, and whether the site balances.",
    method: "Average end-area: plot area × average cut/fill depth, bulking for loose spoil, compaction factor for placed fill. A level survey grid refines this properly.",
    assumptions: "Depths are averages over the stated areas; topsoil strip excluded; no rock or groundwater allowance.",
    references: "Topographic survey and geotechnical report; " + STD_REF,
    inputs: [
      { key: "plot", label: "Plot area", unit: "m²", def: (c) => Math.round(c.plot) || 600 },
      { key: "cutArea", label: "Area in cut", unit: "%", def: () => 50 },
      { key: "cutDepth", label: "Average cut depth", unit: "m", def: () => 0.6 },
      { key: "fillDepth", label: "Average fill depth", unit: "m", def: () => 0.5 },
      { key: "bulking", label: "Bulking factor (loose ÷ bank)", unit: "—", def: () => 1.25 },
      { key: "compaction", label: "Compaction (placed ÷ loose)", unit: "—", def: () => 0.9 },
    ],
    run: (v) => {
      const cutA = v.plot! * v.cutArea! / 100;
      const fillA = v.plot! - cutA;
      const cut = cutA * v.cutDepth!;
      const fill = fillA * v.fillDepth!;
      const looseCut = cut * v.bulking!;
      const looseNeeded = fill / Math.max(0.5, v.compaction!);
      const balance = looseCut - looseNeeded;
      return [
        ["Cut (bank measure)", `${n(cut, 0)} m³`, `${n(looseCut, 0)} m³ loose after bulking`],
        ["Fill (placed)", `${n(fill, 0)} m³`, `Needs ${n(looseNeeded, 0)} m³ loose`],
        ["Balance", balance >= 0 ? `${n(balance, 0)} m³ surplus to cart away` : `${n(-balance, 0)} m³ to import`,
          balance >= 0 ? `${Math.ceil(balance / 6)} six-cubic-metre truck loads` : "Check imported fill is suitable and compactable"],
        ["Topsoil strip, 150mm", `${n(v.plot! * 0.15, 0)} m³`, "Stockpile for landscaping — it is not structural fill"],
        ["Compaction", "In 150–200mm layers", "With density testing if anything structural sits on the fill"],
      ];
    },
  },
];

export function EngineeringCalcs({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const ops = useOps(p.id);
  const refresh = useOpsInvalidate(p.id, invalidate);
  const ctx: Ctx = useMemo(() => ({
    gfa: gfaOf(data.rooms),
    floors: Math.max(p.floors ?? 1, new Set(data.rooms.map((r) => r.floor)).size || 1),
    plot: siteMetrics(data.site, p).plotArea ?? 0,
    rooms: data.rooms.length,
    baths: data.rooms.filter((r) => /bath|wc|toilet/i.test(`${r.kind} ${r.name}`)).length,
  }), [data, p]);
  const [calcId, setCalcId] = useState(CALCS[0]!.id);
  const def = CALCS.find((c) => c.id === calcId) ?? CALCS[0]!;
  const [values, setValues] = useState<Record<string, Record<string, string>>>({});
  const [title, setTitle] = useState("");
  const [checkedBy, setCheckedBy] = useState("");
  const [assumptions, setAssumptions] = useState("");
  const [references, setReferences] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const current = (input: Input) => values[def.id]?.[input.key] ?? String(input.def(ctx));
  const numeric: Record<string, number> = Object.fromEntries(
    def.inputs.map((i) => [i.key, Number(current(i)) || 0]),
  );
  let results: Result[] = [];
  try { results = def.run(numeric); } catch { results = []; }

  const save = useMutation({
    mutationFn: (status: "draft" | "checked") => api.saveCalcSheet({
      projectId: p.id, discipline: def.discipline, calcType: def.id,
      title: title.trim() || `${def.name} — ${data.today}`,
      inputs: JSON.stringify(def.inputs.map((i) => [i.label, `${current(i)} ${i.unit}`])),
      results: JSON.stringify(results),
      status, checkedBy: status === "checked" ? checkedBy.trim() : "",
      notes: def.method,
      method: def.method,
      assumptions: assumptions.trim() || def.assumptions,
      referenceText: references.trim() || def.references,
    }),
    onSuccess: (_r, status) => { setSaved(status === "checked" ? "Saved as checked, with the checker's name on it." : "Sheet saved to the project record."); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't save the sheet.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "calcs", id }),
    onSettled: refresh,
  });
  const sheets = ops.data?.calcs ?? [];
  const [compareA, setCompareA] = useState<number | null>(null);
  const [compareB, setCompareB] = useState<number | null>(null);
  const sheetA = sheets.find((x) => x.id === compareA) ?? null;
  const sheetB = sheets.find((x) => x.id === compareB) ?? null;

  return (
    <div id="engineering-calcs" className="scroll-mt-3">
      <OpsHeading code="04 ENGINEERING · CALCULATION SHEETS"
        title="Size it before you coordinate it"
        sub="Preliminary calculations for structure, civil, electrical, HVAC, plumbing and fire, prefilled from your model and site where they can be. Every assumption is on screen and editable, because a number you can't argue with isn't engineering." />
      <div className="mt-5 rounded-xl border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[var(--amber)]/[0.08] px-4 py-3 text-sm leading-relaxed" role="note">
        <span className="font-bold">These sheets are not certified design.</span> They size things well
        enough to coordinate the model, price the BOQ and have an informed conversation with the
        engineer who will sign the real calculations. Soil, codes and loads for{" "}
        {p.country || "this jurisdiction"} must be verified by a qualified professional, and
        ARCHSPHERE won't mark anything checked without that person's name.
      </div>

      <nav className="mt-6 flex flex-wrap gap-1.5" aria-label="Calculators">
        {CALCS.map((c) => (
          <button key={c.id} type="button" aria-pressed={calcId === c.id}
            onClick={() => { setCalcId(c.id); setSaved(""); setTitle(""); setAssumptions(""); setReferences(""); }}
            className={`min-h-10 rounded-full px-4 text-sm font-semibold ${
              calcId === c.id ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] bg-[var(--surface)]"
            }`}>
            <span className="font-mono text-[11px] opacity-70">{c.discipline}</span> {c.name}
          </button>
        ))}
      </nav>

      <Panel className="mt-4" title={`${def.discipline} — ${def.name}`} sub={def.what}>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-[var(--border)] py-2.5">
          <span className="rounded bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] px-2 py-1 text-xs font-semibold text-[var(--warning-text)]">Preliminary — never certified</span>
          <InfoItem label="Discipline" value={def.discipline} />
          <InfoItem label="Sheet" value={title.trim() || `${def.name} — ${data.today}`} />
          <InfoItem label="Checker" value={checkedBy.trim() || "Not named yet"} />
          <InfoItem label="State" value={checkedBy.trim() ? "Review (on save)" : "Draft"} />
          <span className="text-xs font-semibold text-[var(--dim)]">DRAFT → REVIEW → APPROVED</span>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          <span className="font-mono text-[11px] font-bold text-[var(--accent-soft)]">Method</span>
          {def.method}
        </p>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          <span className="font-mono text-[11px] font-bold text-[var(--accent-soft)]">Assumptions</span>
          {def.assumptions}
        </p>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          <span className="font-mono text-[11px] font-bold text-[var(--accent-soft)]">References</span>
          {def.references}
        </p>
        <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {def.inputs.map((i) => (
              <Field key={i.key} label={`${i.label} (${i.unit})`}>
                <input type="number" step="any" value={current(i)} className={inputCls}
                  onChange={(e) => setValues((v) => ({ ...v, [def.id]: { ...v[def.id], [i.key]: e.target.value } }))} />
                {i.hint && <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">{i.hint}</span>}
              </Field>
            ))}
            <button type="button" className={`${ghostBtn} self-end`}
              onClick={() => setValues((v) => ({ ...v, [def.id]: {} }))}>
              Reset to model values
            </button>
          </div>
          <div className="overflow-hidden rounded-xl bg-[var(--surface-3)] text-[var(--text)]">
            <p className="border-b border-[var(--border)] px-5 py-3 text-xs font-semibold text-[var(--accent-soft)]">Result · live as you type</p>
            <dl className="divide-y divide-[var(--border)]/[0.07]">
              {results.map(([label, value, note]) => (
                <div key={label} className="grid gap-1 px-5 py-3 sm:grid-cols-[minmax(0,4fr)_minmax(0,3fr)]">
                  <dt className="text-sm text-[var(--dim)]">
                    {label}
                    <span className="block text-[13px] leading-relaxed text-[var(--dim)]">{note}</span>
                  </dt>
                  <dd className="font-mono text-lg font-semibold text-[var(--text)] sm:text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Field label="Assumptions for this sheet (blank keeps the standard ones)">
            <textarea value={assumptions} rows={2} className={inputCls} {...FIELDS.saveCalcSheet.assumptions}
              placeholder={def.assumptions} onChange={(e) => setAssumptions(e.target.value)} />
          </Field>
          <Field label="References / codes consulted">
            <textarea value={references} rows={2} className={inputCls} {...FIELDS.saveCalcSheet.referenceText}
              placeholder="Name the actual code, clause or report you used" onChange={(e) => setReferences(e.target.value)} />
          </Field>
        </div>
        <div className="mt-4 grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-3">
          <Field label="Sheet title">
            <input value={title} {...FIELDS.saveCalcSheet.title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder={`${def.name} — grid B3`} />
          </Field>
          <Field label="Checked by (a named person)">
            <input value={checkedBy} {...FIELDS.saveCalcSheet.checkedBy} onChange={(e) => setCheckedBy(e.target.value)} className={inputCls} placeholder="Leave blank for a draft" />
          </Field>
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" disabled={save.isPending} onClick={() => save.mutate("draft")} className={ghostBtn}>Save draft</button>
            <button type="button" disabled={save.isPending} onClick={() => save.mutate("checked")} className={primaryBtn}>Save checked — to Review</button>
          </div>
        </div>
        <ErrorLine error={error} />
        {saved && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{saved}</p>}
      </Panel>

      <Panel className="mt-6" title="Saved calculation sheets"
        sub="Inputs and results stored together, so a checker can reproduce every number months later. The Engineering agent reads these, and treats them as preliminary.">
        {sheets.length === 0 ? (
          <Empty title="No sheets saved yet">Run the column take-down first — it tells you whether the grid and the soil agree with each other.</Empty>
        ) : (
          <ul className="mt-4 space-y-2">
            {sheets.map((s) => {
              const res = safeRows(s.results);
              const ins = safeRows(s.inputs);
              return (
                <li key={s.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-[200px] flex-1">
                      <p className="font-mono text-[11px] text-[var(--accent)]">
                        {s.discipline.toUpperCase()} · {new Date(s.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).toUpperCase()}
                        {s.checkedBy ? ` · CHECKED BY ${s.checkedBy.toUpperCase()}` : ""}
                      </p>
                      <p className="font-bold tracking-tight">{s.title}</p>
                      <p className="text-sm text-[var(--dim)]">
                        {res.slice(0, 3).map((r) => `${r[0]}: ${r[1]}`).join(" · ")}
                      </p>
                      {(s.assumptions || s.referenceText) && (
                        <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                          {s.assumptions && <>Assumptions: {s.assumptions} </>}
                          {s.referenceText && <>References: {s.referenceText}</>}
                        </p>
                      )}
                    </div>
                    <span className={pill(s.status === "checked" ? "ok" : "warn")}>{s.status.toUpperCase()}</span>
                    <button type="button" className={ghostBtn} onClick={() => downloadFile(
                      `${slugName(p.name)}-${slugName(s.title)}.txt`,
                      [
                        `ARCHSPHERE — Preliminary calculation sheet`, `Project: ${p.name}`,
                        `${s.discipline} · ${s.title}`, `Status: ${s.status}${s.checkedBy ? ` by ${s.checkedBy}` : ""}`,
                        ``, `METHOD`, s.method || s.notes,
                        ``, `ASSUMPTIONS`, s.assumptions || "As recorded on the sheet",
                        ``, `REFERENCES`, s.referenceText || "None named — verify against local codes",
                        ``, `INPUTS`,
                        ...ins.map((r) => `  ${r[0]}: ${r[1]}`), ``, `RESULTS`,
                        ...res.map((r) => `  ${r[0]}: ${r[1]}${r[2] ? `  (${r[2]})` : ""}`),
                        ``, `Preliminary sizing only. This is not certified design and does not`,
                        `replace calculations signed by a qualified engineer for this jurisdiction.`,
                      ].join("\n"),
                    )}>Download</button>
                    <DeleteBtn label={`Delete ${s.title}`} onClick={() => remove.mutate(s.id)} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {sheets.length >= 2 && (
        <Panel className="mt-6" title="Version compare"
          sub="Two saved sheets side by side — inputs and results exactly as recorded. Approval still needs a named approval record; a checked sheet is in Review, not Approved.">
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {([["Version A", compareA, setCompareA], ["Version B", compareB, setCompareB]] as const).map(([label, value, set]) => (
              <label key={label} className="block">
                <span className="text-xs font-semibold text-[var(--dim)]">{label}</span>
                <select aria-label={label} value={value ?? ""} onChange={(e) => set(e.target.value ? Number(e.target.value) : null)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold">
                  <option value="">Choose a saved sheet…</option>
                  {sheets.map((x) => (
                    <option key={x.id} value={x.id}>{x.discipline} · {x.title} · {x.status} · {x.createdAt.slice(0, 10)}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {sheetA && sheetB ? (
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {[sheetA, sheetB].map((x, idx) => (
                <article key={x.id} className="rounded-md border border-[var(--border)] px-4 py-3" aria-label={`Version ${idx === 0 ? "A" : "B"}: ${x.title}`}>
                  <p className="text-xs font-semibold text-[var(--accent-soft)]">
                    VERSION {idx === 0 ? "A" : "B"} · {x.discipline.toUpperCase()} · {x.status === "checked" ? "REVIEW" : "DRAFT"} · {x.createdAt.slice(0, 10)}
                  </p>
                  <h4 className="mt-1 font-bold tracking-tight">{x.title}</h4>
                  <p className="text-xs text-[var(--dim)]">Checker: {x.checkedBy || "not named"} · Preliminary, never certified</p>
                  <h5 className="mt-3 text-xs font-semibold text-[var(--dim)]">Inputs</h5>
                  <ul className="mt-1 space-y-1 text-[13px]">
                    {safeRows(x.inputs).map((r) => (
                      <li key={r[0]} className="flex justify-between gap-3"><span className="text-[var(--dim)]">{r[0]}</span><span className="font-mono font-semibold">{r[1]}</span></li>
                    ))}
                  </ul>
                  <h5 className="mt-3 text-xs font-semibold text-[var(--dim)]">Results</h5>
                  <ul className="mt-1 space-y-1 text-[13px]">
                    {safeRows(x.results).map((r) => (
                      <li key={r[0]} className="flex justify-between gap-3"><span className="text-[var(--dim)]">{r[0]}</span><span className="font-mono font-semibold">{r[1]}</span></li>
                    ))}
                  </ul>
                  {(x.assumptions || x.referenceText) && (
                    <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
                      {x.assumptions && <>Assumptions: {x.assumptions} </>}
                      {x.referenceText && <>References: {x.referenceText}</>}
                    </p>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--dim)]">Choose two saved sheets to compare them. Nothing is recalculated — both sides show the recorded numbers.</p>
          )}
        </Panel>
      )}

      <div id="engineering-frame" className="scroll-mt-3"><FrameAnalysis data={data} invalidate={invalidate} /></div>

      <div id="engineering-equipment" className="scroll-mt-3"><EquipmentSchedule data={data} /></div>
    </div>
  );
}

/** Equipment schedule from the model register and the Twin asset list —
 * the same records, so procurement and handover price what engineering
 * specified. Nothing appears here that nobody recorded. */
function EquipmentSchedule({ data }: { data: Detail }) {
  const p = data.project!;
  const ops = useOps(p.id);
  const elements = (ops.data?.elements ?? []).filter((e) =>
    ["Electrical", "Mechanical", "Plumbing", "Fire"].includes(e.discipline) ||
    /board|unit|pump|tank|generator|lift|hvac|ac |boiler|heater/i.test(`${e.elementType} ${e.name}`));
  const assets = data.assets ?? [];
  const rows = [
    ...elements.map((e) => ({
      name: e.name, system: e.discipline, qty: e.quantity ?? 1, unit: e.unit,
      spec: e.spec || e.material || "Specification not recorded",
      source: `Model element · level ${e.level} · ${e.status}`,
    })),
    ...assets.map((a) => ({
      name: a.name, system: a.system, qty: 1, unit: "no.",
      spec: [a.manufacturer, a.modelNo].filter(Boolean).join(" ") || "Manufacturer/model not recorded",
      source: `Twin asset · ${a.locationInBuilding || "location not recorded"} · ${a.condition}`,
    })),
  ];
  return (
    <Panel className="mt-6" title="Equipment schedule"
      sub="Electrical, mechanical, plumbing and fire equipment from the placed model elements and the Twin asset register. Add equipment in Studio or BIM Explorer and it is scheduled here for procurement and handover.">
      {rows.length === 0 ? (
        <Empty title="No equipment recorded yet">
          Place a distribution board or AC unit on the Studio plan, or register assets in Twin —
          the schedule builds itself from those records.
        </Empty>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
            {rows.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 py-2">
                <span className="min-w-40 flex-1 font-medium">{r.name}</span>
                <span className="font-mono text-xs text-[var(--dim)]">{r.system.toUpperCase()}</span>
                <span className="font-mono text-xs">{r.qty} {r.unit}</span>
                <span className="w-full text-xs text-[var(--dim)]">{r.spec} · {r.source}</span>
              </li>
            ))}
          </ul>
          <button type="button" className={`${ghostBtn} mt-3`} onClick={() => downloadFile(
            `${slugName(p.name)}-equipment-schedule.csv`,
            ["name,system,quantity,unit,specification,source",
              ...rows.map((r) => [r.name, r.system, r.qty, r.unit, r.spec, r.source]
                .map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))].join("\n"),
            "text/csv")}>
            Download equipment schedule (CSV)
          </button>
        </>
      )}
    </Panel>
  );
}

function safeRows(json: string): string[][] {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter(Array.isArray).map((r) => r.map(String)) : [];
  } catch { return []; }
}
