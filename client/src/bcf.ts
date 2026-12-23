/**
 * BCF 3.0 packaging for coordination topics.
 *
 * A real .bcf file is a ZIP containing `bcf.version`, one `markup.bcf`
 * (all topics, with comments) and one `viewpoint_<guid>.bcfv` per topic.
 * Viewpoints carry a perspective camera over the model centre — the
 * camera is real geometry (position, direction, up), not a screenshot:
 * snapshots are not written yet, and the export says so.
 *
 * Import reads packaged .bcf files (and the older BCF-style XML) back
 * into topics, preserving title, discipline, severity, status and
 * assignee, with open-topic dedupe handled by the server.
 */
import { readZip, writeZip } from "./zip";

export type BcfTopicInput = {
  id: number;
  title: string;
  discipline: string;
  status: string;
  severity: string;
  assignee: string;
  description: string;
  viewpoint: string;
  markup: string;
  createdAt: string;
  roomIds: string;
  comments?: { author: string; body: string; createdAt: string }[];
};

const xml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type ModelCentre = { x: number; y: number; z: number };

/** Build a BCF 3.0 package from the project's topics. */
export function buildBcfPackage(
  projectName: string,
  topics: BcfTopicInput[],
  centre: ModelCentre,
): Blob {
  const files: { name: string; content: string }[] = [
    {
      name: "bcf.version",
      content: `<?xml version="1.0" encoding="UTF-8"?>\n<Version VersionId="3.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="https://github.com/buildingSMART/BCF-XML/blob/release_3_0/Schemas/version.xsd" />\n`,
    },
  ];
  const markupTopics = topics.map((t, i) => {
    const guid = `archsphere-${t.id}`;
    const viewpointGuid = `vp-${t.id}`;
    const comments = (t.comments ?? []).map((c) => `      <Comment Guid="c-${xml(c.author)}-${i}">
        <Date>${xml(c.createdAt)}</Date>
        <Author>${xml(c.author)}</Author>
        <Comment>${xml(c.body)}</Comment>
      </Comment>`).join("\n");
    return `  <Topic Guid="${guid}" TopicType="${xml(t.discipline)}" TopicStatus="${xml(t.status)}">
    <ReferenceLink>ARCHSPHERE project: ${xml(projectName)} · topic ${i + 1}</ReferenceLink>
    <Title>${xml(t.title)}</Title>
    <Priority>${xml(t.severity)}</Priority>
    <Index>${i}</Index>
    <Labels>${xml(t.severity)}</Labels>
    <CreationDate>${xml(t.createdAt)}</CreationDate>
    <AssignedTo>${xml(t.assignee)}</AssignedTo>
    <Description>${xml(t.description)}</Description>
    <Viewpoint>${xml(t.viewpoint)}</Viewpoint>
    <Markup>${xml(t.markup)}</Markup>
    <Viewpoints>
      <Viewpoint Guid="${viewpointGuid}" />
    </Viewpoints>
${comments ? `    <Comments>\n${comments}\n    </Comments>` : ""}
  </Topic>`;
  }).join("\n");
  files.push({
    name: "markup.bcf",
    content: `<?xml version="1.0" encoding="UTF-8"?>\n<Markup xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="https://github.com/buildingSMART/BCF-XML/blob/release_3_0/Schemas/markup.xsd">\n  <Header>\n    <File IfcProject="ARCHSPHERE" IfcSpatialStructureElement="${xml(projectName)}" isExternal="false">\n      <Filename>${xml(projectName)}</Filename>\n      <Date>${new Date().toISOString().slice(0, 10)}</Date>\n    </File>\n  </Header>\n${markupTopics}\n</Markup>\n`,
  });
  for (const t of topics) {
    const cam = {
      x: centre.x + 12, y: centre.y - 14, z: centre.z + 9,
    };
    const dir = {
      x: centre.x - cam.x, y: centre.y - cam.y, z: centre.z - cam.z,
    };
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
    files.push({
      name: `viewpoint_vp-${t.id}.bcfv`,
      content: `<?xml version="1.0" encoding="UTF-8"?>\n<VisualizationInfo Guid="vp-${t.id}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="https://github.com/buildingSMART/BCF-XML/blob/release_3_0/Schemas/visualizationinfo.xsd">\n  <Components>\n    <ViewSetupHints SpacesVisible="true" SpaceBoundariesVisible="true" OpeningsVisible="true" />\n  </Components>\n  <PerspectiveCamera>\n    <CameraViewPoint><X>${cam.x.toFixed(2)}</X><Y>${cam.y.toFixed(2)}</Y><Z>${cam.z.toFixed(2)}</Z></CameraViewPoint>\n    <CameraDirection><X>${(dir.x / len).toFixed(4)}</X><Y>${(dir.y / len).toFixed(4)}</Y><Z>${(dir.z / len).toFixed(4)}</Z></CameraDirection>\n    <CameraUpVector><X>0</X><Y>0</Y><Z>1</Z></CameraUpVector>\n    <FieldOfView>60</FieldOfView>\n  </PerspectiveCamera>\n  <ClippingPlanes />\n</VisualizationInfo>\n`,
    });
  }
  return writeZip(files);
}

