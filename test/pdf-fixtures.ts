/**
 * Made-up PDFs for the tests of the import of PDF, written from numbers alone: each page
 * its size in mm and its content in the operators of PDF, the fonts made with
 * opentype.js. No PDF of a user or from the web goes into the tests.
 */
import opentypeJs from "opentype.js";

/** The part of opentype.js that writes a font, which src/shared/opentype.d.ts leaves out. */
interface PathMaker {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  close(): void;
}
const opentype = opentypeJs as unknown as {
  Path: new () => PathMaker;
  Glyph: new (options: {
    name: string;
    unicode: number;
    advanceWidth: number;
    path: PathMaker;
  }) => object;
  Font: new (options: {
    familyName: string;
    styleName: string;
    unitsPerEm: number;
    ascender: number;
    descender: number;
    glyphs: object[];
  }) => { toArrayBuffer(): ArrayBuffer };
};

/** An object of a PDF: a dictionary or another value as text, or a stream with its dictionary. */
export type PdfObject =
  string | { readonly dict: string; readonly stream: string | Uint8Array };

/** pt from mm: a PDF measures in 1/72 inch. */
export const pt = (mm: number): number => (mm * 72) / 25.4;

/** A number of pt, short, as a PDF writes it. */
export const n = (mm: number): string => String(Math.round(pt(mm) * 1e4) / 1e4);

const latin1 = (text: string) =>
  Uint8Array.from(text, (character) => character.charCodeAt(0) & 0xff);

/**
 * A PDF of its objects, the first of which is its catalogue, numbered from 1, with the
 * table that finds them and what its trailer adds, such as /Encrypt.
 */
export function pdfFile(
  objects: readonly PdfObject[],
  trailer = "",
  header = "%PDF-1.7",
): Uint8Array {
  const parts: Uint8Array[] = [];
  let length = 0;
  const push = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === "string" ? latin1(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  push(`${header}\n%\xE2\xE3\xCF\xD3\n`);
  const offsets: number[] = [];
  objects.forEach((object, at) => {
    offsets.push(length);
    push(`${at + 1} 0 obj\n`);
    if (typeof object === "string") {
      push(object);
    } else {
      const data =
        typeof object.stream === "string"
          ? latin1(object.stream)
          : object.stream;
      push(`<< ${object.dict} /Length ${data.length} >>\nstream\n`);
      push(data);
      push("\nendstream");
    }
    push("\nendobj\n");
  });
  const table = length;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) {
    push(`${String(offset).padStart(10, "0")} 00000 n \n`);
  }
  push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${trailer} >>\nstartxref\n${table}\n%%EOF\n`,
  );
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** A page of a made-up PDF: its size in mm, its content, and the resources it names. */
export interface FixturePage {
  readonly width: number;
  readonly height: number;
  readonly content: string;
  readonly resources?: string;
}

/**
 * A PDF of pages, with further objects that its pages name: the first of `shared` is
 * object 3, as `ref(0)` writes it, then the pages follow. `catalog` adds to the
 * catalogue, such as the optional content of layers.
 */
export function pagesPdf(
  pages: readonly FixturePage[],
  shared: readonly PdfObject[] = [],
  catalog = "",
): Uint8Array {
  const first = 3 + shared.length;
  const kids = pages.map((_, at) => `${first + at * 2} 0 R`).join(" ");
  return pdfFile([
    `<< /Type /Catalog /Pages 2 0 R ${catalog} >>`,
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    ...shared,
    ...pages.flatMap((page, at): PdfObject[] => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(page.width)} ${n(page.height)}] /Contents ${first + at * 2 + 1} 0 R /Resources << ${page.resources ?? ""} >> >>`,
      { dict: "", stream: page.content },
    ]),
  ]);
}

/** The reference to the shared object at `index`, as a page names it. */
export const ref = (index: number): string => `${3 + index} 0 R`;

/** A rectangle from its top left corner in mm on a page `height` mm high, as the operator re takes it. */
export const re = (
  height: number,
  x: number,
  y: number,
  width: number,
  tall: number,
): string => `${n(x)} ${n(height - y - tall)} ${n(width)} ${n(tall)} re`;

/**
 * A page 100 × 80 mm with paths of four colours: a red outline of a rectangle, a blue
 * triangle, a black filled star with a stroke of 0.5 pt, and a green square in CMYK.
 */
export function colouredPdf(): Uint8Array {
  return pagesPdf([
    {
      width: 100,
      height: 80,
      content: [
        `1 0 0 RG 1 w ${re(80, 10, 10, 30, 20)} S`,
        `0 0 1 RG ${n(60)} ${n(70)} m ${n(90)} ${n(70)} l ${n(75)} ${n(45)} l h S`,
        `0 g 0 G 0.5 w ${n(20)} ${n(20)} m ${n(30)} ${n(40)} l ${n(40)} ${n(20)} l ${n(15)} ${n(32)} l ${n(45)} ${n(32)} l h f`,
        `1 0 1 0 k ${re(80, 60, 50, 20, 20)} f`,
      ].join("\n"),
    },
  ]);
}

