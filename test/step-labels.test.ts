import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stepLabel } from "../src/renderer/step-labels.ts";

describe("the names of the steps in German", () => {
  it("says each step of the history in German, with its names and numbers", () => {
    const cases: [string, string][] = [
      ["Welcome", "Willkommen"],
      ["Change the font of the text", "Schrift ändern"],
      ["Run a text along a curve", "Text an eine Kurve setzen"],
      ["Move the layer Cut", "Ebene Cut verschieben"],
      ["Move 3 object(s) to Cut", "3 Objekt(e) nach Cut verschieben"],
      ["Move Title", "Title verschieben"],
      ["Rotate Title by 67.19°", "Title um 67.19° drehen"],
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
        "Set the process of Gravur to engrave",
        "Prozess von Gravur auf Gravieren setzen",
      ],
      [
        "Set the process of Raster to engrave in raster",
        "Prozess von Raster auf Rastergravur setzen",
      ],
      ["Set the process of Cut to none", "Prozess von Cut entfernen"],
      ["Set the process of Gravur", "Prozess von Gravur setzen"],
      ["Set the kerf of Cut to 0.1 mm", "Fuge von Cut auf 0.1 mm setzen"],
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