export type BcfParsedTopic = {
  title: string; discipline: string; severity: "low" | "medium" | "high";
  status: "open" | "in_review" | "resolved" | "closed";
  assignee: string; description: string; sourceKey: string;
};

/** Parse topics out of a BCF markup document (packaged or standalone XML). */
export function parseBcfMarkup(markupXml: string): BcfParsedTopic[] {
  const doc = new DOMParser().parseFromString(markupXml, "text/xml");
  const nodes = Array.from(doc.querySelectorAll("Topic"));
  const text = (node: Element, tag: string) => node.querySelector(tag)?.textContent?.trim() ?? "";
  return nodes.slice(0, 200).map((node) => {
    const severityRaw = (text(node, "Priority") || node.getAttribute("Priority") || "").toLowerCase();
    const statusRaw = (node.getAttribute("TopicStatus") || text(node, "TopicStatus") || "open").toLowerCase().replace(/[\s-]+/g, "_");
    return {
      title: (text(node, "Title") || "Imported coordination topic").slice(0, 240),
      discipline: (node.getAttribute("TopicType") || text(node, "TopicType") || "Coordination").slice(0, 60),
      severity: (["low", "medium", "high"].includes(severityRaw) ? severityRaw : "medium") as "low" | "medium" | "high",
      status: (["open", "in_review", "resolved", "closed"].includes(statusRaw) ? statusRaw : "open") as "open" | "in_review" | "resolved" | "closed",
      assignee: text(node, "AssignedTo").slice(0, 120),
      description: text(node, "Description").slice(0, 2000),
      sourceKey: `bcf-${node.getAttribute("Guid") || text(node, "Title")}`.slice(0, 120),
    };
  });
}

/** Read a .bcf package (zip) or a standalone markup XML file. */
export async function parseBcfFile(file: File): Promise<BcfParsedTopic[]> {
  if (file.name.toLowerCase().endsWith(".bcf") || file.type === "application/zip") {
    const entries = await readZip(file);
    const markup = entries.find((e) => e.name.toLowerCase() === "markup.bcf")
      ?? entries.find((e) => e.name.toLowerCase().endsWith(".bcf"));
    if (!markup) throw new Error("No markup.bcf found in that package.");
    const topics = parseBcfMarkup(markup.text);
    if (!topics.length) throw new Error("No Topic elements found in that package's markup.bcf.");
    return topics;
  }
  const topics = parseBcfMarkup(await file.text());
  if (!topics.length) throw new Error("No Topic elements found in that file — BCF-style XML with Topic entries is what imports here.");
  return topics;
}
