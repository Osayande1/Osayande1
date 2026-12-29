import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { bytesToBase64 } from "@hatch/space-sdk/client";
// VERCEL PORT ONLY: the reference images travel as base64 data URIs
// from ./reference-images instead of binary .jpg imports, because the
// GitHub snapshot push accepts UTF-8 text only. Reference material is
// for study inside the app, labelled as reference — never presented
// as ARCHSPHERE's own work.
import { refExterior1, refExterior2, refInterior1, refInterior2, refModel1, refModel2, refLandscape1, refLandscape2, refDusk1, refDusk2 } from "./reference-images";
import { api } from "./api";
import { AppIcon } from "./AppIcons";
import { Empty, ErrorLine, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

/* ARCHSPHERE Architectural Reference Library (Studio).
 *
 * The founder's STYLARC study-guide pictures, redesigned from one long
 * vertical article list into a structured, image-led library: search,
 * category filters, a two-column phone grid, a details sheet, a
 * full-screen viewer, compare, save-to-collection, add-to-project and
 * AI design analysis of what is visibly supported.
 *
 * These images belong to STYLARC or their original creators. They are
 * reference inspiration for what ARCHSPHERE Studio should learn to
 * produce — they are NOT ARCHSPHERE projects, not completed
 * ARCHSPHERE work, and not commercial assets. Cards carry a small
 * source label only; the complete attribution is shown once in the
 * library footer and in full when a reference is opened, so the
 * disclaimer is never repeated down a long list.
 *
 * Connected to Studio: saving puts the reference on the project's
 * mood board (collection), and adding attaches it to the project as a
 * Reference-to-Construction reference the team can develop an
 * original building from. No schema or existing data is changed —
 * both writes use actions that already exist, and only on a tap. */

type FilterId = "all" | "exterior" | "interiors" | "models" | "floorplans" | "landscape" | "dusk";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All references" },
  { id: "exterior", label: "Exterior" },
  { id: "interiors", label: "Interiors" },
  { id: "models", label: "3D models" },
  { id: "floorplans", label: "Floor plans" },
  { id: "landscape", label: "Landscape" },
  { id: "dusk", label: "Dusk" },
];

type ReferenceItem = {
  id: string;
  title: string;
  caption: string;
  src: string;
  alt: string;
  filter: Exclude<FilterId, "all">;
  category: string;
  sourceShort: string;
  kind: "photo" | "drawing" | "model";
  materials: string[];
  study: string[];
  tags: string;
};

const FULL_ATTRIBUTION =
  "Reference inspiration — STYLARC / original creators. Not an ARCHSPHERE project, not completed ARCHSPHERE work, and not a commercial asset. Shown for study only, so Studio can learn the standard and produce original ARCHSPHERE designs.";

