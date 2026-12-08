/**
 * The names of the steps of the history in the language of the window. A step keeps
 * its name in English, as the history, the agents and the project file have it; the
 * list of the history says it in German where the window is in German: whole names
 * as they are, names with the name of an object or a number by their pattern, and an
 * English name that none of them knows as it is.
 */
import type { Locale } from "../shared/i18n.ts";

/** Names of steps that are always the same. */
const EXACT: Record<string, string> = {
  Welcome: "Willkommen",
  "Write a text": "Text schreiben",
  "Draw a path": "Pfad zeichnen",
  "Draw a rectangle": "Rechteck zeichnen",
  "Draw an ellipse": "Ellipse zeichnen",
  "Draw a polygon": "Vieleck zeichnen",
  "Draw a star": "Stern zeichnen",
  "Draw a living hinge": "Biegescharnier zeichnen",
  "Add a jigsaw puzzle": "Puzzle hinzufügen",
  "Change the jigsaw puzzle": "Puzzle ändern",
  "Draw a gear": "Zahnrad zeichnen",
  "Draw a kerf comb": "Fugen-Testkamm zeichnen",
  "Draw a dovetail joint": "Schwalbenschwanz-Verbindung zeichnen",
  "Draw a T-slot": "T-Nut zeichnen",
  "Draw a tag": "Anhänger zeichnen",
  "Draw a coaster": "Untersetzer zeichnen",
  "Draw a slot": "Langloch zeichnen",
  "Draw a puzzle": "Puzzle zeichnen",
  "Change the text": "Text ändern",
  "Change the size of the text": "Schriftgröße ändern",
  "Change the font of the text": "Schrift ändern",
  "Change the layout of the text": "Textlayout ändern",
  "Change the gradient": "Farbverlauf ändern",
  "Remove the gradient": "Farbverlauf entfernen",
  "Change the size": "Größe ändern",
  "Clear the guides": "Hilfslinien entfernen",
  "Set the guides": "Hilfslinien setzen",
  "Set the artboard": "Arbeitsfläche setzen",
  "Fit the artboard to the content": "Arbeitsfläche an den Inhalt anpassen",
  "Take the tabs away": "Haltestege entfernen",
  "Make up for the kerf": "Fuge ausgleichen",
  "Pin a point": "Punkt festhalten",
  "Hold the place of a picture": "Platz für ein Bild freihalten",
  "Free a side": "Seite freigeben",
  "Keep a side as long as another": "Seite so lang wie eine andere halten",
  "Keep a side horizontal": "Seite waagerecht halten",
  "Keep a side vertical": "Seite senkrecht halten",
  "Keep a side parallel to another": "Seite parallel zu einer anderen halten",
  "Keep a side perpendicular to another":
    "Seite senkrecht zu einer anderen halten",
  "Keep an object on a side": "Objekt an eine Seite heften",
  "Let an object go of its side": "Objekt von der Seite lösen",
  "Move an object along its side": "Objekt entlang der Seite verschieben",
  "Keep an object on the centre of another":
    "Objekt auf ein anderes zentrieren",
  "Let an object go of a centre": "Objekt von der Mitte lösen",
  "Run a text along a curve": "Text an eine Kurve setzen",
  "Let a text go of its curve": "Text von der Kurve lösen",
  "Bend a text by the radius of another object":
    "Text mit dem Radius eines Objekts biegen",
  "Keep the radius of a text as it is": "Radius des Texts behalten",
  "Make objects helpers": "Zu Hilfsobjekten machen",
  "Make helpers objects again": "Wieder zu Objekten machen",
  "Add a QR code": "QR-Code hinzufügen",
  "Photograph the bed": "Bett fotografieren",
  "Photograph the bed and measure its height":
    "Bett fotografieren und Höhe messen",
  "Measure the height": "Höhe messen",
  "Forget the measured height": "Gemessene Höhe verwerfen",
  "Place on the material": "Aufs Material legen",
  "Take a detail photo": "Detailfoto aufnehmen",
  "Fetch the scan of the C1": "Scan des C1 holen",
  "Find the free material": "Freie Fläche finden",
  "Cut around the print": "Druck ausschneiden",
  "Use the xTool X1": "xTool X1 verwenden",
  "Use the xTool C1": "xTool C1 verwenden",
  "Change the bed photo": "Bettfoto ändern",
  "Set the material zone": "Materialbereich setzen",
  "Clear the material zone": "Materialbereich entfernen",
  "Add the test cross": "Testkreuz hinzufügen",
  "Distribute horizontally": "Waagerecht verteilen",
  "Distribute vertically": "Senkrecht verteilen",
  "Align left": "Links ausrichten",
  "Align center": "Horizontal zentrieren",
  "Align right": "Rechts ausrichten",
  "Align top": "Oben ausrichten",
  "Align middle": "Vertikal zentrieren",
  "Align bottom": "Unten ausrichten",
  "Add a guide": "Hilfslinie hinzufügen",
  "Move a guide": "Hilfslinie verschieben",
  "Remove a guide": "Hilfslinie entfernen",
  "Add a point": "Punkt hinzufügen",
  "Delete a point": "Punkt löschen",
  "Move a point": "Punkt verschieben",
  "Move a handle": "Anfasser verschieben",
  "Make a corner": "Punkt zur Ecke machen",
  "Make a curve": "Punkt zur Kurve machen",
  "Remove the dimensions": "Maße entfernen",
  "Pin a point on another object": "Punkt an einem anderen Objekt festhalten",
  "Keep a point on another": "Punkt auf einem anderen halten",
  "Keep two points symmetric about a side":
    "Zwei Punkte symmetrisch zu einer Seite halten",
  "Keep the curves at a point tangent":
    "Kurven an einem Punkt tangential halten",
};

