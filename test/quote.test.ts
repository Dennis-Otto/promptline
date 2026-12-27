import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assemblyPlaceholder,
  quoteFieldsAsk,
  quoteSheetHtml,
} from "../src/renderer/quote-sheet.ts";
import { scanUnderBoardPlate } from "../src/shared/document/board-plate.ts";
import { DEFAULT_INK_PRICES } from "../src/shared/document/device-cost.ts";
import { jobTime } from "../src/shared/document/job.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { plateDocument } from "../src/shared/document/plates.ts";
import { MAX_QUANTITY } from "../src/shared/document/price.ts";
import {
  guideMinutes,
  MAX_ASSEMBLY_MINUTES,
  money,
  newestGuideTime,
  plateUse,
  type QuoteJob,
  type QuotePlate,
  type QuoteRates,
  quoteCount,
  quoteJob,
  quoteOf,
  quoteTotals,
  roundCents,
  toCents,
  WASTE_MARGIN,
} from "../src/shared/document/quote.ts";
import { paperDate } from "../src/shared/paper.ts";
import {
  needText,
  quoteFileName,
  quotePage,
  quoteTables,
} from "../src/shared/quote-page.ts";
import { rectangle, rectOf, scanOf } from "./o1-series-fixtures.ts";

const part = (id: string, x: number, more: Partial<DrawObject> = {}) =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 0],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: 100,
    height: 50,
    cornerRadius: 0,
    ...more,
  }) as DrawObject;

/** Two parts of 100 × 50 mm side by side on a layer that cuts, a helper beside them, of birch plywood. */
function sheet(): Document {
  const base = createDocument({ width: 400, height: 300, machine: "x1" });
  return applyAll(base, [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    { type: "add-object", layer: "layer-1", index: 0, object: part("a", 0) },
    { type: "add-object", layer: "layer-1", index: 1, object: part("b", 100) },
    {
      type: "add-object",
      layer: "layer-1",
      index: 2,
      object: part("help", 300, { helper: true }),
    },
    {
      type: "set-material",
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    },
  ]).document;
}

/** The library with a price for birch plywood. */
function priced(price: Material["price"]): Material[] {
  return MATERIALS.map((material) =>
    material.id === "plywood-3" && price ? { ...material, price } : material,
  );
}

const RATES: QuoteRates = {
  machineRate: 36,
  labourRate: 24,
  jobMinutes: 15,
  quoteMargin: 30,
  vatRate: 19,
  currency: "EUR",
};

const NONE: QuoteRates = {
  machineRate: null,
  labourRate: null,
  jobMinutes: null,
  quoteMargin: null,
  vatRate: null,
  currency: "EUR",
};

/** A plate of 200 × 50 mm of parts on the X1 for 750 s, as quoteJob gives it. */
const PLATE: QuotePlate = {
  plate: 0,
  name: "",
  machines: [{ device: "x1", seconds: 750, ink: 0 }],
  width: 210,
  height: 60,
  parts: { width: 200, height: 50 },
  blanks: 1,
};

/** A job of that plate, of birch plywood at 6 € a sheet of 300 × 300 mm. */
const JOB: QuoteJob = {
  material: {
    id: "plywood-3",
    name: { en: "Birch plywood 3 mm", de: "Birkensperrholz 3 mm" },
    price: { per: "sheet", amount: 6, width: 300, height: 300 },
  },
  plates: [PLATE],
};

