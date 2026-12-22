/**
 * A small, dependency-free vector PDF writer for invoices, receipts and
 * drawing packs. Text uses Helvetica (built into every PDF reader);
 * ₦ is rendered as "NGN" because the standard PDF fonts have no naira
 * glyph. Coordinates are PDF points with the origin at top-left of an
 * A4 landscape/portrait page, converted internally.
 */

export type PdfPage = {
  width: number;
  height: number;
  ops: string[];
};

const esc = (t: string) =>
  t.replace(/₦/g, "NGN ").replace(/[^\x20-\x7E]/g, "-")
    .replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

export class PdfBuilder {
  pages: PdfPage[] = [];
  private page: PdfPage;

  constructor(landscape = true) {
    this.page = { width: landscape ? 842 : 595, height: landscape ? 595 : 842, ops: [] };
    this.pages.push(this.page);
  }

  newPage(landscape = true) {
    this.page = { width: landscape ? 842 : 595, height: landscape ? 595 : 842, ops: [] };
    this.pages.push(this.page);
    return this;
  }

  get w() { return this.page.width; }
  get h() { return this.page.height; }

  text(x: number, y: number, value: string, size = 11, bold = false, gray = 0.12) {
    this.page.ops.push(
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${gray} g 1 0 0 1 ${x} ${this.h - y} Tm (${esc(value)}) Tj ET`,
    );
    return this;
  }

  /** Wrapped paragraph; returns the y after the last line. */
  paragraph(x: number, y: number, value: string, widthChars: number, size = 10, leading = 14, gray = 0.25) {
    const words = value.split(/\s+/);
    let line = "";
    let cy = y;
    for (const word of words) {
      if ((line + " " + word).trim().length > widthChars && line) {
        this.text(x, cy, line, size, false, gray);
        cy += leading;
        line = word;
      } else line = (line + " " + word).trim();
    }
    if (line) { this.text(x, cy, line, size, false, gray); cy += leading; }
    return cy;
  }

  line(x1: number, y1: number, x2: number, y2: number, width = 0.7, gray = 0.35) {
    this.page.ops.push(`${gray} G ${width} w ${x1} ${this.h - y1} m ${x2} ${this.h - y2} l S`);
    return this;
  }

  rect(x: number, y: number, w: number, h: number, width = 0.9, gray = 0.2, fillGray?: number) {
    const ry = this.h - y - h;
    if (fillGray != null)
      this.page.ops.push(`${fillGray} g ${x} ${ry} ${w} ${h} re f`);
    this.page.ops.push(`${gray} G ${width} w ${x} ${ry} ${w} ${h} re S`);
    return this;
  }

  /** Professional title block, bottom-right, on the current page. */
  titleBlock(fields: [string, string][], status: string) {
    const bw = 300;
    const bh = 26 + fields.length * 15;
    const x = this.w - bw - 28;
    const y = this.h - bh - 28;
    this.rect(x, y, bw, bh, 1.1, 0.15, 0.97);
    this.text(x + 10, y + 17, "ARCHSPHERE", 11, true, 0.1);
    this.text(x + 110, y + 17, status.toUpperCase(), 9, true, 0.45);
    this.line(x, y + 24, x + bw, y + 24, 0.7, 0.4);
    fields.forEach(([k, v], i) => {
      this.text(x + 10, y + 40 + i * 15, k, 8, false, 0.45);
      this.text(x + 105, y + 40 + i * 15, v.slice(0, 42), 9, true, 0.12);
    });
    return this;
  }

  frame() {
    this.rect(20, 20, this.w - 40, this.h - 40, 1.2, 0.25);
    this.rect(26, 26, this.w - 52, this.h - 52, 0.5, 0.55);
    return this;
  }

  build(): Blob {
    const objects: string[] = [];
    const add = (body: string) => { objects.push(body); return objects.length; };
    const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    const fontBoldId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
    const pageIds: number[] = [];
    for (const page of this.pages) {
      const stream = page.ops.join("\n");
      const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      pageIds.push(add(
        `<< /Type /Page /Parent PAGES_ID 0 R /MediaBox [0 0 ${page.width} ${page.height}] ` +
        `/Resources << /Font << /F1 ${fontId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      ));
    }
    const pagesId = add(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
    const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
    let out = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body.replace(/PAGES_ID/g, String(pagesId))}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([out], { type: "application/pdf" });
  }

  download(filename: string) {
    const url = URL.createObjectURL(this.build());
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}