/** The processes of a layer, as `Set the process of … to …` names them. */
const PROCESSES: Record<string, string> = {
  cut: "Schneiden",
  score: "Ritzen",
  engrave: "Gravieren",
  "engrave in raster": "Raster",
  "print and cut": "Drucken & schneiden",
};

/** The parts of the workshop, as the chat adds or changes them. */
const PARTS: Record<string, string> = {
  gear: "Zahnrad",
  comb: "Fugen-Testkamm",
  dovetail: "Schwalbenschwanz-Verbindung",
  tslot: "T-Nut",
  tag: "Anhänger",
  coaster: "Untersetzer",
  slot: "Langloch",
};

/** The names of the fields that a step changes, as `Change the …` names them. */
const FIELDS: Record<string, string> = {
  x: "X",
  y: "Y",
  w: "Breite",
  h: "Höhe",
  width: "Breite",
  height: "Höhe",
  corners: "Ecken",
  cornerradius: "Eckenradius",
  fill: "Füllung",
  stroke: "Kontur",
  "stroke width": "Konturstärke",
  strokewidth: "Konturstärke",
  rotation: "Drehung",
  size: "Größe",
  text: "Text",
  "letter spacing": "Zeichenabstand",
  "line height": "Zeilenhöhe",
  arc: "Bogen",
  tabs: "Haltestege",
  "tab width": "Stegbreite",
  threshold: "Schwelle",
  brightness: "Helligkeit",
  contrast: "Kontrast",
  gamma: "Gamma",
  sharpen: "Schärfe",
  points: "Zacken",
  radius: "Radius",
  "outer radius": "Außenradius",
  "inner radius": "Innenradius",
  slit: "Schlitz",
  bridge: "Steg",
  spacing: "Abstand",
  depth: "Tiefe",
  thickness: "Materialstärke",
  finger: "Zinken",
  kerf: "Fuge",
  teeth: "Zähne",
  module: "Modul",
  bore: "Bohrung",
  material: "Material",
  slots: "Schlitze",
  step: "Schritt",
  "slot depth": "Schlitztiefe",
  "board length": "Brettlänge",
  "board width": "Brettbreite",
  tails: "Zinken",
  "tail depth": "Zinkentiefe",
  "tail angle": "Zinkenwinkel",
  screw: "Schraube",
  "screw length": "Schraubenlänge",
  nut: "Mutter",
  "nut thickness": "Mutterdicke",
  "nut at": "Mutter bei",
  length: "Länge",
  hole: "Loch",
  diameter: "Durchmesser",
  scallops: "Bögen",
  columns: "Spalten",
  rows: "Zeilen",
  "knob size": "Nasengröße",
  seed: "Variante",
  frame: "Rahmen",
  "artboard width": "Breite der Arbeitsfläche",
  "artboard height": "Höhe der Arbeitsfläche",
  "point x": "Punkt X",
  "point y": "Punkt Y",
  "cap height": "Versalhöhe",
  "lines per mm": "Linien je mm",
  board: "Karton",
  "glue flap": "Lasche",
  "card width": "Kartenbreite",
  "card height": "Kartenhöhe",
  machine: "Maschine",
  "finest detail": "Feinstes Detail",
  name: "Name",
  stakes: "Stäbe",
  "stake length": "Länge der Stäbe",
  "stake width": "Breite der Stäbe",
  point: "Spitze",
};