describe("what a design takes for a quote", () => {
  it("takes each plate's machines, the rectangle of its parts with the waste, and the library's price", () => {
    const document = sheet();
    const price = { per: "sheet", amount: 6, width: 300, height: 300 } as const;
    const job = quoteJob(document, priced(price), DEFAULT_INK_PRICES);
    assert.deepEqual(job.material, {
      id: "plywood-3",
      name: { en: "Birch plywood 3 mm", de: "Birkensperrholz 3 mm" },
      price,
    });
    assert.equal(job.plates.length, 1);
    const [plate] = job.plates as [QuotePlate];
    // 200 × 50 mm of parts, not the helper, with 5 mm all round.
    assert.equal(WASTE_MARGIN, 5);
    assert.deepEqual(
      [plate.width, plate.height, plate.parts, plate.blanks],
      [210, 60, { width: 200, height: 50 }, 1],
    );
    assert.equal(plate.machines.length, 1);
    assert.equal(plate.machines[0]?.device, "x1");
    assert.ok((plate.machines[0]?.seconds ?? 0) > 0);
    assert.equal(plate.machines[0]?.ink, 0);
    // A material that the library lacks keeps the name that the drawing kept, without a price.
    const gone = quoteJob(document, [], DEFAULT_INK_PRICES);
    assert.deepEqual(gone.material, {
      id: "plywood-3",
      name: { en: "Birch plywood 3 mm", de: "Birch plywood 3 mm" },
      price: null,
    });
  });

  it("takes the material of a plate of two sides once, with the time of both", () => {
    const front = applyAll(sheet(), [
      {
        type: "set-plates",
        plates: 2,
        names: ["Coaster"],
        backs: [{ plate: 1, flip: "sideways", align: "jig" }],
      },
    ]).document;
    const engraving = {
      ...part("face", plateLeft(front, 1) + 250),
      process: "engrave-vector",
    } as DrawObject;
    const both = applyAll(front, [
      { type: "add-object", layer: "layer-1", index: 0, object: engraving },
    ]).document;
    const price = { per: "piece", amount: 4 } as const;
    const quote = (document: Document) =>
      quoteOf(quoteJob(document, priced(price), DEFAULT_INK_PRICES), RATES, {
        count: 1,
        assemblyMinutes: 0,
      });
    // One blank of 4 €, which was charged twice.
    assert.equal(quote(front).piece.material, 400);
    assert.equal(quote(both).piece.material, 400);
    const { plates } = quoteJob(both, priced(price), DEFAULT_INK_PRICES);
    assert.deepEqual(
      plates.map(({ plate, name, parts }) => [plate, name, parts]),
      [[0, "Coaster", { width: 200, height: 50 }]],
    );
    // The laser runs both jobs.
    const times = [0, 1].map(
      (at) => jobTime(plateDocument(both, at)).seconds,
    ) as [number, number];
    assert.ok(times[1] > 0);
    assert.ok(
      Math.abs((plates[0]?.machines[0]?.seconds ?? 0) - times[0] - times[1]) <
        1e-9,
    );
    // A back whose front makes nothing takes a blank all the same.
    const alone = applyAll(both, [
      { type: "remove-object", id: "a" },
      { type: "remove-object", id: "b" },
    ]).document;
    assert.deepEqual(
      quoteJob(alone, priced(price), DEFAULT_INK_PRICES).plates.map(
        (each) => each.plate,
      ),
      [1],
    );
  });

  it("knows no material where the drawing names none, and leaves out a plate that makes nothing", () => {
    const bare = applyAll(createDocument({ width: 400, height: 300 }), [
      {
        type: "update-layer",
        id: "layer-1",
        patch: {
          process: "cut",
          laser: { power: 33, speed: 77, passes: 1 },
        },
      },
      { type: "add-object", layer: "layer-1", index: 0, object: part("a", 0) },
      { type: "set-plates", plates: 2, names: ["", "Spare"] },
    ]).document;
    const job = quoteJob(bare, MATERIALS, DEFAULT_INK_PRICES);
    assert.equal(job.material, null);
    assert.deepEqual(
      job.plates.map((plate) => plate.plate),
      [0],
    );
    // A plate whose only part draws nothing, a path of a move alone, has no material.
    const point = applyAll(createDocument({ width: 400, height: 300 }), [
      { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          ...part("p", 0),
          kind: "path",
          d: "M 5 5",
        } as unknown as DrawObject,
      },
    ]).document;
    assert.deepEqual(quoteJob(point, MATERIALS, DEFAULT_INK_PRICES).plates, []);
    // A material that the layers' values tell, which the library lacks, by its id.
    const told = applyAll(bare, [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { laser: { power: 60, speed: 12, passes: 1 } },
      },
    ]).document;
    assert.deepEqual(quoteJob(told, [], DEFAULT_INK_PRICES).material, {
      id: "plywood-3",
      name: { en: "plywood-3", de: "plywood-3" },
      price: null,
    });
    // A hidden layer makes nothing, so no plate is quoted.
    const hidden = applyAll(bare, [
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    assert.deepEqual(
      quoteJob(hidden, MATERIALS, DEFAULT_INK_PRICES).plates,
      [],
    );
  });

  it("names each plate, and counts the outlines traced from blanks on one", () => {
    const two = applyAll(sheet(), [
      { type: "set-plates", plates: 2, names: ["", "Oak"] },
    ]).document;
    const left = plateLeft(two, 1);
    const traced = applyAll(two, [
      ...[0, 1, 2].map((at) => ({
        type: "add-object" as const,
        layer: "layer-1",
        index: 3 + at,
        object: part(`blank-${at}`, left + at * 110, { traced: true }),
      })),
    ]).document;
    const job = quoteJob(traced, MATERIALS, DEFAULT_INK_PRICES);
    assert.deepEqual(
      job.plates.map((plate) => [plate.plate, plate.name, plate.blanks]),
      [
        [0, "", 1],
        [1, "Oak", 3],
      ],
    );
  });

  it("counts the blanks that the scan of the O1's board under a plate found, not the specks", () => {
    const empty = createDocument({ width: 330, height: 420, machine: "o1" });
    const scan = scanOf([
      [rectangle(20, 20, 60, 60)],
      [rectangle(120, 20, 60, 60)],
      [rectangle(250, 300, 5, 5)],
    ]);
    const made = scanUnderBoardPlate(empty, scan, 0);
    const at = made.plate;
    const document = applyAll(made.document, [
      { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: rectOf("tag", plateLeft(made.document, at) + 30, 30, 40, 40),
      },
    ]).document;
    const job = quoteJob(document, MATERIALS, DEFAULT_INK_PRICES);
    assert.equal(job.plates.find((plate) => plate.plate === at)?.blanks, 2);
    // Its plate is the plate of the board alone.
    assert.ok(plateDocument(document, at));
  });

  it("takes the ink of the O1 on a print", () => {
    const empty = createDocument({ width: 330, height: 420, machine: "o1" });
    const printed = applyAll(empty, [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { process: "print-and-cut" },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: rectOf("art", 20, 20, 100, 80),
      },
    ]).document;
    const job = quoteJob(printed, MATERIALS, DEFAULT_INK_PRICES);
    const inks = job.plates.flatMap((plate) => plate.machines);
    assert.ok(inks.some((machine) => machine.ink > 0));
    const quote = quoteOf(job, RATES, { count: 1, assemblyMinutes: 0 });
    assert.ok(quote.piece.ink > 0);
  });
});

