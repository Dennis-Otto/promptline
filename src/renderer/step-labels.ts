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
  "Changes of the answer": "Änderungen der Antwort",
  "Write a text": "Text schreiben",
  "Take the mark of the name away": "Markierung des Namens entfernen",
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
  "Change the size of the texts": "Schriftgröße der Texte ändern",
  "Change the font of the text": "Schrift ändern",
  "Change the layout of the text": "Textlayout ändern",
  "Change the gradient": "Farbverlauf ändern",
  "Remove the gradient": "Farbverlauf entfernen",
  "Remove the doubled lines": "Doppelte Linien entfernen",
  "Change the size": "Größe ändern",
  "Clear the guides": "Hilfslinien entfernen",
  "Set the guides": "Hilfslinien setzen",
  "Set the artboard": "Arbeitsfläche setzen",
  "Fit the artboard to the content": "Arbeitsfläche an den Inhalt anpassen",
  "Take the tabs away": "Haltestege entfernen",
  "Make up for the kerf": "Fuge ausgleichen",
  "Pin a point": "Punkt festhalten",
  "Hold the place of a picture": "Platz für ein Bild freihalten",
  "Keep the style of the project": "Stil des Projekts übernehmen",
  "Remove the style of the project": "Stil des Projekts entfernen",
  "Turn the style of the project on": "Stil des Projekts einschalten",
  "Turn the style of the project off": "Stil des Projekts ausschalten",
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
  "Keep an area free": "Fläche freihalten",
  "Keep areas free": "Flächen freihalten",
  "Free the areas kept free": "Flächen wieder freigeben",
  "Leave a finding as it is": "Befund als in Ordnung markieren",
  "Leave findings as they are": "Befunde als in Ordnung markieren",
  "Show findings again": "Befunde wieder zeigen",
  "Add a QR code": "QR-Code hinzufügen",
  "Photograph the bed": "Bett fotografieren",
  "Photograph the bed and measure its height":
    "Bett fotografieren und Höhe messen",
  "Measure the height": "Höhe messen",
  "Forget the measured height": "Gemessene Höhe verwerfen",
  "Place on the material": "Aufs Material legen",
  "Take a detail photo": "Detailfoto aufnehmen",
  "Fetch the scan of the C1": "Scan des C1 holen",
  "Scan the mat of the C1": "Matte des C1 scannen",
  "Fetch the scan of the O1's board": "Scan der Platte des O1 holen",
  "Scan the O1's board": "Platte des O1 scannen",
  "Align to the print": "Am Druck ausrichten",
  "Change the print passes": "Drucke des Bildes ändern",
  "Place the alignment marks": "Ausrichtmarken setzen",
  "Remove the alignment marks": "Ausrichtmarken entfernen",
  "Align to the marks": "An Marken ausrichten",
  "Find the free material": "Freie Fläche finden",
  "Find the material on the photo": "Material auf dem Foto finden",
  "Keep the holder free": "Halter freihalten",
  "Keep the holders free": "Halter freihalten",
  "Take away what is no holder": "Fälschlich erkannte Halter entfernen",
  "Outline of a piece as path": "Umriss als Pfad",
  "Outlines as paths": "Umrisse als Pfade",
  "Cut around the print": "Druck ausschneiden",
  "Use the xTool X1": "xTool X1 verwenden",
  "Use the xTool C1": "xTool C1 verwenden",
  "Use the xTool O1": "xTool O1 verwenden",
  "Use the board in the xTool O1": "Eingelegte Platte des xTool O1 verwenden",
  "Trace a blank": "Rohling nachzeichnen",
  "Trace the blanks": "Rohlinge nachzeichnen",
  "Place on 1 blank": "Auf 1 Rohling platzieren",
  "Print onto 1 cut part": "Auf 1 geschnittenes Teil drucken",
  "Make a jig for 1 blank": "Schablone für 1 Rohling erstellen",
  "Print into the jig's pocket": "In die Tasche der Schablone drucken",
  "Mark the sheet": "Blatt markieren",
  "Lay the artboard round a cup": "Arbeitsfläche um einen Becher legen",
  "Hold the cup another way": "Becher anders spannen",
  "Assemble the parts in 3D": "Teile in 3D zusammensetzen",
  "Change the parts in 3D": "Teile in 3D ändern",
  "Change the order of the parts in 3D": "Reihenfolge der Teile in 3D ändern",
  "Set the joints in 3D": "Gelenke in 3D setzen",
  "Take over the changes from SolidCraft":
    "Änderungen aus SolidCraft übernehmen",
  "Change how objects lie in the crystal":
    "Lage der Objekte im Kristall ändern",
  "Change the bed photo": "Bettfoto ändern",
  "Remove the bed photo": "Bettfoto entfernen",
  "Remove the scan": "Scan entfernen",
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
  "engrave in raster": "Rastergravur",
  "print and cut": "Drucken & schneiden",
};

