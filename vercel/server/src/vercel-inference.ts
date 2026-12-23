// Vercel port: inference client.
//
// The Hatch runtime provides `ctx.inference.complete()` backed by Muse's
// managed model. On Vercel there is no managed model, so:
//   1. If OPENAI_API_KEY is set (founder-provided, never committed), the
//      call goes to OpenAI's chat completions API and the result is
//      validated against the zod schema, exactly like the Hatch contract.
//   2. Otherwise a deterministic answer is built from the prompt itself:
//      the chat prompts already carry the question, the project facts and
//      a strict answer-first shape, so the fallback can give a real,
//      useful, programme-level answer for building questions and a
//      facts-based brief for project briefs — clearly labelled in the
//      saved message's uncertainty as guidance, never certification.
//      It never invents prices, codes, soil results or approvals.
//      The fallback covers the shapes the chat actually uses: a plain
//      string, the short opening ({ answer }), and the full structured
//      agent answer ({ body, facts, assumptions, estimates,
//      recommendations, missing, uncertainty, limitations }) — without
//      those, Intelligence could never answer on a deployment with no
//      LLM key (2026-12-23).
//
// The client already shows an instant "first take" while this runs, so
// the fallback answer landing in the thread is the full answer the user
// asked for, not a spinner.

import { z } from "zod";
import { InferenceSchemaError } from "./vercel-shim.js";

export interface InferenceCompleteOptions<T extends z.ZodType = z.ZodType> {
  readonly schema: T;
  readonly timeout_secs?: number;
  readonly system?: string;
  readonly images?: readonly { dataBase64: string; mimeType?: string; filename?: string; caption?: string }[];
}

