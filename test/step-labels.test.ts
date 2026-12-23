import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { stepLabel } from "../src/renderer/step-labels.ts";

/** The folder of the code, whose steps the history names. */
const SOURCE = path.join(import.meta.dirname, "..", "src");

/** Where a string or a template that starts at a place of the code ends. */
function endOfString(code: string, start: number): number {
  const quote = code[start];
  let at = start + 1;
  for (let braces = 0; braces > 0 || code[at] !== quote; at += 1) {
    if (code[at] === "\\") {
      at += 1;
    } else if (quote === "`" && code.startsWith("${", at)) {
      braces += 1;
      at += 1;
    } else if (braces > 0 && code[at] === "{") {
      braces += 1;
    } else if (braces > 0 && code[at] === "}") {
      braces -= 1;
    }
  }
  return at;
}

/**
 * The names of steps that code gives: each string of a `label` and of a `step()` of a
 * tool, also those that a condition chooses among, as it stands in the code.
 */
function namesIn(code: string): string[] {
  const names: string[] = [];
  for (const start of code.matchAll(
    /\blabel:|\bconst (?:label|LABEL) =|\b(?:step|commit)\(\s*\w+,/g,
  )) {
    let depth = 0;
    for (let at = start.index + start[0].length; at < code.length; at += 1) {
      const character = code[at] as string;
      if (character === '"' || character === "`") {
        const end = endOfString(code, at);
        if (depth === 0) {
          names.push(code.slice(at + 1, end));
        }
        at = end;
      } else if ("([{".includes(character)) {
        depth += 1;
      } else if (depth === 0 && ",;)]}".includes(character)) {
        break;
      } else if (")]}".includes(character)) {
        depth -= 1;
      }
    }
  }
  // A name of a step begins with a verb and says what of.
  return names.filter((name) => /^[A-Z][a-z]+ \S/.test(name));
}

/** Names that take one of a few words at a place, each with one that it takes. */
const EXAMPLES: Readonly<Record<string, string>> = {
  "Add a ${type}": "Add a gear",
  "Add the ${KIND_NAMES[code.type]} of ${summary}": "Add the barcode of 12",
  "Align ${how}": "Align left",
  "Set the process of ${what} to ${PROCESS_WORDS[process]}":
    "Set the process of Lid to cut",
  "Distribute ${how}ly": "Distribute horizontally",
  "Draw a ${DRAWN[type] ?? type}": "Draw a gear",
  "Keep a side ${constraint.kind}": "Keep a side vertical",
  "Keep a side ${constraint.kind} to another":
    "Keep a side perpendicular to another",
  'Make ${added.length === 1 ? "a sticker" : `${added.length} stickers`}':
    "Make 3 stickers",
  'Prepare an order of ${copies} on ${plates.length === 1 ? "1 plate" : `${plates.length} plates`}':
    "Prepare an order of 9 on 2 plates",
  "Put into variant ${variant}": "Put into variant B",
  "Space ${how}ly by ${exactGap} mm": "Space vertically by 5 mm",
  "Take variant ${variant}": "Take variant B",
  "Vectorize ${picture.name} (${options.mode})": "Vectorize Photo (outline)",
};

/** Small words that German writes as English does. */
const SAME = new Set(["an", "am", "des", "in", "mm"]);

/** The small words of an English name that its German one still has. */
function leftOver(name: string): string[] {
  const words = (said: string) => said.match(/\p{L}+/gu) ?? [];
  const german = new Set(words(stepLabel(name, "de")));
  return words(name).filter(
    (word) => /^[a-z]+$/.test(word) && !SAME.has(word) && german.has(word),
  );
}

describe("the names of the steps in German", () => {
  it("has German for the name of every step in the code", () => {
    const names = new Set(
      (readdirSync(SOURCE, { recursive: true }) as string[])
        .filter((file) => file.endsWith(".ts") && !file.endsWith("i18n.ts"))
        .flatMap((file) =>
          namesIn(readFileSync(path.join(SOURCE, file), "utf8")),
        ),
    );
    assert.ok(names.size > 200, `found ${names.size} names`);
    // What a name takes at its places is a number or the name of an object.
    const said = (name: string, word: string) =>
      EXAMPLES[name] ??
      name
        .replace(/\$\{[^{}]* === 1 \? "" : "s"\}/g, "s")
        .replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, word);
    assert.deepEqual(
      [...names].filter((name) =>
        ["3", "Lid"].every((word) => {
          const english = said(name, word);
          return (
            stepLabel(english, "de") === english || leftOver(english).length > 0
          );
        }),
      ),
      [],
      "Give each step a German name in src/renderer/step-labels.ts; one that takes a few words alone also an example in EXAMPLES.",
    );
  });

  it("says each step of the history in German, with its names and numbers", () => {
    const cases: [string, string][] = [
      ["Welcome", "Willkommen"],
      ["Change the font of the text", "Schrift ändern"],
      ["Run a text along a curve", "Text an eine Kurve setzen"],
      ["Move the layer Cut", "Ebene Cut verschieben"],
      ["Move 3 object(s) to Cut", "3 Objekt(e) nach Cut verschieben"],
      ["Move Title", "Title verschieben"],
      ["Rotate Title by 67.19°", "Title um 67,19° drehen"],
      ["Scale 2 objects", "2 Objekte skalieren"],
      ["Flip Star", "Star spiegeln"],
      ["Add the layer Gravur", "Ebene Gravur hinzufügen"],
      ["Add the QR code of hello", "QR-Code für „hello“ hinzufügen"],
      ["Add the DataMatrix of Probe", "DataMatrix für „Probe“ hinzufügen"],
      [
        "Add the barcode of 4006381333931",
        "Barcode für „4006381333931“ hinzufügen",
      ],
      ["Change the code of Muster", "Code für „Muster“ ändern"],
      ["Make a stamp of 2 object(s)", "Stempel aus 2 Objekt(en) erstellen"],
      ["Add Box", "Box hinzufügen"],
      ["Change the layer layer-1", "Ebene layer-1 ändern"],
      ["Change the stroke width", "Konturstärke ändern"],
      ["Change the speed", "speed ändern"],
      ["Change Box", "Box ändern"],
      ["Remove the parameter W", "Parameter W entfernen"],
      ["Remove the formula of the width", "Formel von Breite entfernen"],
      ["Remove 2 object(s)", "2 Objekt(e) entfernen"],
      ["Remove 1 doubled object(s)", "1 doppeltes Objekt entfernen"],
      ["Remove 2 doubled object(s)", "2 doppelte Objekte entfernen"],
      ["Bring the slots to 3.5 mm", "Schlitze auf 3,5 mm bringen"],
      [
        "Hold 1 small part(s) with tabs",
        "1 kleines Teil mit Haltestegen halten",
      ],
      [
        "Hold 2 small part(s) with tabs",
        "2 kleine Teile mit Haltestegen halten",
      ],
      ["Close 1 outline(s)", "1 Kontur schließen"],
      ["Close 2 outline(s)", "2 Konturen schließen"],
      ["Set the cornerRadius by a formula", "Eckenradius per Formel setzen"],
      [
        "Set the artboard to 615 × 320 mm",
        "Arbeitsfläche auf 615 × 320 mm setzen",
      ],
      ["Set the tabs of Frame", "Haltestege von Frame setzen"],
      ["Set W", "W setzen"],
      ["Delete Star", "Star löschen"],
      ["Duplicate Star", "Star duplizieren"],
      ["Paste the style onto 2 object(s)", "Stil auf 2 Objekt(e) übertragen"],
      ["Paste Star", "Star einfügen"],
      ["Merge Cut into Engrave", "Cut mit Engrave zusammenführen"],
      ["Group 3 objects as Lid", "3 Objekte als Lid gruppieren"],
      ["Group 3 objects", "3 Objekte gruppieren"],
      ["Ungroup 2 group(s)", "Gruppierung von 2 Gruppe(n) aufheben"],
      ["Rename Star", "Star umbenennen"],
      ["Lock Frame", "Frame sperren"],
      ["Unlock Frame", "Frame entsperren"],
      ["Import logo.svg", "logo.svg importieren"],
      ["Insert Muster", "Muster einfügen"],
      ["Start 3 variants", "3 Varianten beginnen"],
      ["Put into variant B", "In Variante B legen"],
      ["Take variant C", "Variante C nehmen"],
      ["Write Title", "Title schreiben"],
      ["Crop Photo", "Photo zuschneiden"],
      ["Restore Photo", "Photo wiederherstellen"],
      ["Engrave Photo (dither)", "Photo gravieren (dither)"],
      ["Trace Photo in colours", "Photo farbig nachzeichnen"],
      ["Trace Photo", "Photo nachzeichnen"],
      ["Convert Star to a path", "Star in einen Pfad umwandeln"],
      ["Unite 2 objects", "2 Objekte vereinen"],
      ["Place 7 more of Coaster", "7× Coaster platzieren"],
      ["Fit Name into Heart", "Name in Heart einpassen"],
      ["Add bridges to 3 objects", "Stege zu 3 Objekten hinzufügen"],
      ["Add bridges to Name", "Stege zu Name hinzufügen"],
      ["Join the letters of Name", "Buchstaben von Name verbinden"],
      ["Add Topper 1", "Topper 1 hinzufügen"],
      ["Change Topper 1", "Topper 1 ändern"],
      ["Subtract 2 objects", "2 Objekte subtrahieren"],
      ["Intersect 2 objects", "Schnittmenge aus 2 Objekte"],
      ["Exclude 2 objects", "Überlappung von 2 Objekte ausschließen"],
      ["Offset 1 object(s) by 2 mm", "1 Objekt(e) um 2 mm versetzen"],
      [
        "Outline the stroke of 1 object(s)",
        "Kontur von 1 Objekt(e) in Fläche umwandeln",
      ],
      ["Break apart 1 object(s)", "1 Objekt(e) zerlegen"],
      ["Join 2 path(s)", "2 Pfad(e) verbinden"],
      ["Nest 4 part(s)", "4 Teil(e) verschachteln"],
      ["Nest 9 part(s) onto 3 plates", "9 Teil(e) auf 3 Platten verschachteln"],
      ["Add plate 2", "Platte 2 hinzufügen"],
      ["Remove plate 3", "Platte 3 entfernen"],
      ["Name plate 2", "Platte 2 benennen"],
      ["Take the name of plate 4", "Namen von Platte 4 entfernen"],
      ["Repeat Star", "Star wiederholen"],
      ["Round 4 corner(s)", "4 Ecke(n) abrunden"],
      [
        "Spread 4 objects along a side",
        "4 Objekte entlang der Seite verteilen",
      ],
      ["Bring Star to the front", "Star ganz nach vorne"],
      ["Bring Star forward", "Star nach vorne"],
      ["Send Star backward", "Star nach hinten"],
      ["Send Star to the back", "Star ganz nach hinten"],
      ["Space horizontally by 5 mm", "Waagerecht mit 5 mm Abstand verteilen"],
      ["Space vertically by 5 mm", "Senkrecht mit 5 mm Abstand verteilen"],
      ["Keep a side 40 mm long", "Seite auf 40 mm Länge halten"],
      [
        "Keep a side at 30° to another",
        "Seite im Winkel von 30° zu einer anderen halten",
      ],
      ["Free a side of length", "Seite freigeben (length)"],
      ["Load the font Arial", "Schrift Arial laden"],
      ["Photograph the bed", "Bett fotografieren"],
      [
        "Photograph the bed and measure its height",
        "Bett fotografieren und Höhe messen",
      ],
      ["Measure the height", "Höhe messen"],
      ["Forget the measured height", "Gemessene Höhe verwerfen"],
      ["Take a detail photo", "Detailfoto aufnehmen"],
      // The steps of the layers, the guides, the points and the constraints.
      [
        "Set the process of Gravur to cut",
        "Prozess von Gravur auf Schneiden setzen",
      ],
      [
        "Set the process of 3 objects to cut",
        "Prozess von 3 Objekten auf Schneiden setzen",
      ],
      [
        "Set the process of Gravur to engrave",
        "Prozess von Gravur auf Gravieren setzen",
      ],
      [
        "Set the process of Raster to engrave in raster",
        "Prozess von Raster auf Rastergravur setzen",
      ],
      ["Set the process of Cut to none", "Prozess von Cut entfernen"],
      ["Set the process of Gravur", "Prozess von Gravur setzen"],
      ["Set the kerf of Cut to 0.1 mm", "Fuge von Cut auf 0,1 mm setzen"],
      [
        "Set the laser of Cut to 60 % at 12.5 mm/s",
        "Laser von Cut auf 60 % bei 12,5 mm/s setzen",
      ],
      [
        "Make the crystal 50.5 × 50 × 80 mm",
        "Kristall von 50,5 × 50 × 80 mm anlegen",
      ],
      // A name with a point stays as it is.
      ["Move Plan 1.2", "Plan 1.2 verschieben"],
      ["Take the kerf of Cut away", "Fuge von Cut entfernen"],
      ["Show Cut", "Cut einblenden"],
      ["Hide Cut", "Cut ausblenden"],
      ["Add the icon heart", "Symbol heart hinzufügen"],
      ["Add a guide", "Hilfslinie hinzufügen"],
      ["Move a handle", "Anfasser verschieben"],
      ["Make a curve", "Punkt zur Kurve machen"],
      ["Keep two points 12 mm apart", "Zwei Punkte 12 mm auseinander halten"],
      ["Change the cap height", "Versalhöhe ändern"],
      ["Change the point x", "Punkt X ändern"],
      ["Place 3 SVG files", "3 SVG-Dateien platzieren"],
      [
        "Prepare an order of 20 on 1 plate",
        "Auftrag über 20 Stück auf 1 Platte vorbereiten",
      ],
      [
        "Prepare an order of 40 on 2 plates",
        "Auftrag über 40 Stück auf 2 Platten vorbereiten",
      ],
      // The parts of paths, and a checkpoint brought back.
      ["Fill 1 hole(s)", "1 Loch füllen"],
      ["Fill 3 hole(s)", "3 Löcher füllen"],
      ["Remove 1 subpath(s)", "1 Teilpfad entfernen"],
      ["Remove 2 subpath(s)", "2 Teilpfade entfernen"],
      ["Back to Zwischenstand 1", "Zurück zu Zwischenstand 1"],
      ["Merge Gravur into Cut", "Gravur mit Cut zusammenführen"],
      ["Something new", "Something new"],
    ];
    for (const [english, german] of cases) {
      assert.equal(stepLabel(english, "de"), german, english);
    }
    // In English, as they are.
    assert.equal(stepLabel("Move Title", "en"), "Move Title");
  });

  it("says the steps of the O1, the C1, the crystal, the jigs and 3D in German", () => {
    const cases: [string, string][] = [
      ["Use the xTool O1", "xTool O1 verwenden"],
      [
        "Use the board in the xTool O1",
        "Eingelegte Platte des xTool O1 verwenden",
      ],
      ["Change the print passes", "Drucke des Bildes ändern"],
      ["Align to the print", "Am Druck ausrichten"],
      ["Scan the mat of the C1", "Matte des C1 scannen"],
      ["Put Fox into the crystal", "Fox in den Kristall setzen"],
      ["Place Fox in the crystal", "Fox im Kristall platzieren"],
      ["Turn Fox", "Fox drehen"],
      [
        "Make the artboard a crystal of 50 × 50 × 80 mm",
        "Kristall von 50 × 50 × 80 mm anlegen",
      ],
      [
        "Make the crystal 50 × 50 × 80 mm",
        "Kristall von 50 × 50 × 80 mm anlegen",
      ],
      ["Set the depth of the crystal", "Tiefe des Kristalls setzen"],
      ["Set the pitch of the crystal", "Punktabstand des Kristalls setzen"],
      [
        "Lay the artboard round a cup of 80/70 mm",
        "Arbeitsfläche um einen Becher von 80/70 mm legen",
      ],
      ["Make a jig for 1 blank", "Schablone für 1 Rohling erstellen"],
      ["Make a jig for 4 blanks", "Schablone für 4 Rohlinge erstellen"],
      ["Print into 4 pockets of the jig", "In 4 Taschen der Schablone drucken"],
      ["Place on 3 blanks", "Auf 3 Rohlingen platzieren"],
      ["Print onto 3 cut parts", "Auf 3 geschnittene Teile drucken"],
      ["Place 1 part in 3D", "1 Teil in 3D platzieren"],
      ["Place 12 parts in 3D", "12 Teile in 3D platzieren"],
      ["Leave 2 parts out of 3D", "2 Teile in 3D weglassen"],
      ["Take away 5 part letters", "5 Teilebuchstaben entfernen"],
      ["Score the letters of 5 parts", "Buchstaben von 5 Teilen ritzen"],
      ["Change the back of plate 2", "Rückseite von Platte 2 ändern"],
      ["Engrave plate 2 on one side", "Platte 2 einseitig gravieren"],
      ["Make plate 2 on the xTool C1", "Platte 2 auf dem xTool C1 fertigen"],
      [
        "Make plate 2 on the artboard's machine",
        "Platte 2 auf der Maschine der Arbeitsfläche fertigen",
      ],
      ["Open step 2 again", "Schritt 2 wieder öffnen"],
      ["Step 2 done", "Schritt 2 erledigt"],
      ["Step 2 opened in xTool Studio", "Schritt 2 in xTool Studio geöffnet"],
      ["Bring Fox to 500 PPI", "Fox auf 500 PPI bringen"],
      ["Make Fox sharp at 500 PPI", "Fox auf 500 PPI scharf machen"],
      ["Stretch Stake", "Stake strecken"],
      ["Add a living hinge to Lid", "Biegescharnier in Lid schneiden"],
      ["Change the star", "Stern ändern"],
      [
        "Set Cut to the standard values of Birch plywood",
        "Cut auf die Standardwerte von Birch plywood setzen",
      ],
      [
        "Set Photo to Dark of Birch plywood",
        "Photo auf Dark von Birch plywood setzen",
      ],
      [
        "Apply the preset Dark of Birch plywood",
        "Preset Dark von Birch plywood anwenden",
      ],
      [
        "Keep the artboard as the machine Big",
        "Arbeitsfläche als Maschine Big merken",
      ],
      ["Delete the machine Big", "Maschine Big löschen"],
    ];
    for (const [english, german] of cases) {
      assert.equal(stepLabel(english, "de"), german, english);
    }
  });

  it("says the steps of the style of the project and of a picture made sharp in German", () => {
    const cases: [string, string][] = [
      ["Keep the style of the project", "Stil des Projekts übernehmen"],
      ["Remove the style of the project", "Stil des Projekts entfernen"],
      ["Turn the style of the project on", "Stil des Projekts einschalten"],
      ["Turn the style of the project off", "Stil des Projekts ausschalten"],
      ["Make Photo sharper", "Photo scharf vergrößern"],
      ["Make Fox on a rock sharper", "Fox on a rock scharf vergrößern"],
    ];
    for (const [english, german] of cases) {
      assert.equal(stepLabel(english, "de"), german, english);
    }
    assert.equal(stepLabel("Make Photo sharper", "en"), "Make Photo sharper");
  });
});