/** A page 60 × 60 mm with a circle of 40 mm of four curves around its middle, and a curve of v and y. */
export function curvePdf(): Uint8Array {
  const k = 0.5522847498 * 20;
  const [cx, cy] = [30, 30];
  return pagesPdf([
    {
      width: 60,
      height: 60,
      content: [
        `0 0 0 RG ${n(cx + 20)} ${n(cy)} m`,
        `${n(cx + 20)} ${n(cy + k)} ${n(cx + k)} ${n(cy + 20)} ${n(cx)} ${n(cy + 20)} c`,
        `${n(cx - k)} ${n(cy + 20)} ${n(cx - 20)} ${n(cy + k)} ${n(cx - 20)} ${n(cy)} c`,
        `${n(cx - 20)} ${n(cy - k)} ${n(cx - k)} ${n(cy - 20)} ${n(cx)} ${n(cy - 20)} c`,
        `${n(cx + k)} ${n(cy - 20)} ${n(cx + 20)} ${n(cy - k)} ${n(cx + 20)} ${n(cy)} c h S`,
        `${n(5)} ${n(5)} m ${n(10)} ${n(15)} ${n(15)} ${n(5)} v ${n(20)} ${n(15)} ${n(25)} ${n(5)} y S`,
      ].join("\n"),
    },
  ]);
}

/** A page 120 × 80 mm with a rectangle of exactly 100 × 50 mm, 10 mm from its top left corner. */
export function sizedPdf(): Uint8Array {
  return pagesPdf([
    {
      width: 120,
      height: 80,
      content: `1 0 0 RG ${re(80, 10, 10, 100, 50)} S`,
    },
  ]);
}

/** Two pages: one 100 × 50 mm with a red rectangle of 80 × 30 mm, one 50 × 50 mm with a blue one of 20 × 20 mm. */
export function twoPagesPdf(): Uint8Array {
  return pagesPdf([
    {
      width: 100,
      height: 50,
      content: `1 0 0 RG ${re(50, 10, 10, 80, 30)} S`,
    },
    {
      width: 50,
      height: 50,
      content: `0 0 1 RG ${re(50, 15, 15, 20, 20)} S`,
    },
  ]);
}

/** A font of OpenType with the glyphs A, a box 400 × 700 units wide in an em of 1000, and the space. */
export function boxFont(): Uint8Array {
  const box = new opentype.Path();
  box.moveTo(100, 0);
  box.lineTo(500, 0);
  box.lineTo(500, 700);
  box.lineTo(100, 700);
  box.close();
  const font = new opentype.Font({
    familyName: "Box",
    styleName: "Regular",
    unitsPerEm: 1000,
    ascender: 800,
    descender: -200,
    glyphs: [
      new opentype.Glyph({
        name: ".notdef",
        unicode: 0,
        advanceWidth: 600,
        path: new opentype.Path(),
      }),
      new opentype.Glyph({
        name: "A",
        unicode: 65,
        advanceWidth: 600,
        path: box,
      }),
      new opentype.Glyph({
        name: "space",
        unicode: 32,
        advanceWidth: 300,
        path: new opentype.Path(),
      }),
    ],
  });
  return new Uint8Array(font.toArrayBuffer());
}

/**
 * A page 100 × 60 mm with text: "AA A" in a font that the PDF holds, 10 pt at 10 mm
 * from the left on a line 20 mm from the top, whose glyphs have outlines; and "Hello"
 * in Helvetica, which the PDF only names, 12 pt on a line 40 mm from the top.
 */
export function textPdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 100,
        height: 60,
        content: [
          `BT /F1 10 Tf 1 0 0 1 ${n(10)} ${n(40)} Tm [(AA) -200 ( A)] TJ ET`,
          `BT /F2 12 Tf 1 0 0 1 ${n(10)} ${n(20)} Tm (Hello) Tj ET`,
        ].join("\n"),
        resources: `/Font << /F1 ${ref(0)} /F2 ${ref(3)} >>`,
      },
    ],
    [
      `<< /Type /Font /Subtype /Type1 /BaseFont /Box /FirstChar 32 /LastChar 65 /Widths [300 ${Array(32).fill(0).join(" ")} 600] /FontDescriptor ${ref(1)} >>`,
      `<< /Type /FontDescriptor /FontName /Box /Flags 32 /FontBBox [0 -200 600 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 /FontFile3 ${ref(2)} >>`,
      { dict: "/Subtype /OpenType", stream: boxFont() },
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ],
  );
}