/** The parts of the workshop and the shapes by numbers, as the chat adds or changes them. */
const PARTS: Record<string, string> = {
  polygon: "Vieleck",
  star: "Stern",
  hinge: "Biegescharnier",
  puzzle: "Puzzle",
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
  margin: "Rand",
  pitch: "Punktabstand",
  layer: "Ebenenabstand",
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

/** The names of PARTS, for the patterns that name one. */
const PART = Object.keys(PARTS).join("|");

/** A count with its noun, with the ending of its plural where it is more than one. */
const count = (many: string, noun: string, plural = "e") =>
  `${many} ${noun}${many === "1" ? "" : plural}`;

/** Names with the name of an object or a number, by their pattern, the first that fits. */
const PATTERNS: readonly [RegExp, (...parts: string[]) => string][] = [
  [
    /^Remove (\d+) doubled object\(s\)$/,
    (a) =>
      `${a} ${a === "1" ? "doppeltes Objekt" : "doppelte Objekte"} entfernen`,
  ],
  [
    /^Hold (\d+) small part\(s\) with tabs$/,
    (a) =>
      `${a} ${a === "1" ? "kleines Teil" : "kleine Teile"} mit Haltestegen halten`,
  ],
  [
    /^Close (\d+) outline\(s\)$/,
    (a) => `${count(a, "Kontur", "en")} schließen`,
  ],
  [/^Add plate (\d+)$/, (a) => `Platte ${a} hinzufügen`],
  [/^Remove plate (\d+)$/, (a) => `Platte ${a} entfernen`],
  [/^Name plate (\d+)$/, (a) => `Platte ${a} benennen`],
  [/^Take the name of plate (\d+)$/, (a) => `Namen von Platte ${a} entfernen`],
  [
    /^Move the bed photo to plate (\d+)$/,
    (a) => `Bettfoto unter Platte ${a} legen`,
  ],
  [
    /^Change the back of plate (\d+)$/,
    (a) => `Rückseite von Platte ${a} ändern`,
  ],
  [
    /^Engrave plate (\d+) on one side$/,
    (a) => `Platte ${a} einseitig gravieren`,
  ],
  [
    /^Make plate (\d+) on the artboard's machine$/,
    (a) => `Platte ${a} auf der Maschine der Arbeitsfläche fertigen`,
  ],
  [
    /^Make plate (\d+) on the (.+)$/,
    (a, b) => `Platte ${a} auf dem ${b} fertigen`,
  ],
  [/^Open step (\d+) again$/, (a) => `Schritt ${a} wieder öffnen`],
  [
    /^Step (\d+) opened in xTool Studio$/,
    (a) => `Schritt ${a} in xTool Studio geöffnet`,
  ],
  [/^Step (\d+) done$/, (a) => `Schritt ${a} erledigt`],
  // The parts of the design in 3D, the blanks, the jigs and the cut parts.
  [/^Place (\d+) parts? in 3D$/, (a) => `${count(a, "Teil")} in 3D platzieren`],
  [
    /^Set the thickness of (\d+) parts? in 3D$/,
    (a) => `Dicke von ${a === "1" ? "1 Teil" : `${a} Teilen`} in 3D setzen`,
  ],
  [
    /^Leave (\d+) parts? out of 3D$/,
    (a) => `${count(a, "Teil")} in 3D weglassen`,
  ],
  [
    /^Take away (\d+) part letters?$/,
    (a) => `${count(a, "Teilebuchstabe", "n")} entfernen`,
  ],
  [
    /^Score the letters of (\d+) parts?$/,
    (a) => `Buchstaben von ${count(a, "Teil", "en")} ritzen`,
  ],
  [/^Place on (\d+) blanks$/, (a) => `Auf ${a} Rohlingen platzieren`],
  [
    /^Print onto (\d+) cut parts$/,
    (a) => `Auf ${a} geschnittene Teile drucken`,
  ],
  [
    /^Make a jig for (\d+) blanks$/,
    (a) => `Schablone für ${a} Rohlinge erstellen`,
  ],
  [
    /^Print into (\d+) pockets of the jig$/,
    (a) => `In ${a} Taschen der Schablone drucken`,
  ],
  // The crystal and a cup.
  [
    /^Make the (?:artboard a crystal of|crystal) (.+) mm$/,
    (a) => `Kristall von ${a} mm anlegen`,
  ],
  [/^Set the (\S+) of the crystal$/, (a) => `${field(a)} des Kristalls setzen`],
  [/^Place (.+) in the crystal$/, (a) => `${a} im Kristall platzieren`],
  [/^Put (.+) into the crystal$/, (a) => `${a} in den Kristall setzen`],
  [/^Turn (.+)$/, (a) => `${a} drehen`],
  [/^Lay (.+) round the cup$/, (a) => `${a} rund um den Becher legen`],
  [/^Take the blank (.+)$/, (a) => `Rohling „${a}“ nehmen`],
  [/^Leave the blank (.+)$/, (a) => `Rohling „${a}“ lösen`],
  [/^Lay onto the sheet (.+)$/, (a) => `Auf Platte „${a}“ legen`],
  [/^Lay onto the offcut (.+)$/, (a) => `Auf Rest „${a}“ legen`],
  [/^Cut from the stock no more: (.+)$/, (a) => `„${a}“ lösen`],
  [
    /^Lay the artboard round a cup of (.+) mm$/,
    (a) => `Arbeitsfläche um einen Becher von ${a} mm legen`,
  ],
  [
    /^Keep the artboard as the machine (.+)$/,
    (a) => `Arbeitsfläche als Maschine ${a} merken`,
  ],
  [/^Delete the machine (.+)$/, (a) => `Maschine ${a} löschen`],
  [
    /^Apply the preset (.+) of (.+)$/,
    (a, b) => `Preset ${a} von ${b} anwenden`,
  ],
  [/^Make (.+) sharp at 500 PPI$/, (a) => `${a} auf 500 PPI scharf machen`],
  [/^Bring (.+) to 500 PPI$/, (a) => `${a} auf 500 PPI bringen`],
  [/^Bring the slots to (.+) mm$/, (a) => `Schlitze auf ${a} mm bringen`],
  [/^Stretch (.+)$/, (a) => `${a} strecken`],
  [/^Add a living hinge to (.+)$/, (a) => `Biegescharnier in ${a} schneiden`],
  [/^Set the laser modules$/, () => "Lasermodule festlegen"],
  [
    /^Run (.+) on the module (\S+)$/,
    (a, b) => `${a} mit Modul ${b} bearbeiten`,
  ],
  [
    /^Set the values that suit (.+) better$/,
    (a) => `Passendere Werte für ${a} setzen`,
  ],
  [
    /^Run (.+) as the settings say$/,
    (a) => `${a} wie in den Einstellungen bearbeiten`,
  ],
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
  [/^Add the DataMatrix of (.+)$/, (a) => `DataMatrix für „${a}“ hinzufügen`],
  [/^Add the barcode of (.+)$/, (a) => `Barcode für „${a}“ hinzufügen`],
  [/^Change the code of (.+)$/, (a) => `Code für „${a}“ ändern`],
  [
    /^Make a stamp of (\d+) Objekt\(e\)$/,
    (a) => `Stempel aus ${a} Objekt(en) erstellen`,
  ],
  [
    /^Add a test grid of (\d+) squares$/,
    (a) => `Materialtest mit ${a} Feldern hinzufügen`,
  ],
  [
    /^Add a kerf test of (\d+) slots$/,
    (a) => `Fugentest mit ${a} Schlitzen hinzufügen`,
  ],
  [/^Set the material (.+)$/, (a) => `Material ${a} setzen`],
  [
    /^Apply the kerf of (.+) mm to the design$/,
    (a) => `Fuge von ${a} mm auf den Entwurf anwenden`,
  ],
  [/^Make a series of (\d+)$/, (a) => `Serie von ${a} erstellen`],
  [/^Make a series of 1 name$/, () => "Serie mit 1 Namen erstellen"],
  [/^Make a series of (\d+) names$/, (a) => `Serie mit ${a} Namen erstellen`],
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
  [
    /^Split (.+) into (\d+) pieces$/,
    (name, count) => `${name} in ${count} Stücke teilen`,
  ],
  [/^Make a layered picture of (.+)$/, (a) => `Schichtbild aus ${a} erstellen`],
  [/^Make a depth map of (.+)$/, (a) => `Tiefenkarte von ${a} erstellen`],
  [
    /^Remake (.+) with the picture model$/,
    (a) => `${a} mit dem Bildmodell neu erstellen`,
  ],
  [
    /^Remake (.+) here on the computer$/,
    (a) => `${a} auf dem Computer neu erstellen`,
  ],
  [
    /^Make an inlay of (\d+) shape\(s\)$/,
    (a) => `Intarsie aus ${a} Form(en) erstellen`,
  ],
  [/^Make (\d+) stickers$/, (a) => `${a} Sticker erstellen`],
  [new RegExp(`^Add a (${PART})$`), (a) => `${PARTS[a]} hinzufügen`],
  [new RegExp(`^Change the (${PART})$`), (a) => `${PARTS[a]} ändern`],
  [
    /^Set the laser of (.+) to (.+) % at (.+) mm\/s$/,
    (a, b, c) => `Laser von ${a} auf ${b} % bei ${c} mm/s setzen`,
  ],
  [/^Take the laser of (.+) away$/, (a) => `Laserwerte von ${a} entfernen`],
  [/^Set the process of (.+) to none$/, (a) => `Prozess von ${a} entfernen`],
  [
    /^Set the process of (\d+) Objekte to (cut|score|engrave|engrave in raster|print and cut)$/,
    (a, b) => `Prozess von ${a} Objekten auf ${PROCESSES[b]} setzen`,
  ],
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
  // The tools of the C1, vinyl, iron-on and the bleed of a print.
  [
    /^Run (.+) with the first tool of the C1$/,
    (a) => `${a} mit dem ersten Werkzeug des C1 bearbeiten`,
  ],
  [
    /^Run (.+) with the (.+) of the C1$/,
    (a, b) => `${a} mit ${b} des C1 bearbeiten`,
  ],
  [/^Make (.+) of no material ironed on$/, (a) => `${a} ohne Bügelmaterial`],
  [/^Make (.+) of heat transfer vinyl$/, (a) => `${a} aus Flexfolie`],
  [
    /^Make (.+) of transfer paper for light fabric$/,
    (a) => `${a} aus Transferpapier für helle Stoffe`,
  ],
  [
    /^Make (.+) of transfer paper for dark fabric$/,
    (a) => `${a} aus Transferpapier für dunkle Stoffe`,
  ],
  [
    // The count is German already.
    /^Cut (\d+) Objekt\(e\) in vinyl of (\d+) colour\(s\)$/,
    (a, b) => `${a} Objekt(e) in Folie in ${b} Farbe(n) schneiden`,
  ],
  [
    /^Let (\d+) picture\(s\) bleed$/,
    (a) => `${a} Bild(er) mit Beschnitt versehen`,
  ],
  [
    /^Add (\d+) iron-on template\(s\)$/,
    (a) => `${a} Bügelschablone(n) hinzufügen`,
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
  [/^Change the name to (.+)$/, (a) => `Den Namen in ${a} ändern`],
  [/^Change the (.+)$/, (a) => `${field(a)} ändern`],
  [/^Change (.+)$/, (a) => `${a} ändern`],
  [
    /^Rename the parameter (\S+) to (\S+)$/,
    (a, b) => `Parameter ${a} in ${b} umbenennen`,
  ],
  [/^Remove the parameter (.+)$/, (a) => `Parameter ${a} entfernen`],
  [
    /^Remove (\d+) subpath\(s\)$/,
    (a) => `${a} ${a === "1" ? "Teilpfad" : "Teilpfade"} entfernen`,
  ],
  [
    /^Remove the formula of the (.+)$/,
    (a) => `Formel von ${field(a)} entfernen`,
  ],
  [/^Remove the background of (.+)$/, (a) => `Hintergrund von ${a} entfernen`],
  [/^Draw (.+) as lines$/, (a) => `${a} als Strichzeichnung zeichnen`],
  [/^Cut out an object of (.+)$/, (a) => `Objekt aus ${a} freistellen`],
  [/^Write the text of (.+)$/, (a) => `Text von ${a} schreiben`],
  [/^Make (.+) sharper$/, (a) => `${a} scharf vergrößern`],
  [/^Remove (.+)$/, (a) => `${a} entfernen`],
  [/^Set the (.+) by a formula$/, (a) => `${field(a)} per Formel setzen`],
  [/^Set the artboard to (.+)$/, (a) => `Arbeitsfläche auf ${a} setzen`],
  [/^Set the tabs of (.+)$/, (a) => `Haltestege von ${a} setzen`],
  [
    /^Set (.+) to the standard values of (.+)$/,
    (a, b) => `${a} auf die Standardwerte von ${b} setzen`,
  ],
  [/^Set (.+) to (.+) of (.+)$/, (a, b, c) => `${a} auf ${b} von ${c} setzen`],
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
  [/^Put (.+) on (.+)$/, (a, b) => `${a} auf ${b} legen`],
  [/^Cut (.+) to (.+)$/, (a, b) => `${a} auf ${b} zuschneiden`],
  [/^Take variant ([ABC])$/, (a) => `Variante ${a} nehmen`],
  [/^Write (.+)$/, (a) => `${a} schreiben`],
  [/^Crop (.+)$/, (a) => `${a} zuschneiden`],
  [/^Back to (.+)$/, (a) => `Zurück zu ${a}`],
  [/^Restore (.+)$/, (a) => `${a} wiederherstellen`],
  [/^Engrave (.+) \((.+)\)$/, (a, b) => `${a} gravieren (${b})`],
  [
    /^Make the round and straight edges of (.+) path\(s\) exact$/,
    (a) => `Kreise und Geraden von ${a} Pfad(en) exakt machen`,
  ],
  [/^Mark the name (.+)$/, (a) => `Den Namen ${a} markieren`],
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
  [/^Clean up (.+)$/, (a) => `${a} bereinigen`],
  [/^Smooth (.+)$/, (a) => `${a} glätten`],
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

/** A number or numbers alone, such as 67.19 or 12.5 × 40, with the comma that German writes; anything else as it is. */
const germanNumber = (part: string) =>
  /^-?\d+(?:\.\d+)?(?: [×x] -?\d+(?:\.\d+)?)*$/.test(part)
    ? part.replaceAll(".", ",")
    : part;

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
      return german(...found.slice(1).map(germanNumber));
    }
  }
  return counted;
}