const REFERENCES: ReferenceItem[] = [
  {
    id: "exterior-1",
    title: "Luxury residential exterior",
    caption: "Glass, stone and a pool terrace composed as one form",
    src: refExterior1,
    alt: "Reference picture: glass and stone house with pool terrace at blue hour",
    filter: "exterior",
    category: "Exterior",
    sourceShort: "STYLARC · Exterior reference",
    kind: "photo",
    materials: ["Glass", "Stone", "Timber screens", "Concrete"],
    study: [
      "Building form and proportions",
      "Materials and facade composition",
      "Roof design and window arrangement",
      "Outdoor spaces and landscaping",
    ],
    tags: "luxury house villa pool terrace glass stone roofline facade blue hour",
  },
  {
    id: "exterior-2",
    title: "Timber and glass exterior",
    caption: "Timber, glass and white volumes over a pool court",
    src: refExterior2,
    alt: "Reference picture: timber and glass house with pool in daylight",
    filter: "exterior",
    category: "Exterior",
    sourceShort: "STYLARC · Exterior reference",
    kind: "photo",
    materials: ["Timber cladding", "Glass", "White render"],
    study: [
      "Building proportions and overall form",
      "Glass and concrete together",
      "Rooflines and facade details",
      "Terraces, pools and landscaping integration",
    ],
    tags: "timber cladding white volumes pool court daylight modern house",
  },
  {
    id: "interior-1",
    title: "Interior architecture",
    caption: "A furnished living room reading through full-height glass",
    src: refInterior1,
    alt: "Reference picture: furnished living room with full-height glass to a garden",
    filter: "interiors",
    category: "Interiors",
    sourceShort: "STYLARC · Interior reference",
    kind: "photo",
    materials: ["Glass", "Stone", "Timber", "Soft furnishing"],
    study: [
      "Natural light through full-height windows",
      "Furniture placement and ceiling height",
      "Interior materials and atmosphere",
      "Room-to-room transitions to the garden",
    ],
    tags: "living room sofa full height glass garden light ceiling interior",
  },
  {
    id: "interior-2",
    title: "Kitchen interior",
    caption: "Kitchen island, marble and tall windows to the trees",
    src: refInterior2,
    alt: "Reference picture: kitchen with marble island and stools",
    filter: "interiors",
    category: "Interiors",
    sourceShort: "STYLARC · Interior reference",
    kind: "photo",
    materials: ["Marble", "Timber", "Glass"],
    study: [
      "Island proportions and circulation",
      "Marble and timber material pairing",
      "Tall windows and daylight to work surfaces",
      "Realistic lighting and atmosphere",
    ],
    tags: "kitchen island marble stools windows trees interior",
  },
  {
    id: "model-1",
    title: "Exploded 3D model",
    caption: "Exploded model — roof, floors and plan as separate layers",
    src: refModel1,
    alt: "Reference picture: exploded architectural model with roof lifted off the floor plan",
    filter: "models",
    category: "3D models",
    sourceShort: "Technical reference",
    kind: "model",
    materials: ["Model layers", "Roof plane", "Floor plates"],
    study: [
      "Separation of floors and architectural elements",
      "How the building reads before final rendering",
      "Sections, elevations and the 3D model together",
      "Technical drawings kept consistent with the model",
    ],
    tags: "exploded axonometric model roof floors layers technical 3d",
  },
  {
    id: "model-2",
    title: "Architectural floor plans",
    caption: "Furnished floor plans, level by level, from one model",
    src: refModel2,
    alt: "Reference picture: furnished floor plans for three levels of a house",
    filter: "floorplans",
    category: "Floor plans",
    sourceShort: "Drawing reference",
    kind: "drawing",
    materials: ["Furnished plans", "Level plates", "Pool court"],
    study: [
      "Floor-plan organisation level by level",
      "Furniture proving room sizes and circulation",
      "One model producing every drawing",
      "Plan, section and visualisation staying consistent",
    ],
    tags: "floor plan furnished levels drawing layout rooms pool",
  },
  {
    id: "landscape-1",
    title: "Landscape and pool terrace",
    caption: "Pool, stone terrace and retaining planting",
    src: refLandscape1,
    alt: "Reference picture: oval pool and stone terrace beside a house",
    filter: "landscape",
    category: "Landscape",
    sourceShort: "STYLARC · Landscape reference",
    kind: "photo",
    materials: ["Stone terrace", "Water", "Planting"],
    study: [
      "How the building connects to its surroundings",
      "Swimming pools and outdoor spaces",
      "Landscape materials and retaining edges",
      "Exterior lighting around water",
    ],
    tags: "pool terrace stone planting garden landscape water",
  },
  {
    id: "landscape-2",
    title: "Courtyard landscape",
    caption: "Water and planting carried into the courtyard",
    src: refLandscape2,
    alt: "Reference picture: stream and courtyard garden inside a house",
    filter: "landscape",
    category: "Landscape",
    sourceShort: "STYLARC · Landscape reference",
    kind: "photo",
    materials: ["Water feature", "Planting", "Stone"],
    study: [
      "Water features inside the plan",
      "Planting carried into the courtyard",
      "Inside and outside read as one space",
      "Landscape materials against architecture",
    ],
    tags: "courtyard stream garden water planting inside outside",
  },
  {
    id: "dusk-1",
    title: "Dusk presentation",
    caption: "Warm rooms glowing through glass, reflected in water",
    src: refDusk1,
    alt: "Reference picture: glass house at dusk reflected in a pool",
    filter: "dusk",
    category: "Dusk",
    sourceShort: "STYLARC · Dusk reference",
    kind: "photo",
    materials: ["Glass", "Warm interior light", "Water reflection"],
    study: [
      "Interior lights visible through windows",
      "Glass reflections and evening atmosphere",
      "Realistic shadows at dusk",
      "Material realism in low light",
    ],
    tags: "dusk evening photorealistic glowing glass reflection pool night",
  },
  {
    id: "dusk-2",
    title: "Dusk gable presentation",
    caption: "Dusk sky, lit interiors and materials reading truly",
    src: refDusk2,
    alt: "Reference picture: tall glass gable house at dusk with stone chimney",
    filter: "dusk",
    category: "Dusk",
    sourceShort: "STYLARC · Dusk reference",
    kind: "photo",
    materials: ["Glass gable", "Stone chimney", "Timber"],
    study: [
      "Tall gable form against the dusk sky",
      "Lit interiors showing the plan at night",
      "Stone, timber and glass reading truly",
      "Photorealistic presentation standard",
    ],
    tags: "dusk gable chimney stone photorealistic evening presentation",
  },
];