describe("the material that a plate takes", () => {
  const plate = (
    width: number,
    height: number,
    parts = { width: width - 10, height: height - 10 },
  ): QuotePlate => ({ ...PLATE, width, height, parts });

  it("is a share of a sheet, never more than one where the parts fit on one, either way round", () => {
    const sheet = { per: "sheet", amount: 6, width: 300, height: 300 } as const;
    // 210 × 60 of 300 × 300 mm: 0.14 of a sheet, 0.84 €.
    assert.deepEqual(plateUse(PLATE, sheet), {
      per: "sheet",
      amount: 0.14,
      cost: 84,
    });
    assert.deepEqual(plateUse(plate(310, 310), sheet), {
      per: "sheet",
      amount: 1,
      cost: 600,
    });
    // Parts that fit only turned still take one sheet at most.
    const long = { per: "sheet", amount: 6, width: 300, height: 120 } as const;
    assert.equal(
      plateUse(plate(128, 308, { width: 118, height: 298 }), long).amount,
      1,
    );
    // Parts larger than a sheet take more than one.
    const large = plateUse(plate(330, 110, { width: 320, height: 100 }), sheet);
    assert.ok(Math.abs(large.amount - (330 * 110) / 90_000) < 1e-12);
    assert.equal(large.cost, 242);
  });

  it("is the area by the m², the blanks by the piece, and the area at no cost without a price", () => {
    assert.deepEqual(plateUse(PLATE, { per: "m2", amount: 50 }), {
      per: "m2",
      amount: 0.0126,
      cost: 63,
    });
    assert.deepEqual(
      plateUse({ ...PLATE, blanks: 4 }, { per: "piece", amount: 2.5 }),
      { per: "piece", amount: 4, cost: 1000 },
    );
    assert.deepEqual(plateUse(PLATE, null), {
      per: "m2",
      amount: 0.0126,
      cost: null,
    });
  });
});