/** The pixels of a picture 2 × 2: red, green, blue and white, as RGB. */
const FOUR = Uint8Array.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]);

/**
 * A page 100 × 100 mm with pictures: one of 2 × 2 pixels drawn 40 × 20 mm at 10 mm
 * from the top left corner; an inline one of 2 × 1 pixels, 10 × 10 mm at (60, 10); a
 * mask of 8 × 1 pixels in red, 40 × 5 mm at (10, 60); and the first picture again,
 * clipped by a triangle at (60, 60).
 */
export function picturePdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 100,
        height: 100,
        content: [
          `q ${n(40)} 0 0 ${n(20)} ${n(10)} ${n(70)} cm /Im1 Do Q`,
          `q ${n(10)} 0 0 ${n(10)} ${n(60)} ${n(80)} cm BI /W 2 /H 1 /CS /RGB /BPC 8 ID \xff\x00\x00\x00\x00\xff\nEI Q`,
          `q 1 0 0 rg ${n(40)} 0 0 ${n(5)} ${n(10)} ${n(35)} cm /Mk Do Q`,
          `q ${n(60)} ${n(40)} m ${n(90)} ${n(40)} l ${n(60)} ${n(10)} l h W n ${n(30)} 0 0 ${n(30)} ${n(60)} ${n(10)} cm /Im1 Do Q`,
        ].join("\n"),
        resources: `/XObject << /Im1 ${ref(0)} /Mk ${ref(1)} >>`,
      },
    ],
    [
      {
        dict: "/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8",
        stream: FOUR,
      },
      {
        dict: "/Type /XObject /Subtype /Image /Width 8 /Height 1 /ImageMask true /BitsPerComponent 1",
        stream: Uint8Array.from([0b00001111]),
      },
    ],
  );
}

/**
 * A page 100 × 100 mm with clips: a line across a square clip of 20 mm, cut at its
 * edges; a path wholly outside a clip, hidden; a path across a clip of an L, which
 * isn't convex, that comes in whole; and a form that moves its own blue path by 50 mm.
 */
export function clippedPdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 100,
        height: 100,
        content: [
          `q ${re(100, 10, 10, 20, 20)} W n 1 0 0 RG ${n(0)} ${n(80)} m ${n(50)} ${n(80)} l S Q`,
          `q ${re(100, 10, 10, 20, 20)} W n 0 1 0 RG ${re(100, 60, 60, 10, 10)} S Q`,
          `q ${n(40)} ${n(40)} m ${n(60)} ${n(40)} l ${n(60)} ${n(45)} l ${n(45)} ${n(45)} l ${n(45)} ${n(60)} l ${n(40)} ${n(60)} l h W n 0 0 0 RG ${n(35)} ${n(42)} m ${n(70)} ${n(42)} l S Q`,
          "/Fm1 Do",
        ].join("\n"),
        resources: `/XObject << /Fm1 ${ref(0)} >>`,
      },
    ],
    [
      {
        dict: `/Type /XObject /Subtype /Form /BBox [0 0 ${n(20)} ${n(20)}] /Matrix [1 0 0 1 ${n(50)} ${n(10)}]`,
        stream: `0 0 1 RG 0 0 ${n(10)} ${n(10)} re S`,
      },
    ],
  );
}

/**
 * A page 100 × 100 mm whose form is a transparency group, as Illustrator, Affinity and
 * Canva write one for each object with an effect: it moves its own blue path by 50 mm
 * and clips it to 20 mm, and a line that reaches out of that box with it.
 */
export function groupPdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 100,
        height: 100,
        content: "/Fm1 Do",
        resources: `/XObject << /Fm1 ${ref(0)} >>`,
      },
    ],
    [
      {
        dict: `/Type /XObject /Subtype /Form /Group << /S /Transparency /I true >> /BBox [0 0 ${n(20)} ${n(20)}] /Matrix [1 0 0 1 ${n(50)} ${n(10)}]`,
        stream: `0 0 1 RG 0 0 ${n(10)} ${n(10)} re S 1 0 0 RG ${n(-10)} ${n(15)} m ${n(30)} ${n(15)} l S`,
      },
    ],
  );
}

/**
 * A page 100 × 100 mm with a soft mask, as a drop shadow or a fading picture has: a black
 * square of 40 mm painted through a mask of a white square and a grey one, then a red
 * outline of 10 mm without it.
 */
export function maskPdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 100,
        height: 100,
        content: [
          `q /Soft gs 0 g ${re(100, 10, 10, 40, 40)} f Q`,
          `q /Soft gs /None gs 1 0 0 RG ${re(100, 70, 70, 10, 10)} S Q`,
        ].join("\n"),
        resources: `/ExtGState << /Soft ${ref(0)} /None << /SMask /None >> >>`,
      },
    ],
    [
      `<< /Type /ExtGState /SMask << /Type /Mask /S /Luminosity /G ${ref(1)} >> >>`,
      {
        dict: `/Type /XObject /Subtype /Form /Group << /S /Transparency /CS /DeviceGray >> /BBox [0 0 ${n(100)} ${n(100)}]`,
        stream: `1 g ${re(100, 10, 10, 20, 40)} f 0.5 g ${re(100, 30, 10, 20, 40)} f`,
      },
    ],
  );
}