const field = (name: string) => FIELDS[name.toLowerCase()] ?? name;

/** Names with the name of an object or a number, by their pattern, the first that fits. */
const PATTERNS: readonly [RegExp, (...parts: string[]) => string][] = [
  [/^Add plate (\d+)$/, (a) => `Platte ${a} hinzufügen`],
  [/^Remove plate (\d+)$/, (a) => `Platte ${a} entfernen`],
  [
    // The count is German by then.
    /^Nest (\d+) Teil\(e\) onto (\d+) plates$/,
    (a, b) => `${a} Teil(e) auf ${b} Platten verschachteln`,
  ],
  [/^Move the layer (.+)$/, (a) => `Ebene ${a} verschieben`],
  [/^Move (.+) to (.+)$/, (a, b) => `${a} nach ${b} verschieben`],
  [/^Move (.+)$/, (a) => `${a} verschieben`],
  [/^Rotate (.+) by (.+)°$/, (a, b) => `${a} um ${b}° drehen`],
  [/^Scale (.+)$/, (a) => `${a} skalieren`],
  [/^Flip (.+)$/, (a) => `${a} spiegeln`],
  [/^Add the layer (.+)$/, (a) => `Ebene ${a} hinzufügen`],
  [/^Add the QR code of (.+)$/, (a) => `QR-Code für „${a}“ hinzufügen`],
  [
    /^Add a test grid of (\d+) squares$/,
    (a) => `Materialtest mit ${a} Feldern hinzufügen`,
  ],
  [/^Set the material (.+)$/, (a) => `Material ${a} setzen`],
  [/^Make a series of (\d+)$/, (a) => `Serie von ${a} erstellen`],
  [/^Personalise 1 piece$/, () => "1 Werkstück personalisieren"],
  [/^Personalise (\d+) pieces$/, (a) => `${a} Werkstücke personalisieren`],
  [/^Place (\d+) more of (.+)$/, (a, b) => `${a}× ${b} platzieren`],
  [/^Fit (.+) into (.+)$/, (a, b) => `${a} in ${b} einpassen`],
  [
    /^Add bridges to (\d+) Objekte$/,
    (a) => `Stege zu ${a} Objekten hinzufügen`,
  ],
  [/^Add bridges to (.+)$/, (a) => `Stege zu ${a} hinzufügen`],
  [/^Join the letters of (.+)$/, (a) => `Buchstaben von ${a} verbinden`],
  [/^Order the cuts inside out$/, () => "Schnittreihenfolge optimieren"],
  [/^Add the dimensions (.+)$/, (a) => `Maße ${a} hinzufügen`],
  [/^Add (\d) registration marks$/, (a) => `${a} Passermarken hinzufügen`],
  [/^Weed (.+) with (.+)$/, (a, b) => `${a} entgittern, ${b}`],
  [/^Make a sticker$/, () => "Sticker erstellen"],
  [/^Make a layered picture of (.+)$/, (a) => `Schichtbild aus ${a} erstellen`],
  [/^Make (\d+) stickers$/, (a) => `${a} Sticker erstellen`],
  [
    /^Add a (gear|comb|dovetail|tslot|tag|coaster|slot)$/,
    (a) => `${PARTS[a]} hinzufügen`,
  ],
  [
    /^Change the (gear|comb|dovetail|tslot|tag|coaster|slot)$/,
    (a) => `${PARTS[a]} ändern`,
  ],
  [
    /^Set the laser of (.+) to (.+) % at (.+) mm\/s$/,
    (a, b, c) => `Laser von ${a} auf ${b} % bei ${c} mm/s setzen`,
  ],
  [/^Take the laser of (.+) away$/, (a) => `Laserwerte von ${a} entfernen`],
  [/^Set the process of (.+) to none$/, (a) => `Prozess von ${a} entfernen`],
  [
    /^Set the process of (.+) to (cut|score|engrave|engrave in raster|print and cut)$/,
    (a, b) => `Prozess von ${a} auf ${PROCESSES[b]} setzen`,
  ],
  [/^Set the process of (.+)$/, (a) => `Prozess von ${a} setzen`],
  [
    /^Set the kerf of (.+) to (.+) mm$/,
    (a, b) => `Fuge von ${a} auf ${b} mm setzen`,
  ],
  [/^Take the kerf of (.+) away$/, (a) => `Fuge von ${a} entfernen`],
  [/^Show (.+)$/, (a) => `${a} einblenden`],
  [/^Hide (.+)$/, (a) => `${a} ausblenden`],
  [/^Add the icon (.+)$/, (a) => `Symbol ${a} hinzufügen`],
  [
    /^Keep two points (.+) mm apart$/,
    (a) => `Zwei Punkte ${a} mm auseinander halten`,
  ],
  [
    /^Prepare an order of (\d+) on 1 plate$/,
    (a) => `Auftrag über ${a} Stück auf 1 Platte vorbereiten`,
  ],
  [
    /^Prepare an order of (\d+) on (\d+) plates$/,
    (a, b) => `Auftrag über ${a} Stück auf ${b} Platten vorbereiten`,
  ],
  [
    /^Set the cut of (.+) to a kiss cut$/,
    (a) => `${a} im Halbschnitt schneiden`,
  ],
  [
    /^Set the cut of (.+) to through the backing$/,
    (a) => `${a} durchschneiden`,
  ],
  [
    /^Cut (.+) as the material says$/,
    (a) => `${a} schneiden, wie das Material sagt`,
  ],
  [
    /^Fill a sticker sheet with (\d+) stickers?$/,
    (a) => `Stickerbogen mit ${a} ${a === "1" ? "Sticker" : "Stickern"} füllen`,
  ],
  [
    /^Add peel tabs to (\d+) shape\(s\)$/,
    (a) => `Abziehlaschen an ${a} Form(en) anbringen`,
  ],
  [
    /^Add a peel border to (\d+) shape\(s\)$/,
    (a) => `Abziehrand um ${a} Form(en) legen`,
  ],
  [/^Add (.+)$/, (a) => `${a} hinzufügen`],
  [/^Change the layer (.+)$/, (a) => `Ebene ${a} ändern`],
  [/^Change the (.+)$/, (a) => `${field(a)} ändern`],
  [/^Change (.+)$/, (a) => `${a} ändern`],
  [/^Remove the parameter (.+)$/, (a) => `Parameter ${a} entfernen`],
  [
    /^Remove (\d+) subpath\(s\)$/,
    (a) => `${a} ${a === "1" ? "Teilpfad" : "Teilpfade"} entfernen`,
  ],
  [
    /^Remove the formula of the (.+)$/,
    (a) => `Formel von ${field(a)} entfernen`,
  ],
  [/^Remove (.+)$/, (a) => `${a} entfernen`],
  [/^Set the (.+) by a formula$/, (a) => `${field(a)} per Formel setzen`],
  [/^Set the artboard to (.+)$/, (a) => `Arbeitsfläche auf ${a} setzen`],
  [/^Set the tabs of (.+)$/, (a) => `Haltestege von ${a} setzen`],
  [/^Set (.+)$/, (a) => `${a} setzen`],
  [/^Delete (.+)$/, (a) => `${a} löschen`],
  [/^Duplicate (.+)$/, (a) => `${a} duplizieren`],
  [/^Paste the style onto (.+)$/, (a) => `Stil auf ${a} übertragen`],
  [/^Place (.+)$/, (a) => `${a} platzieren`],
  [/^Replace the picture of (.+)$/, (a) => `Bild von ${a} ersetzen`],
  [/^Paste (.+)$/, (a) => `${a} einfügen`],
  [/^Merge (.+) into (.+)$/, (a, b) => `${a} mit ${b} zusammenführen`],
  [/^Group (.+) as (.+)$/, (a, b) => `${a} als ${b} gruppieren`],
  [/^Group (.+)$/, (a) => `${a} gruppieren`],
  [/^Ungroup (.+)$/, (a) => `Gruppierung von ${a} aufheben`],
  [/^Rename (.+)$/, (a) => `${a} umbenennen`],
  [/^Lock (.+)$/, (a) => `${a} sperren`],
  [/^Unlock (.+)$/, (a) => `${a} entsperren`],
  [/^Import (.+)$/, (a) => `${a} importieren`],
  [/^Insert (.+)$/, (a) => `${a} einfügen`],
  [/^Start (\d) variants$/, (a) => `${a} Varianten beginnen`],
  [/^Put into variant ([ABC])$/, (a) => `In Variante ${a} legen`],
  [/^Take variant ([ABC])$/, (a) => `Variante ${a} nehmen`],
  [/^Write (.+)$/, (a) => `${a} schreiben`],
  [/^Crop (.+)$/, (a) => `${a} zuschneiden`],
  [/^Back to (.+)$/, (a) => `Zurück zu ${a}`],
  [/^Restore (.+)$/, (a) => `${a} wiederherstellen`],
  [/^Engrave (.+) \((.+)\)$/, (a, b) => `${a} gravieren (${b})`],
  [/^Vectorize (.+) \(outline\)$/, (a) => `${a} als Umrisse vektorisieren`],
  [
    /^Vectorize (.+) \(centerline\)$/,
    (a) => `${a} als Mittellinien vektorisieren`,
  ],
  [/^Trace (.+) in colours$/, (a) => `${a} farbig nachzeichnen`],
  [/^Trace (.+)$/, (a) => `${a} nachzeichnen`],
  [/^Convert (.+) to a path$/, (a) => `${a} in einen Pfad umwandeln`],
  [/^Unite (.+)$/, (a) => `${a} vereinen`],
  [/^Subtract (.+)$/, (a) => `${a} subtrahieren`],
  [/^Intersect (.+)$/, (a) => `Schnittmenge aus ${a}`],
  [/^Exclude (.+)$/, (a) => `Überlappung von ${a} ausschließen`],
  [/^Offset (.+) by (.+) mm$/, (a, b) => `${a} um ${b} mm versetzen`],
  [
    /^Outline the stroke of (.+)$/,
    (a) => `Kontur von ${a} in Fläche umwandeln`,
  ],
  [/^Break apart (.+)$/, (a) => `${a} zerlegen`],
  [
    /^Fill (\d+) hole\(s\)$/,
    (a) => `${a} ${a === "1" ? "Loch" : "Löcher"} füllen`,
  ],
  [/^Join (.+)$/, (a) => `${a} verbinden`],
  [/^Nest (.+)$/, (a) => `${a} verschachteln`],
  [/^Repeat (.+)$/, (a) => `${a} wiederholen`],
  [/^Round (.+)$/, (a) => `${a} abrunden`],
  [/^Spread (.+) along a side$/, (a) => `${a} entlang der Seite verteilen`],
  [/^Bring (.+) to the front$/, (a) => `${a} ganz nach vorne`],
  [/^Bring (.+) forward$/, (a) => `${a} nach vorne`],
  [/^Send (.+) backward$/, (a) => `${a} nach hinten`],
  [/^Send (.+) to the back$/, (a) => `${a} ganz nach hinten`],
  [
    /^Space (horizontal|vertical)ly by (.+) mm$/,
    (a, b) =>
      `${a === "horizontal" ? "Waagerecht" : "Senkrecht"} mit ${b} mm Abstand verteilen`,
  ],
  [/^Keep a side (.+) mm long$/, (a) => `Seite auf ${a} mm Länge halten`],
  [
    /^Keep a side at (.+)° to another$/,
    (a) => `Seite im Winkel von ${a}° zu einer anderen halten`,
  ],
  [/^Free a side of (.+)$/, (a) => `Seite freigeben (${a})`],
  [/^Load the font (.+)$/, (a) => `Schrift ${a} laden`],
];