const COLLECTION_KEY = "archsphere-reference-collection-v1";
const MAX_COMPARE = 4;

type AiAnalysis = {
  observed: string[];
  notVisible: string[];
  designDirections: string[];
  limitation: string;
};

function loadCollection(): string[] {
  try {
    const raw = localStorage.getItem(COLLECTION_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

async function imageBase64(src: string): Promise<string> {
  const res = await fetch(src);
  if (!res.ok) throw new Error("That picture could not be loaded for analysis — try again.");
  return bytesToBase64(new Uint8Array(await res.arrayBuffer()));
}

function jumpToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function ReferenceBoard({ projectId, projectName }: {
  projectId?: number;
  projectName?: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>(loadCollection);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [analyses, setAnalyses] = useState<Record<string, AiAnalysis>>({});
  const serverSavedRef = useRef<Set<string>>(new Set(loadCollection()));

  const selected = REFERENCES.find((r) => r.id === selectedId) ?? null;
  const viewer = REFERENCES.find((r) => r.id === viewerId) ?? null;
  const compareItems = compareIds
    .map((id) => REFERENCES.find((r) => r.id === id))
    .filter((r): r is ReferenceItem => Boolean(r));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return REFERENCES.filter((r) => {
      if (filter !== "all" && r.filter !== filter) return false;
      if (savedOnly && !savedIds.includes(r.id)) return false;
      if (!q) return true;
      const haystack = `${r.title} ${r.caption} ${r.category} ${r.materials.join(" ")} ${r.study.join(" ")} ${r.tags}`.toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [query, filter, savedOnly, savedIds]);

  const persistCollection = (ids: string[]) => {
    setSavedIds(ids);
    try { localStorage.setItem(COLLECTION_KEY, JSON.stringify(ids)); } catch { /* private mode */ }
  };

  const saveToCollection = useMutation({
    mutationFn: async (item: ReferenceItem) => {
      if (projectId && !serverSavedRef.current.has(item.id)) {
        await api.addMoodBoardItem({
          projectId,
          kind: "style",
          title: item.title,
          detail: `${item.caption} · ${item.sourceShort}. Reference inspiration — not an ARCHSPHERE project.`,
          swatch: "",
          addedBy: "",
        });
        serverSavedRef.current.add(item.id);
      }
      return item;
    },
    onSuccess: (item) => {
      setActionError("");
      setNotice(projectId
        ? `Saved “${item.title}” to your collection and this project's mood board.`
        : `Saved “${item.title}” to your collection on this device.`);
    },
    onError: (e) => setActionError(errMsg(e, "That reference could not be saved to the project mood board.")),
  });

  const toggleSaved = (item: ReferenceItem) => {
    if (savedIds.includes(item.id)) {
      persistCollection(savedIds.filter((id) => id !== item.id));
      setNotice(`Removed “${item.title}” from your collection. Anything already on the project mood board stays there.`);
      return;
    }
    persistCollection([...savedIds, item.id]);
    saveToCollection.mutate(item);
  };

  const addToProject = useMutation({
    mutationFn: async (item: ReferenceItem) => {
      if (!projectId) throw new Error("Open a project first, then add the reference to it.");
      await api.r2cSaveReference({
        projectId,
        kind: item.kind,
        title: item.title,
        sourceLabel: `Architectural Reference Library · ${item.sourceShort}`,
        description: `${item.caption}. What to study: ${item.study.join("; ")}. Materials to study: ${item.materials.join(", ")}. ${FULL_ATTRIBUTION}`,
        observed: {},
        estimated: {},
        unknown: {},
      });
      return item;
    },
    onSuccess: (item) => {
      setActionError("");
      setAddedIds((ids) => (ids.includes(item.id) ? ids : [...ids, item.id]));
      setNotice(`Added “${item.title}” to ${projectName ?? "this project"} as a Reference-to-Construction reference.`);
    },
    onError: (e) => setActionError(errMsg(e, "That reference could not be added to the project.")),
  });

  const analyse = useMutation({
    mutationFn: async (item: ReferenceItem) => {
      const dataBase64 = await imageBase64(item.src);
      const result = await api.analyseReferenceImage({
        projectId: projectId ?? null,
        title: item.title,
        category: item.category,
        caption: item.caption,
        dataBase64,
        mimeType: "image/jpeg",
      }) as unknown as AiAnalysis;
      return { item, result };
    },
    onSuccess: ({ item, result }) => {
      setActionError("");
      setAnalyses((prev) => ({ ...prev, [item.id]: result }));
    },
    onError: (e) => setActionError(errMsg(e, "The AI design analysis could not be completed — try again.")),
  });

  const toggleCompare = (item: ReferenceItem) => {
    setActionError("");
    if (compareIds.includes(item.id)) {
      setCompareIds(compareIds.filter((id) => id !== item.id));
      return;
    }
    if (compareIds.length >= MAX_COMPARE) {
      setActionError(`Compare holds up to ${MAX_COMPARE} references — remove one first.`);
      return;
    }
    setCompareIds([...compareIds, item.id]);
  };

  const stepViewer = (dir: 1 | -1) => {
    if (!viewer) return;
    const pool = shown.length ? shown : REFERENCES;
    const idx = pool.findIndex((r) => r.id === viewer.id);
    const next = pool[(idx + dir + pool.length) % pool.length];
    if (next) setViewerId(next.id);
  };

  useEffect(() => {
    if (!selected && !viewer && !compareOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (viewer) setViewerId(null);
        else if (compareOpen) setCompareOpen(false);
        else setSelectedId(null);
      }
      if (viewer && e.key === "ArrowRight") stepViewer(1);
      if (viewer && e.key === "ArrowLeft") stepViewer(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, viewer, compareOpen, shown]);

  const useInStudio = (item: ReferenceItem) => {
    if (projectId && !addedIds.includes(item.id)) addToProject.mutate(item);
    setSelectedId(null);
    setViewerId(null);
    window.setTimeout(() => jumpToId("reference-to-construction"), 60);
  };

  const analysis = selected ? analyses[selected.id] : undefined;

  return (
    <section id="studio-reference-board" data-panel className="app-panel scroll-mt-3">
      {/* Library header — compact, so the pictures get the screen. */}
      <div className="app-panel-head px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold tracking-tight">ARCHSPHERE Studio</p>
          <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] px-3 py-1 text-xs font-bold text-[var(--accent-soft)]">
            Design references
          </span>
        </div>
        <h3 className="mt-2 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
          Architectural Reference Library
        </h3>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Explore architectural ideas, technical drawings, materials and visualisation.
        </p>

        <div className="relative mt-3">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]">
            <AppIcon name="search" className="h-5 w-5" />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search buildings, styles, materials..."
            aria-label="Search buildings, styles, materials"
            className={`${inputCls} pl-10 pr-16`}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")}
              className="absolute right-1.5 top-1/2 min-h-9 -translate-y-1/2 rounded-md px-2.5 text-xs font-bold text-[var(--accent-soft)]">
              Clear
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Reference categories">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`min-h-10 rounded-full px-3.5 text-[13px] font-bold ${filter === f.id
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--dim)]"}`}>
              {f.label}
            </button>
          ))}
          <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly((v) => !v)}
            className={`min-h-10 rounded-full px-3.5 text-[13px] font-bold ${savedOnly
              ? "bg-[var(--accent)] text-[var(--on-accent)]"
              : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            Saved ({savedIds.length})
          </button>
        </div>
      </div>

      <div className="px-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
          <p className="text-[13px] font-semibold text-[var(--dim)]" aria-live="polite">
            {shown.length} of {REFERENCES.length} references
            {filter !== "all" ? ` · ${FILTERS.find((f) => f.id === filter)?.label}` : ""}
            {savedOnly ? " · saved only" : ""}
          </p>
          {compareIds.length > 0 && (
            <span className="text-[13px] font-semibold text-[var(--dim)]">
              {compareIds.length} selected to compare
            </span>
          )}
        </div>

        {notice && (
          <p className="mt-2 rounded-md bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-3 py-2 text-sm font-semibold text-[var(--success)]" role="status">
            {notice}
          </p>
        )}
        <ErrorLine error={actionError} />

        {shown.length === 0 ? (
          <Empty title="No references match">
            {savedOnly && savedIds.length === 0
              ? "Nothing saved yet — tap Save on a reference and it will collect here."
              : "Try a different search or category."}
            <span className="mt-3 block">
              <button type="button" className={ghostBtn}
                onClick={() => { setQuery(""); setFilter("all"); setSavedOnly(false); }}>
                Show all references
              </button>
            </span>
          </Empty>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
            {shown.map((item) => {
              const saved = savedIds.includes(item.id);
              const comparing = compareIds.includes(item.id);
              return (
                <article key={item.id} className="min-w-0">
                  <div className="relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
                    <button type="button" className="block w-full"
                      aria-label={`Open reference details: ${item.title}`}
                      onClick={() => { setSelectedId(item.id); setActionError(""); }}>
                      <img src={item.src} alt={item.alt} loading="lazy"
                        className="aspect-[4/3] w-full object-cover" />
                    </button>
                    <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">
                      {item.category}
                    </span>
                    <button type="button" aria-pressed={saved}
                      aria-label={saved ? `Remove ${item.title} from collection` : `Save ${item.title} to collection`}
                      onClick={() => toggleSaved(item)}
                      className={`absolute right-2 top-2 flex min-h-9 min-w-9 items-center justify-center rounded-full text-sm font-bold ${saved
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-white/90 text-[#172B4D]"}`}>
                      {saved ? "✓" : "＋"}
                    </button>
                    <button type="button" aria-pressed={comparing}
                      aria-label={comparing ? `Remove ${item.title} from compare` : `Add ${item.title} to compare`}
                      onClick={() => toggleCompare(item)}
                      className={`absolute bottom-2 right-2 min-h-9 rounded-full px-2.5 text-[11.5px] font-bold ${comparing
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-white/90 text-[#172B4D]"}`}>
                      {comparing ? "✓ Compare" : "Compare"}
                    </button>
                  </div>
                  <button type="button" className="block w-full pt-2 text-left"
                    aria-label={`Open reference details: ${item.title}`}
                    onClick={() => { setSelectedId(item.id); setActionError(""); }}>
                    <span className="block text-sm font-bold leading-snug sm:text-base">{item.title}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-[var(--dim)]">{item.sourceShort}</span>
                  </button>
                </article>
              );
            })}
          </div>
        )}

        {compareItems.length > 0 && (
          <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 shadow-lg">
            <span className="flex -space-x-2">
              {compareItems.map((item) => (
                <img key={item.id} src={item.src} alt="" className="h-10 w-12 rounded-md border-2 border-[var(--surface)] object-cover" />
              ))}
            </span>
            <span className="min-w-0 flex-1 text-sm font-bold">
              Compare {compareItems.length} reference{compareItems.length === 1 ? "" : "s"}
              {compareItems.length === 1 ? " — pick at least one more" : ""}
            </span>
            <button type="button" disabled={compareItems.length < 2}
              onClick={() => setCompareOpen(true)} className={`${primaryBtn} px-4 disabled:opacity-50`}>
              View compare
            </button>
            <button type="button" onClick={() => setCompareIds([])} className={`${ghostBtn} px-3`}>
              Clear
            </button>
          </div>
        )}

        <p className="mt-5 border-t border-[var(--border)] pt-3 text-[13px] leading-relaxed text-[var(--dim)]">
          {FULL_ATTRIBUTION} The study guide's central lesson is one building presented as
          concept, technical model and finished visualisation, consistent at every stage —
          the standard Studio is built to, with original ARCHSPHERE designs.
        </p>
      </div>

      {/* Reference details sheet */}
      {selected && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 sm:items-center sm:p-6"
          role="dialog" aria-modal="true" aria-label={`Reference details: ${selected.title}`}>
          <button type="button" aria-label="Close reference details" onClick={() => setSelectedId(null)}
            className="absolute inset-0 cursor-default" />
          <div className="relative max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-[var(--surface)] text-[var(--text)] shadow-2xl sm:rounded-2xl">
            <div className="relative">
              <img src={selected.src} alt={selected.alt} className="aspect-[16/10] w-full object-cover" />
              <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-bold text-white">
                {selected.category}
              </span>
              <button type="button" onClick={() => setSelectedId(null)} aria-label="Close reference details"
                className="absolute right-3 top-3 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/95 text-[#172B4D]">
                <AppIcon name="close" className="h-5 w-5" />
              </button>
              <button type="button" onClick={() => setViewerId(selected.id)}
                className="absolute bottom-3 right-3 min-h-11 rounded-full bg-black/65 px-4 text-sm font-bold text-white">
                Full screen
              </button>
            </div>

            <div className="px-4 py-4 sm:px-6">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">Reference details</p>
              <h4 className="mt-1 text-xl font-bold leading-tight tracking-tight sm:text-2xl">{selected.title}</h4>
              <p className="mt-1 text-sm text-[var(--dim)]">{selected.caption}</p>
              <p className="mt-1 text-[13px] font-semibold text-[var(--dim)]">{selected.sourceShort}</p>

              <h5 className="mt-4 text-sm font-bold">What to study</h5>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                {selected.study.map((point) => <li key={point}>{point}</li>)}
              </ul>

              <h5 className="mt-4 text-sm font-bold">Materials to study</h5>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {selected.materials.map((m) => (
                  <span key={m} className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-semibold">{m}</span>
                ))}
              </div>

              <p className="mt-4 rounded-md bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-3 py-2.5 text-[13px] font-semibold leading-relaxed text-[var(--warning-text)]">
                Source and ownership: {FULL_ATTRIBUTION}
              </p>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={() => toggleSaved(selected)}
                  aria-pressed={savedIds.includes(selected.id)} className={ghostBtn}>
                  {savedIds.includes(selected.id) ? "✓ Saved to collection" : "Save to collection"}
                </button>
                <button type="button"
                  disabled={!projectId || addedIds.includes(selected.id) || addToProject.isPending}
                  onClick={() => addToProject.mutate(selected)} className={`${ghostBtn} disabled:opacity-60`}>
                  {!projectId
                    ? "Add to project — open a project first"
                    : addedIds.includes(selected.id)
                      ? `✓ Added to ${projectName ?? "project"}`
                      : addToProject.isPending
                        ? "Adding…"
                        : `Add to ${projectName ?? "project"}`}
                </button>
                <button type="button" onClick={() => toggleCompare(selected)}
                  aria-pressed={compareIds.includes(selected.id)} className={ghostBtn}>
                  {compareIds.includes(selected.id) ? "✓ In compare" : "Compare references"}
                </button>
                <button type="button" disabled={analyse.isPending}
                  onClick={() => analyse.mutate(selected)} className={`${ghostBtn} disabled:opacity-60`}>
                  {analyse.isPending ? "Analysing picture…" : analysis ? "Run AI design analysis again" : "AI design analysis"}
                </button>
              </div>
              <button type="button" onClick={() => useInStudio(selected)} className={`${primaryBtn} mt-2 w-full`}>
                Use as inspiration in Studio
              </button>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
                Adds this reference to the project (if not already added) and opens
                Reference-to-Construction, where an original building is developed from it.
                AI analysis uses 1 AI credit where credits apply.
              </p>
              {notice && <p className="mt-2 text-sm font-semibold text-[var(--success)]" role="status">{notice}</p>}
              <ErrorLine error={actionError} />

              {analysis && (
                <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3">
                  <h5 className="text-sm font-bold">AI design analysis — visible features only</h5>
                  <h6 className="mt-3 text-[13px] font-bold text-[var(--success)]">Visibly supported</h6>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                    {analysis.observed.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                  <h6 className="mt-3 text-[13px] font-bold text-[var(--warning-text)]">Not visible — cannot be known from this picture</h6>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                    {analysis.notVisible.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                  <h6 className="mt-3 text-[13px] font-bold">Design directions to explore</h6>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                    {analysis.designDirections.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                  <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">{analysis.limitation}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compare view */}
      {compareOpen && compareItems.length >= 2 && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 sm:items-center sm:p-6"
          role="dialog" aria-modal="true" aria-label="Compare references">
          <button type="button" aria-label="Close compare" onClick={() => setCompareOpen(false)}
            className="absolute inset-0 cursor-default" />
          <div className="relative max-h-[94dvh] w-full max-w-5xl overflow-y-auto rounded-t-2xl bg-[var(--surface)] text-[var(--text)] shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <h4 className="text-lg font-bold tracking-tight">Compare references</h4>
              <button type="button" onClick={() => setCompareOpen(false)} aria-label="Close compare"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border-strong)]">
                <AppIcon name="close" className="h-5 w-5" />
              </button>
            </div>
            <div className={`grid gap-3 px-4 pb-5 sm:px-6 ${compareItems.length > 2 ? "grid-cols-2 xl:grid-cols-4" : "grid-cols-2"}`}>
              {compareItems.map((item) => (
                <article key={item.id} className="min-w-0">
                  <button type="button" className="block w-full" aria-label={`View ${item.title} full screen`}
                    onClick={() => setViewerId(item.id)}>
                    <img src={item.src} alt={item.alt} className="aspect-[4/3] w-full rounded-lg border border-[var(--border)] object-cover" />
                  </button>
                  <h5 className="mt-2 text-sm font-bold leading-snug sm:text-base">{item.title}</h5>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">{item.sourceShort}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">{item.caption}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed">
                    <span className="font-semibold">Materials: </span>{item.materials.join(", ")}
                  </p>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
                    {item.study.slice(0, 3).map((point) => <li key={point}>{point}</li>)}
                  </ul>
                  <button type="button" onClick={() => { setCompareOpen(false); setSelectedId(item.id); }}
                    className="mt-2 min-h-10 text-sm font-bold text-[var(--accent-soft)]">
                    Open details
                  </button>
                </article>
              ))}
            </div>
            <p className="px-4 pb-5 text-[13px] leading-relaxed text-[var(--dim)] sm:px-6">{FULL_ATTRIBUTION}</p>
          </div>
        </div>
      )}

      {/* Full-screen viewer */}
      {viewer && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-black text-white"
          role="dialog" aria-modal="true" aria-label={`Full-screen reference: ${viewer.title}`}>
          <div className="flex items-center justify-between gap-2 px-3 py-2 pt-safe">
            <p className="min-w-0 truncate text-sm font-bold">{viewer.title}</p>
            <button type="button" onClick={() => setViewerId(null)} aria-label="Close full-screen viewer"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
              <AppIcon name="close" className="h-5 w-5" />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
            <img src={viewer.src} alt={viewer.alt} className="max-h-full max-w-full object-contain" />
            <button type="button" onClick={() => stepViewer(-1)} aria-label="Previous reference"
              className="absolute left-2 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-xl font-bold text-white">
              ‹
            </button>
            <button type="button" onClick={() => stepViewer(1)} aria-label="Next reference"
              className="absolute right-2 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-xl font-bold text-white">
              ›
            </button>
          </div>
          <div className="px-4 pb-4 pb-safe">
            <p className="text-center text-sm font-semibold">{viewer.caption}</p>
            <p className="mt-0.5 text-center text-xs text-white/70">{viewer.sourceShort} · Reference inspiration, not an ARCHSPHERE project</p>
            <div className="mt-3 flex gap-2">
              <button type="button"
                onClick={() => { setViewerId(null); setSelectedId(viewer.id); }}
                className="min-h-12 flex-1 rounded-lg border border-white/40 px-4 text-sm font-bold text-white">
                Reference details
              </button>
              <button type="button" onClick={() => toggleSaved(viewer)}
                aria-pressed={savedIds.includes(viewer.id)}
                className="min-h-12 flex-1 rounded-lg bg-white px-4 text-sm font-bold text-black">
                {savedIds.includes(viewer.id) ? "✓ Saved" : "Save to collection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** The Architectural Reference Library — kept under its Studio name. */
export const ReferenceLibrary = ReferenceBoard;