/**
 * A page of a plan as a drawing programme writes one: turned a quarter by /Rotate, its
 * units of 2 pt by /UserUnit, and cropped 10 mm in from its left and its bottom edge,
 * 80 × 40 mm as it lies in the file. A solid outline of 20 × 10 mm lies in its corner,
 * and a dashed line of the same black crosses it, to fold along.
 */
export function planPdf(): Uint8Array {
  const u = (mm: number) => String(Math.round(pt(mm) * 5e3) / 1e4);
  return pdfFile([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /Rotate 90 /UserUnit 2 /MediaBox [0 0 ${u(100)} ${u(60)}] /CropBox [${u(10)} ${u(10)} ${u(90)} ${u(50)}] /Contents 4 0 R /Resources << >> >>`,
    {
      dict: "",
      stream: `0 G ${u(10)} ${u(10)} ${u(20)} ${u(10)} re S [${u(2)} ${u(1)}] 0 d ${u(20)} ${u(10)} m ${u(20)} ${u(20)} l S`,
    },
  ]);
}

/**
 * A page 100 × 100 mm with two layers of the PDF: "Cut", which shows, with a red
 * rectangle, and "Notes", hidden, with a blue one.
 */
export function layersPdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 100,
        height: 100,
        content: [
          `/OC /L1 BDC 1 0 0 RG ${re(100, 10, 10, 30, 30)} S EMC`,
          `/OC /L2 BDC 0 0 1 RG ${re(100, 50, 50, 30, 30)} S EMC`,
        ].join("\n"),
        resources: `/Properties << /L1 ${ref(0)} /L2 ${ref(1)} >>`,
      },
    ],
    ["<< /Type /OCG /Name (Cut) >>", "<< /Type /OCG /Name (Notes) >>"],
    `/OCProperties << /OCGs [${ref(0)} ${ref(1)}] /D << /Order [${ref(0)} ${ref(1)}] /OFF [${ref(1)}] >> >>`,
  );
}

/** A page 50 × 50 mm with text in a font of Type 3, whose glyph a is a square of 10 pt filled in green. */
export function type3Pdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 50,
        height: 50,
        content: `0 1 0 rg BT /T3 1 Tf 1 0 0 1 ${n(10)} ${n(10)} Tm (aa) Tj ET`,
        resources: `/Font << /T3 ${ref(0)} >>`,
      },
    ],
    [
      `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 10 10] /FontMatrix [1 0 0 1 0 0] /CharProcs << /a ${ref(1)} >> /Encoding << /Type /Encoding /Differences [97 /a] >> /FirstChar 97 /LastChar 97 /Widths [12] >>`,
      { dict: "", stream: "12 0 0 0 10 10 d1 0 0 10 10 re f" },
    ],
  );
}

/**
 * A text in a font of Type 3 whose glyph is a bitmap of 2 × 2 pixels, as old TeX
 * fonts draw theirs: the top left and the bottom right pixel inked, 10 pt each.
 */
export function bitmapGlyphPdf(): Uint8Array {
  return pagesPdf(
    [
      {
        width: 50,
        height: 50,
        content: `BT /T3 1 Tf 1 0 0 1 ${n(10)} ${n(10)} Tm (a) Tj ET`,
        resources: `/Font << /T3 ${ref(0)} >>`,
      },
    ],
    [
      `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 10 10] /FontMatrix [1 0 0 1 0 0] /CharProcs << /a ${ref(1)} >> /Encoding << /Type /Encoding /Differences [97 /a] >> /FirstChar 97 /LastChar 97 /Widths [12] >>`,
      {
        dict: "",
        stream:
          "12 0 0 0 10 10 d1 q 10 0 0 10 0 0 cm BI /W 2 /H 2 /IM true /BPC 1 /F /AHx ID 7FBF> EI Q",
      },
    ],
  );
}

/** A PDF locked by a password, of the standard security of 40 bits, which the empty password doesn't open. */
export function lockedPdf(): Uint8Array {
  const hex = (byte: number) => byte.toString(16).padStart(2, "0").repeat(32);
  return pdfFile(
    [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [] /Count 0 >>",
      `<< /Filter /Standard /V 1 /R 2 /O <${hex(0x11)}> /U <${hex(0x22)}> /P -44 >>`,
    ],
    `/Encrypt 3 0 R /ID [<${"ab".repeat(16)}> <${"ab".repeat(16)}>]`,
  );
}