/** Counts as German says them, in any name. */
const COUNTS: readonly [RegExp, string][] = [
  [/\b(\d+) objects\b/g, "$1 Objekte"],
  [/\b(\d+) object\(s\)/g, "$1 Objekt(e)"],
  [/\b(\d+) group\(s\)/g, "$1 Gruppe(n)"],
  [/\b(\d+) part\(s\)/g, "$1 Teil(e)"],
  [/\b(\d+) path\(s\)/g, "$1 Pfad(e)"],
  [/\b(\d+) corner\(s\)/g, "$1 Ecke(n)"],
  [/\b(\d+) line\(s\)/g, "$1 Linie(n)"],
  [/\b(\d+) SVG files\b/g, "$1 SVG-Dateien"],
];

/** The name of a step in the language of the window; as it is in English, or where none fits. */
export function stepLabel(label: string, locale: Locale): string {
  if (locale !== "de") {
    return label;
  }
  const exact = EXACT[label];
  if (exact) {
    return exact;
  }
  const counted = COUNTS.reduce(
    (text, [pattern, german]) => text.replace(pattern, german),
    label,
  );
  for (const [pattern, german] of PATTERNS) {
    const found = pattern.exec(counted);
    if (found) {
      return german(...found.slice(1));
    }
  }
  return counted;
}