describe("the quote of a job", () => {
  it("rounds to a cent, half up, as a price is", () => {
    assert.equal(toCents(0.125), 13);
    assert.equal(toCents(1.005), 101);
    assert.equal(toCents(2.675), 268);
    assert.equal(toCents(0.1 + 0.2), 30);
    assert.equal(roundCents(12.5), 13);
    assert.equal(roundCents(12.4999), 12);
  });

  it("reckons each line in cents, and the totals of one piece and of the order with the setup once", () => {
    const quote = quoteOf(JOB, RATES, { count: 10, assemblyMinutes: 10 });
    assert.deepEqual(quote.needs, []);
    assert.equal(quote.count, 10);
    assert.equal(quote.currency, "EUR");
    assert.equal(quote.seconds, 750);
    assert.deepEqual(quote.plates[0]?.use, {
      per: "sheet",
      amount: 0.14,
      cost: 84,
    });
    // 750 s at 36 €/h: 7.50 €.
    assert.deepEqual(quote.plates[0]?.machines, [
      { device: "x1", seconds: 750, cost: 750, ink: 0 },
    ]);
    // 10 min at 24 €/h: 4 €; the 15 min of the order: 6 €.
    assert.deepEqual(quote.piece, {
      material: 84,
      machines: 750,
      ink: 0,
      assemblyMinutes: 10,
      assembly: 400,
      total: 1234,
    });
    assert.deepEqual(quote.setup, { minutes: 15, cost: 600 });
    // 6 € + 12.34 €, 30 % on it, 19 % on that.
    assert.deepEqual(quote.one, {
      count: 1,
      costs: 1834,
      margin: 550,
      net: 2384,
      vat: 453,
      gross: 2837,
      each: 2837,
    });
    // The setup once for all ten.
    assert.deepEqual(quote.all, {
      count: 10,
      costs: 12_940,
      margin: 3882,
      net: 16_822,
      vat: 3196,
      gross: 20_018,
      each: 2002,
    });
    assert.deepEqual(quoteTotals(3, 100, 0, 0, 0), {
      count: 3,
      costs: 300,
      margin: 0,
      net: 300,
      vat: 0,
      gross: 300,
      each: 100,
    });
  });

  it("charges no VAT for a small business, and no margin where it is 0", () => {
    const small = quoteOf(
      JOB,
      { ...RATES, vatRate: 0, quoteMargin: 0 },
      { count: 1, assemblyMinutes: null },
    );
    assert.equal(small.one?.vat, 0);
    assert.equal(small.one?.margin, 0);
    assert.equal(small.one?.gross, small.one?.net);
    // No minutes of assembly: none counted.
    assert.equal(small.piece.assemblyMinutes, 0);
    assert.equal(small.piece.assembly, 0);
    assert.equal(small.one?.costs, 600 + 84 + 750);
  });

  it("takes a count from 1 to the most, and minutes of assembly up to a week", () => {
    assert.equal(quoteCount(0), 1);
    assert.equal(quoteCount(2.6), 3);
    assert.equal(quoteCount(1e9), MAX_QUANTITY);
    assert.equal(quoteCount(Number.NaN), 1);
    const long = quoteOf(JOB, RATES, { count: 1, assemblyMinutes: 1e9 });
    assert.equal(long.piece.assemblyMinutes, MAX_ASSEMBLY_MINUTES);
    const negative = quoteOf(JOB, RATES, { count: 1, assemblyMinutes: -5 });
    assert.equal(negative.piece.assemblyMinutes, 0);
  });

  it("says what it needs where a figure is missing, and makes none up", () => {
    const quote = quoteOf(JOB, NONE, { count: 5, assemblyMinutes: 10 });
    assert.deepEqual(quote.needs, [
      "machineRate",
      "labourRate",
      "jobMinutes",
      "quoteMargin",
      "vatRate",
    ]);
    assert.equal(quote.one, null);
    assert.equal(quote.all, null);
    assert.equal(quote.piece.machines, null);
    assert.equal(quote.piece.assembly, null);
    assert.equal(quote.piece.total, null);
    assert.deepEqual(quote.setup, { minutes: null, cost: null });
    // The material is known all the same.
    assert.equal(quote.piece.material, 84);
    // A material without a price, and a drawing without a material.
    const unpriced: QuoteJob = {
      ...JOB,
      material: {
        ...(JOB.material as NonNullable<QuoteJob["material"]>),
        price: null,
      },
    };
    const lacking = quoteOf(unpriced, RATES, { count: 1, assemblyMinutes: 0 });
    assert.deepEqual(lacking.needs, ["materialPrice"]);
    assert.equal(lacking.piece.material, null);
    assert.equal(lacking.one, null);
    const bare = quoteOf({ ...JOB, material: null }, RATES, {
      count: 1,
      assemblyMinutes: 0,
    });
    assert.deepEqual(bare.needs, ["material"]);
    assert.equal(bare.plates[0]?.use, null);
    // Nothing to make: that alone, as no material is needed then.
    const nothing = quoteOf({ material: null, plates: [] }, RATES, {
      count: 1,
      assemblyMinutes: 0,
    });
    assert.deepEqual(nothing.needs, ["parts"]);
    assert.equal(nothing.one, null);
  });

  it("needs the labour rate only for minutes of work, and the machine rate only for its time", () => {
    const still: QuoteJob = {
      ...JOB,
      plates: [{ ...PLATE, machines: [{ device: "x1", seconds: 0, ink: 0 }] }],
    };
    const quote = quoteOf(
      still,
      { ...RATES, machineRate: null, labourRate: null, jobMinutes: 0 },
      { count: 2, assemblyMinutes: 0 },
    );
    assert.deepEqual(quote.needs, []);
    assert.equal(quote.setup.cost, 0);
    assert.equal(quote.plates[0]?.machines[0]?.cost, null);
    // Assembly takes it again.
    const assembled = quoteOf(
      still,
      { ...RATES, machineRate: null, labourRate: null, jobMinutes: 0 },
      { count: 2, assemblyMinutes: 5 },
    );
    assert.deepEqual(assembled.needs, ["labourRate"]);
  });
});