export interface InferenceClient {
  complete<T extends z.ZodType>(prompt: string, options: InferenceCompleteOptions<T>): Promise<z.infer<T>>;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
function countBefore(text: string, nouns: string): number | null {
  const m = text.match(new RegExp(`(\\d+|${Object.keys(NUMBER_WORDS).join("|")})[\\s-]*(?:${nouns})\\b`));
  if (!m?.[1]) return null;
  return NUMBER_WORDS[m[1]] ?? Number(m[1]);
}

function parseBuilding(question: string): { beds: number | null; parlours: number | null; type: string | null } {
  const t = question.toLowerCase();
  const beds = countBefore(t, "bedrooms?|beds?");
  const parlours = countBefore(t, "parlours?|parlors?|living rooms?|sitting rooms?");
  const type = /bungalow/.test(t) ? "bungalow"
    : /duplex/.test(t) ? "duplex"
    : /flat|apartment/.test(t) ? "flat"
    : /storey|story|floor/.test(t) ? "storey building"
    : /house|home/.test(t) ? "house"
    : /bridge/.test(t) ? "bridge"
    : /hospital/.test(t) ? "hospital"
    : /school/.test(t) ? "school"
    : /hotel/.test(t) ? "hotel"
    : /office/.test(t) ? "office"
    : /skyscraper|tower/.test(t) ? "tower"
    : null;
  return { beds, parlours, type };
}

function section(prompt: string, start: string, end?: string): string {
  const i = prompt.indexOf(start);
  if (i < 0) return "";
  const from = prompt.slice(i + start.length);
  if (!end) return from.trim();
  const j = from.indexOf(end);
  return (j < 0 ? from : from.slice(0, j)).trim();
}

function deterministicChatAnswer(prompt: string): string {
  const question = section(prompt, "\nQUESTION\n") || section(prompt, "QUESTION\n") || prompt.slice(0, 400);
  const facts = section(prompt, "PROJECT FACTS (use these; do not invent beyond them)", "\nQUESTION")
    || section(prompt, "CONTEXT", "\nQUESTION");
  const { beds, parlours, type } = parseBuilding(question);
  const lines: string[] = [];

  if (beds && type) {
    const baths = beds <= 2 ? "1–2 bathrooms" : beds === 3 ? "2–3 bathrooms"
      : beds === 4 ? "3 bathrooms" : beds === 5 ? "3–4 bathrooms" : "4–5 bathrooms";
    const low = type === "flat" ? beds * 28 + 30 : beds * 38 + 60;
    const high = type === "flat" ? beds * 38 + 45 : beds * 55 + 90;
    lines.push(
      `Yes — a ${beds}-bedroom${parlours ? `, ${parlours}-parlour` : ""} ${type} is very doable, and it is a large ${type === "bungalow" ? "single-storey" : ""} home, so the big decisions are the plot, the room arrangement and the wet areas.`,
    );
    lines.push("A sensible programme:");
    lines.push(`• Master bedroom with ensuite, plus ${beds - 1} more bedroom${beds - 1 === 1 ? "" : "s"} — family bedrooms grouped away from the parlour${parlours && parlours > 1 ? "s" : ""} for privacy and quiet.`);
    lines.push(parlours
      ? `• ${parlours} parlour${parlours === 1 ? "" : "s"}${parlours > 1 ? " — a main parlour for guests near the entrance, a family parlour deeper inside" : " near the entrance"}, plus dining next to the kitchen.`
      : "• Parlour near the entrance, dining next to the kitchen.");
    lines.push(`• Kitchen with store, laundry/utility, and ${baths} plus a guest WC is a sensible start — not every room needs its own bathroom; grouping wet areas keeps plumbing and drainage costs down.`);
    lines.push(type === "bungalow"
      ? `• As a bungalow everything sits on one floor, so the footprint is wide (typically about ${low}–${high} m² of floor area for this size) — plan on a generous plot with room for setbacks, parking, drainage and outdoor space.`
      : `• Typical floor area for this size is roughly ${low}–${high} m²; exact size depends on room dimensions and local rules.`);
    lines.push("Layout: put public rooms (parlour, dining) near the entrance, private bedrooms at the far end, and service rooms (kitchen, laundry, WCs) together so pipes and drainage run short. Give bedrooms light and cross-ventilation, and keep the main circulation simple so the house reads clearly from the door.");
    lines.push("Plot, cost and time: the real cost/time drivers are the roof span over the wide footprint, the number of wet areas, ground conditions and finishes — not the bedroom count alone. A wide bungalow roof and long drainage runs cost more per square metre than a compact two-storey of the same area, so confirm the plot size and shape early.");
  } else if (/cost|budget|price|much/.test(question.toLowerCase())) {
    lines.push("Costs can only be priced from recorded rates for your place — there is no single price for a building, and I will not invent one. The honest route is: create the project with its real location, draw the rooms in Studio, and let Build price the BOQ from sourced rates, so a price rise flags the budget instead of silently changing it.");
    lines.push("What drives the number most is floor area, the number of wet areas, roof span, ground conditions, finishes and procurement — in that order. Record a budget range and the rates you actually get quoted, and the BOQ will tell you where the money sits.");
  } else {
    const q = question.trim().replace(/\s+/g, " ");
    lines.push(`Here is the straight answer to "${q.slice(0, 160)}": start from what you want the building to do, then the rooms it needs, then the plot and the money — in that order.`);
    lines.push("A sensible programme: list every room the building must hold, group them into public, private and service zones, and keep wet areas together so plumbing and drainage stay short and cheap.");
    lines.push("Layout: public rooms near the entrance, private rooms away from it, service rooms grouped, and light and cross-ventilation for every room people sleep or sit in for long.");
    lines.push("Plot, cost and time: confirm the plot size and shape, ground conditions and the rules for your area first — those three decide more of the cost and programme than any single room choice. No invented prices or codes: anything that needs a local authority or a qualified professional must be verified locally.");
  }

  const factLines = facts.split("\n").map((l) => l.trim()).filter((l) => l && !/empty workspace|nothing is recorded|not yet started/i.test(l)).slice(0, 3);
  if (factLines.length && /Project record|BOQ:|Tasks:|Lifecycle:/.test(facts)) {
    lines.push(`From the project record: ${factLines.join(" ")}`);
  }
  lines.push("When you're ready (optional): turn this into a Design Studio conceptual plan pack or a real project, and the details that would sharpen it are location, plot size and budget range. Optional means optional — the answer above already stands on its own.");
  return lines.join("\n\n");
}

function deterministicDetail(prompt: string): string {
  const question = section(prompt, "The user asked:", "\n\nYou already answered:") || "";
  const { beds, type } = parseBuilding(question);
  const size = beds ? `Typical room sizes (labelled typical): master bedroom about 14–18 m², other bedrooms 10–14 m², parlour 20–30 m², kitchen 10–14 m², dining 12–16 m², bathrooms 4–6 m².` : "Typical room sizes (labelled typical): bedrooms 10–18 m², parlour 20–30 m², kitchen 10–14 m², dining 12–16 m², bathrooms 4–6 m².";
  return [
    "More detail:",
    size,
    "Wet areas and services: group kitchen, bathrooms, laundry and WCs on as few drainage runs as possible, keep the kitchen stack close to the bathrooms, and plan water storage and drainage falls from the start — retrofitting them is where budgets leak.",
    "Privacy, light and ventilation: bedrooms face the quieter side, parlours take the best light and the view, and every habitable room gets an opening for light and cross-ventilation. A long corridor in a wide single-storey plan wastes area — use the parlour and dining as the circulation heart where the plan allows.",
    type === "bungalow"
      ? "Structure and roof: a wide bungalow footprint means long roof spans — the roof structure, not the walls, is often the cost driver. Decide the roof form early (hipped vs gable), keep spans regular, and let the structural engineer confirm sizes; AI guidance is never a structural design."
      : "Structure: keep the structural grid regular, stack wet areas floor over floor where there is more than one storey, and let the structural engineer confirm sizes; AI guidance is never a structural design.",
    "Decide early vs later: decide the plot, room list, orientation and roof form early — they lock cost. Finishes, fittings and landscaping can wait. A sensible sequence is: confirm the plot and rules, settle the plan, get professional review, then price the BOQ from quoted rates before committing to procurement.",
  ].join("\n\n");
}

function deterministicBrief(prompt: string): Record<string, unknown> {
  const facts = prompt;
  const num = (re: RegExp): number | null => {
    const m = facts.match(re);
    return m ? Number(m[1]) : null;
  };
  const projectName = (facts.match(/Project record “([^”]+)”/) || [])[1]
    || (facts.match(/for the professional running this built-environment project/) ? "this project" : "this project");
  const failedChecks = num(/(\d+) failed/);
  const overdue = num(/(\d+) overdue/);
  const boqTotal = facts.match(/total ([A-Z]{3}) ([\d,]+)/);
  const budgetPct = num(/\((\d+)% of budget\)/);
  const headline = failedChecks
    ? `${projectName} needs attention: ${failedChecks} engineering check${failedChecks === 1 ? "" : "s"} failed — fix those before spending more on procurement.`
    : overdue
      ? `${projectName} is moving, but ${overdue} task${overdue === 1 ? "" : "s"} overdue — clear the overdue work first, then re-plan the programme.`
      : `${projectName}: the record is the starting point — work through the priorities below in order, and confirm anything unrecorded before committing money.`;
  const priorities = [
    failedChecks ? `Resolve the ${failedChecks} failed engineering check${failedChecks === 1 ? "" : "s"} with the responsible discipline and record the fix — nothing that depends on them should be procured until they pass.` : "Confirm the current lifecycle stage and what must be true to move to the next one; record the decision so the impact trail stays complete.",
    boqTotal ? `BOQ total is ${boqTotal[1]} ${boqTotal[2]}${budgetPct != null ? `, ${budgetPct}% of budget` : ""} — review the sections carrying the money first, and check every rate has a source and a date before relying on the total.` : "Build the BOQ from the Studio model so cost is tied to real quantities, with a source and date on every rate.",
    overdue ? `Clear the ${overdue} overdue task${overdue === 1 ? "" : "s"} or re-date them honestly — a programme that pretends overdue work is on track hides the real finish date.` : "Keep the programme honest: every item needs a real start, finish and progress, and anything past its finish date should be re-planned, not left.",
    "Walk the model for clashes and missing information before the next revision — a clash found on screen is cheap; one found on site is not.",
  ];
  const risks = [
    "Anything unrecorded (soil, approvals, rates without a source) is a risk, not a detail — name it and confirm it locally.",
    "AI guidance is not professional approval: structural sizes, compliance and safety need a qualified professional's sign-off.",
    "Prices move — a BOQ priced from old rates understates cost; re-quote before committing procurement.",
  ];
  const nextTasks = [
    { title: "Review and clear failed engineering checks", division: "engineering" },
    { title: "Re-price BOQ lines whose rates lack a source or date", division: "build" },
    { title: "Update the programme for overdue items", division: "build" },
    { title: "Record the next decision in the Decision Register", division: "intelligence" },
    { title: "Confirm planning limits with the local authority", division: "site" },
  ];
  return { headline, priorities: priorities.slice(0, 5), risks: risks.slice(0, 3), nextTasks };
}

async function openAiComplete<T extends z.ZodType>(
  prompt: string, options: InferenceCompleteOptions<T>,
): Promise<z.infer<T>> {
  const apiKey = process.env.OPENAI_API_KEY || "";
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const isObject = options.schema instanceof z.ZodObject;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), (options.timeout_secs ?? 35) * 1000);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          ...(options.system ? [{ role: "system", content: options.system }] : []),
          { role: "user", content: prompt },
        ],
        ...(isObject ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`OpenAI request failed: ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content ?? "";
    const parsed = isObject ? JSON.parse(content) : content;
    return options.schema.parse(parsed) as z.infer<T>;
  } finally {
    clearTimeout(timeout);
  }
}

/** Short opening from the deterministic answer: first two sentences, max 60 words. */
function shortOpening(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const two = sentences.slice(0, 2).join(" ");
  const words = two.split(/\s+/);
  return words.length > 60 ? `${words.slice(0, 60).join(" ")}…` : two;
}

/** Full structured agent answer, built deterministically from the prompt.
 * Facts come only from the prompt's recorded-facts section; nothing is
 * invented, nothing is priced, and the uncertainty says plainly that no
 * live model was used. */
function deterministicAgentAnswer(prompt: string): Record<string, unknown> {
  const text = deterministicChatAnswer(prompt);
  const factsSection = section(prompt, "PROJECT FACTS (use these; do not invent beyond them)", "\nQUESTION")
    || section(prompt, "CONTEXT", "\nQUESTION");
  const factLines = factsSection.split("\n").map((l) => l.trim())
    .filter((l) => l && !/empty workspace|nothing is recorded|not yet started/i.test(l)
      && /Project record|BOQ:|Tasks:|Lifecycle:/.test(factsSection)).slice(0, 3);
  const hasRecord = factLines.length > 0;
  return {
    body: text,
    verified: [],
    facts: factLines,
    assumptions: hasRecord
      ? ["The recorded facts above are taken as given; anything else in this answer is general programme guidance, not a finding about this specific project."]
      : ["No project record exists yet, so this is general programme guidance for the building type described — not advice about a specific plot, budget or jurisdiction."],
    estimates: [],
    recommendations: [
      "Create the project with its real location, then turn this into a Design Studio conceptual plan pack.",
      "Record plot size, budget range and local rules before pricing — Build prices the BOQ from sourced rates, not guesses.",
    ],
    missing: ["Country/city and plot size", "Budget range", "Local planning rules and approvals"],
    uncertainty: "Deterministic guidance from the question and the recorded facts only — no live model was used on this deployment, so treat this as a starting programme, not a design.",
    limitations: "AI guidance is never certified engineering, compliance or safety approval; a qualified professional must review anything structural, regulatory or safety-critical.",
  };
}

export const vercelInference: InferenceClient = {
  async complete(prompt, options) {
    const schema = options.schema;
    if (process.env.OPENAI_API_KEY) {
      try {
        return await openAiComplete(prompt, options);
      } catch (err) {
        if (err instanceof z.ZodError) throw new InferenceSchemaError(err.issues);
        throw err;
      }
    }
    // No LLM configured on this deployment: answer deterministically.
    const isString = schema instanceof z.ZodString;
    if (isString) {
      const text = prompt.includes("You already answered:")
        ? deterministicDetail(prompt)
        : deterministicChatAnswer(prompt);
      return schema.parse(text) as z.infer<typeof schema>;
    }
    if (schema instanceof z.ZodObject) {
      const shape = (schema as z.ZodObject).shape as Record<string, unknown>;
      if ("headline" in shape && "priorities" in shape && "nextTasks" in shape) {
        return schema.parse(deterministicBrief(prompt)) as z.infer<typeof schema>;
      }
      if ("answer" in shape) {
        return schema.parse({ answer: shortOpening(deterministicChatAnswer(prompt)) }) as z.infer<typeof schema>;
      }
      if ("body" in shape && "facts" in shape && "missing" in shape) {
        return schema.parse(deterministicAgentAnswer(prompt)) as z.infer<typeof schema>;
      }
    }
    throw new Error(
      "AI generation on this Vercel deployment needs an LLM API key (set OPENAI_API_KEY in the project environment). The question is saved, so ask again once it is set.",
    );
  },
};