describe("the time of an assembly guide", () => {
  it("reads minutes and hours in English and German, a range by its upper end", () => {
    const cases: [string | undefined, number | null][] = [
      ["45 min", 45],
      ["about 1 h 30 min", 90],
      ["1,5 Stunden", 90],
      ["1.5 hours", 90],
      ["30–45 min", 45],
      ["30 - 45 Minuten", 45],
      ["2 to 3 hrs", 180],
      ["2 bis 3 Std.", 180],
      ["eine Stunde", null],
      ["3 days", null],
      ["0 min", null],
      ["", null],
      [undefined, null],
      ["9999 hours", MAX_ASSEMBLY_MINUTES],
      // As a clock, with bare minutes after the hours, and with fractions.
      ["1:30 h", 90],
      ["0:45 Std.", 45],
      ["1:30–2 h", 120],
      ["1 h 30", 90],
      ["1h30", 90],
      ["1 h 30–45 min", 105],
      ["2 h 3 Personen", 120],
      ["½ h", 30],
      ["1½ Stunden", 90],
      ["1/2 h", 30],
      ["1 1/2 hours", 90],
      // Ranges whose ends have units of their own count their longer end.
      ["30 min bis 1 h", 60],
      ["1 h 30 min bis 2 h", 120],
      ["Sägen 20 min – Kleben 30 min", 50],
    ];
    for (const [time, minutes] of cases) {
      assert.equal(guideMinutes(time), minutes, String(time));
    }
  });

  it("takes the newest guide that names a time", () => {
    assert.deepEqual(
      newestGuideTime([
        { name: "Box.pdf", time: "20 min" },
        { name: "Clock.pdf", time: "1 h" },
        { name: "Sign.pdf" },
        { name: "Tag.pdf", time: "quick" },
      ]),
      { guide: "Clock.pdf", time: "1 h", minutes: 60 },
    );
    assert.equal(newestGuideTime([]), null);
  });
});

describe("a quote as the user reads it", () => {
  const whole = quoteOf(JOB, RATES, { count: 10, assemblyMinutes: 10 });

  it("writes money in the language and the currency", () => {
    assert.equal(money(123_456, "EUR", "de"), "1.234,56 €");
    assert.equal(money(123_456, "EUR", "en"), "€1,234.56");
    assert.equal(money(500, "CHF", "de"), "5,00 CHF");
    // Made once and kept.
    assert.equal(money(1, "EUR", "de"), "0,01 €");
  });

  it("shows each plate and machine, a piece, the setup and the totals of one and of all", () => {
    const html = quoteTables(whole, "de");
    assert.doesNotMatch(html, /quote-needs/);
    assert.match(html, /<th scope="rowgroup" colspan="3">Platte 1<\/th>/);
    assert.match(
      html,
      /<th scope="row">Material: Birkensperrholz 3 mm<\/th><td class="detail">0,14 einer Platte \(210 × 60 mm\)<\/td><td class="amount">0,84 €<\/td>/,
    );
    assert.match(
      html,
      /<th scope="row">X1<\/th><td class="detail">12 min 30 s<\/td><td class="amount">7,50 €<\/td>/,
    );
    assert.match(
      html,
      /Montage<\/th><td class="detail">10 Min\.<\/td><td class="amount">4,00 €/,
    );
    assert.match(
      html,
      /<tr class="sum"><th scope="row">Kosten je Stück<\/th><td class="detail"><\/td><td class="amount">12,34 €/,
    );
    assert.match(
      html,
      /Zusatzarbeit einmal je Auftrag<\/th><td class="detail">15 Min\./,
    );
    assert.match(
      html,
      /<th scope="col" class="amount">1 Stück<\/th><th scope="col" class="amount">10 Stück<\/th>/,
    );
    assert.match(html, /Aufschlag \(30 %\)/);
    assert.match(html, /USt\. \(19 %\)/);
    assert.match(
      html,
      /<tr class="grand"><th scope="row">Gesamt inkl\. USt\.<\/th><td class="amount">28,37 €<\/td><td class="amount">200,18 €<\/td><\/tr>/,
    );
    assert.match(
      html,
      /<tr class="each"><th scope="row">Je Stück<\/th><td class="amount">28,37 €<\/td><td class="amount">20,02 €<\/td>/,
    );
    assert.match(html, /5 mm rundum/);
    assert.doesNotMatch(html, /§ 19 UStG/);
  });

  it("shows one column for one piece, the small business's note, the ink, a laser and a plate's name", () => {
    const job: QuoteJob = {
      material: {
        id: "slate",
        name: { en: "Slate coaster", de: "Schieferuntersetzer" },
        price: { per: "piece", amount: 2.5 },
      },
      plates: [
        {
          ...PLATE,
          name: "Board",
          blanks: 4,
          machines: [
            { device: "o1", seconds: 90, ink: 0.42 },
            { device: "", seconds: 30, ink: 0 },
          ],
        },
      ],
    };
    const quote = quoteOf(
      job,
      { ...RATES, vatRate: 0 },
      {
        count: 1,
        assemblyMinutes: 0,
      },
    );
    const html = quoteTables(quote, "en");
    assert.match(html, /Plate 1 · Board|Plate 1: Board|Board/);
    assert.match(
      html,
      /<td class="detail">4 × blank<\/td><td class="amount">€10\.00<\/td>/,
    );
    assert.match(
      html,
      /<th scope="row">O1<\/th><td class="detail">1 min 30 s<\/td>/,
    );
    assert.match(
      html,
      /<th scope="row">Ink of the O1<\/th><td class="detail"><\/td><td class="amount">€0\.42<\/td>/,
    );
    assert.match(
      html,
      /<th scope="row">Laser<\/th><td class="detail">30 s<\/td>/,
    );
    assert.doesNotMatch(html, /scope="col" class="amount">1 pieces/);
    assert.equal(html.match(/<th scope="col"/g)?.length, 1);
    assert.match(html, /<tr class="grand"><th scope="row">Total<\/th>/);
    assert.doesNotMatch(html, /class="each"/);
    assert.match(html, /small business under § 19 UStG/);
    // The law is Germany's: a quote in another currency only says that there is no VAT.
    const swiss = quoteTables({ ...quote, currency: "CHF" }, "de");
    assert.match(swiss, /<li>Es wird keine Umsatzsteuer berechnet\.<\/li>/);
    assert.doesNotMatch(swiss, /UStG/);
  });

  it("says what it still needs, with dashes for the amounts it can't reckon", () => {
    const unpriced = quoteOf(
      {
        ...JOB,
        material: {
          ...(JOB.material as NonNullable<QuoteJob["material"]>),
          price: null,
        },
        plates: [{ ...PLATE, machines: [] }],
      },
      NONE,
      { count: 2, assemblyMinutes: 0 },
    );
    const html = quoteTables(unpriced, "en");
    assert.match(
      html,
      /<td class="amount">–<\/td><td class="amount">–<\/td><\/tr>/,
    );
    assert.match(
      html,
      /<div class="quote-needs" role="status"><p>The quote still needs:<\/p><ul>/,
    );
    assert.match(
      html,
      /<li>the price of Birch plywood 3 mm in the library of materials<\/li>/,
    );
    assert.match(
      html,
      /<li>the VAT in the settings, under Quote: 0 for a small business, else such as 19<\/li>/,
    );
    assert.match(
      html,
      /<td class="detail">0\.0126 m² \(210 × 60 mm\)<\/td><td class="amount">–<\/td>/,
    );
    assert.match(
      html,
      /Machine time<\/th><td class="detail"><\/td><td class="amount">€0\.00/,
    );
    assert.match(
      html,
      /Extra work once per order<\/th><td class="detail">–<\/td>/,
    );
    assert.match(html, /Markup \(– %\)/);
    assert.equal(
      needText("materialPrice", unpriced, "de"),
      "der Preis von Birkensperrholz 3 mm in der Materialbibliothek",
    );
    assert.equal(
      needText("jobMinutes", unpriced, "en"),
      "the extra minutes per order in the settings, under Quote (0 for none)",
    );
    // No material, and nothing to make.
    const bare = quoteTables(
      quoteOf({ ...JOB, material: null }, RATES, {
        count: 1,
        assemblyMinutes: 0,
      }),
      "en",
    );
    assert.match(
      bare,
      /<th scope="row">No material chosen<\/th><td class="detail">210 × 60 mm<\/td>/,
    );
    const nothing = quoteTables(
      quoteOf({ material: null, plates: [] }, RATES, {
        count: 1,
        assemblyMinutes: 0,
      }),
      "en",
    );
    assert.match(
      nothing,
      /<table class="quote-lines"><tbody><tr><th scope="row">a design with a part that a machine makes<\/th>/,
    );
  });

  it("prints as a sober page of A4 with the design, the date and the pieces, under a name for its file", () => {
    const page = quotePage(
      whole,
      { design: "Clock <kit>", date: "19. Dezember 2026" },
      "de",
    );
    assert.match(page, /^<!doctype html><html lang="de">/);
    assert.match(page, /<title>Angebot – Clock &lt;kit&gt;<\/title>/);
    assert.match(page, /@page \{ size: A4;/);
    assert.match(
      page,
      /<h1>Angebot<\/h1><p class="about">Clock &lt;kit&gt;<\/p>/,
    );
    assert.match(
      page,
      /<div><b>Datum<\/b>19\. Dezember 2026<\/div><div><b>Stückzahl<\/b>10<\/div>/,
    );
    assert.match(page, /Gesamt inkl\. USt\./);
    assert.equal(quoteFileName("Clock: kit/2", "en"), "Quote Clock- kit-2.pdf");
    assert.equal(quoteFileName("  ", "de"), "Angebot Ohne Titel.pdf");
    assert.equal(paperDate(new Date(2026, 11, 19), "de"), "19. Dezember 2026");
    assert.equal(paperDate(new Date(2026, 11, 19), "en"), "19 December 2026");
  });
});

describe("the sheet of the quote", () => {
  it("asks for the count and the minutes typed, the guide's where the field is empty", () => {
    assert.deepEqual(quoteFieldsAsk({ count: "12", assembly: "7,5" }), {
      count: 12,
      assemblyMinutes: 7.5,
    });
    assert.deepEqual(quoteFieldsAsk({ count: "", assembly: " " }), {
      count: 1,
      assemblyMinutes: null,
    });
    assert.deepEqual(quoteFieldsAsk({ count: "many", assembly: "-3" }), {
      count: 1,
      assemblyMinutes: null,
    });
  });

  it("says which guide gave the minutes, unless the user typed them", () => {
    const quote = quoteOf(JOB, RATES, { count: 1, assemblyMinutes: 45 });
    const guide = { guide: "Clock.pdf", time: "45 min", minutes: 45 };
    assert.equal(assemblyPlaceholder(guide), "45");
    assert.equal(assemblyPlaceholder(null), "0");
    const fromGuide = quoteSheetHtml({ quote, guide }, false, "en");
    assert.match(
      fromGuide,
      /^<p class="hint quote-guide">From the guide Clock\.pdf: 45 min<\/p><h3>/,
    );
    assert.doesNotMatch(
      quoteSheetHtml({ quote, guide }, true, "en"),
      /quote-guide/,
    );
    assert.doesNotMatch(
      quoteSheetHtml({ quote, guide: null }, false, "de"),
      /quote-guide/,
    );
  });
});
