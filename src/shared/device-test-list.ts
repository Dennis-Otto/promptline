/**
 * The tests of the user's devices, in the order in which the guide leads through them:
 * first those that only look, then those in which a device moves, last those that make
 * something of material, and within them the quick ones first. One sheet serves several:
 * the plywood of the X1 all of its photos and measurements, the parts that it cuts the
 * O1's prints, and one sheet of sticker paper the C1's fine-point blade. The tests of
 * the C1 go blade by blade, so that it is changed as seldom as may be. Each step is one
 * thing to do, in short sentences that are read while standing at the machine; {laser.…}
 * and the like name a text of the window, so that a button is called what it says.
 */
import type {
  DeviceTest,
  Said,
  TestBlade,
  TestDevice,
  TestRun,
  TestStep,
} from "./device-tests.ts";
import type { MessageKey } from "./i18n.ts";

/** A button of the sheet of the devices. */
const button = (
  device: TestDevice,
  action: string,
  label: MessageKey,
): TestRun => ({ kind: "device", device, action, label });
/** A command of the search. */
const command = (id: string, label: MessageKey): TestRun => ({
  kind: "command",
  id,
  label,
});
/** The job of one device alone, as the bar of the steps opens it. */
const job = (device: TestDevice): TestRun => ({
  kind: "job",
  device,
  label: "xtool.open",
});

const PHOTO = button("x1", "capture", "laser.capture");
const MEASURE = button("x1", "measure", "laser.measure");
const C1_SCAN = button("c1", "start-scan", "laser.startScan");
const C1_LAST = button("c1", "scan", "laser.scan");
const O1_SCAN = button("o1", "board-start-scan", "laser.startScan");
const TRACE = (device: "c1" | "o1") =>
  button(device, "board-trace", "laser.o1Trace");
const STUDIO = command("file:open-in-xtool", "xtool.open");

/** What the user watches while the O1 scans its board. */
const O1_SCANS: Said = {
  de: "Der O1 fährt in seine Ausgangsposition, misst und fährt mit dem Scanner über die Platte. Der Balken über der Zeichenfläche nennt jeden Schritt. Dann liegt der Scan unter der Zeichnung.",
  en: "The O1 goes home, measures and runs its scanner over the board. The bar above the canvas names each step. Then the scan lies under the drawing.",
};
/** The step that puts the plywood of the X1 on its bed. */
const PLYWOOD: TestStep = {
  say: {
    de: "Leg das Sperrholz mitten auf die Wabe. Leg nichts daneben, das höher ist. Schließ den Deckel.",
    en: "Lay the plywood in the middle of the honeycomb. Lay nothing higher beside it. Close the lid.",
  },
};
/** The step that takes the photo that the next one clicks into. */
const PHOTO_STEP: TestStep = {
  say: { de: "Nimm ein Foto auf.", en: "Take a photo." },
  run: PHOTO,
  look: {
    de: "Das Material liegt auf dem Foto unter der Zeichnung und ist umrandet.",
    en: "The material lies on the photo under the drawing, outlined.",
  },
};

/**
 * The test of a blade of the C1: the blade set in, the shapes of the test file cut, and
 * the cut looked at. A square, a circle and a star show the straight line, the curve and
 * the sharp corner, the words the finest detail.
 */
function bladeTest(
  blade: TestBlade,
  mark: DeviceTest["marks"][number],
  minutes: number,
  words: {
    readonly title: Said;
    readonly have: Said;
    readonly needs: Said;
    /** The step that sets the blade in and lays the material on the mat. */
    readonly lay: Said;
    readonly clean: Said;
    readonly wrong: Said;
  },
): DeviceTest {
  return {
    id: `c1-${blade}`,
    devices: ["c1"],
    stage: "make",
    title: words.title,
    what: {
      de: "Schneidet die Klinge sauber, mit den Werten, die Promptline in die Datei schreibt?",
      en: "Does the blade cut cleanly, with the values that Promptline writes into the file?",
    },
    needs: words.needs,
    minutes,
    design: `blade-${blade}`,
    marks: [mark],
    pass: words.clean,
    wrong: words.wrong,
    steps: [
      { say: words.have, have: true },
      { say: words.lay, does: "moves" },
      {
        say: {
          de: "Öffne die Testdatei in xTool Studio.",
          en: "Open the test file in xTool Studio.",
        },
        run: STUDIO,
        blade,
        look: {
          de: "xTool Studio zeigt die richtige Klinge und die Werte, die hier stehen.",
          en: "xTool Studio shows the right blade and the values that stand here.",
        },
      },
      {
        say: {
          de: "Starte den Job in xTool Studio. Warte, bis der C1 fertig ist.",
          en: "Start the job in xTool Studio. Wait until the C1 is done.",
        },
        does: "makes",
        look: {
          de: "Die Klinge läuft ohne Rucken. Das Material bleibt liegen und wellt sich nicht.",
          en: "The blade runs without jerks. The material stays put and doesn't buckle.",
        },
      },
      {
        say: {
          de: "Nimm die Matte heraus. Löse die Formen von der Matte.",
          en: "Take the mat out. Lift the shapes off the mat.",
        },
        look: words.clean,
      },
    ],
  };
}

export const DEVICE_TESTS: readonly DeviceTest[] = [
  // Only looking: nothing moves.
  {
    id: "x1-photo",
    devices: ["x1"],
    stage: "look",
    title: { de: "Foto vom Bett", en: "Photo of the bed" },
    what: {
      de: "Findet Promptline das Material auf dem Foto, und erkennt es Klemmen?",
      en: "Does Promptline find the material on the photo, and does it tell clamps from it?",
    },
    needs: {
      de: "Ein Stück Sperrholz, 3 mm dick. Zwei helle Klemmen oder Magnete.",
      en: "A piece of plywood, 3 mm thick. Two light clamps or magnets.",
    },
    minutes: 4,
    design: "x1",
    marks: [],
    pass: {
      de: "Die Linie läuft auf etwa 1 mm genau um das Sperrholz. Beide Klemmen sind orange umrandet.",
      en: "The line runs round the plywood within about 1 mm. Both clamps are outlined in orange.",
    },
    wrong: {
      de: "Die Wabe oder der Rahmen ist umrandet. Das Sperrholz fehlt. Eine Klemme zählt als Holz.",
      en: "The honeycomb or the frame is outlined. The plywood is missing. A clamp counts as wood.",
    },
    steps: [
      {
        say: {
          de: "Leg das Sperrholz auf die Wabe. Setz zwei Klemmen an seinen Rand. Schließ den Deckel.",
          en: "Lay the plywood on the honeycomb. Set two clamps on its edge. Close the lid.",
        },
      },
      {
        say: { de: "Nimm ein Foto auf.", en: "Take a photo." },
        run: PHOTO,
        look: {
          de: "Das Foto liegt unter der Zeichnung. Eine Linie läuft genau um das Sperrholz. Beide Klemmen sind orange umrandet.",
          en: "The photo lies under the drawing. A line runs exactly round the plywood. Both clamps are outlined in orange.",
        },
      },
      {
        say: { de: "Halte die Klemmen frei.", en: "Keep the clamps free." },
        run: button("x1", "keep-holders", "laser.keepHolders"),
        look: {
          de: "Auf jeder Klemme liegt jetzt eine Fläche, etwas größer als die Klemme.",
          en: "An area lies on each clamp now, a little larger than the clamp.",
        },
      },
    ],
  },
  {
    id: "x1-live",
    devices: ["x1"],
    stage: "look",
    title: { de: "Livebild", en: "Live video" },
    what: {
      de: "Kommt das Video des X1 flüssig an, und liegt es an der richtigen Stelle?",
      en: "Does the video of the X1 come smoothly, and does it lie in the right place?",
    },
    needs: {
      de: "Das Sperrholz. Eine Uhr mit Sekundenzeiger oder ein Handy mit laufender Stoppuhr.",
      en: "The plywood. A clock with a second hand, or a phone with a running stopwatch.",
    },
    minutes: 5,
    design: "x1",
    marks: ["x1-live"],
    pass: {
      de: "Das Video ist höchstens eine Sekunde hinterher. Das Sperrholz liegt im Video dort, wo es auf dem Foto liegt, auf 2 mm genau.",
      en: "The video is at most a second behind. The plywood lies in the video where it lies on the photo, within 2 mm.",
    },
    wrong: {
      de: "Das Video zeigt schon Home Assistant oder xTool Studio: Der X1 schickt es nur an einen. Schließ es dort.",
      en: "Home Assistant or xTool Studio shows the video already: the X1 sends it to one only. Close it there.",
    },
    steps: [
      {
        say: {
          de: "Leg das Sperrholz auf die Wabe. Leg die laufende Uhr darauf. Schließ den Deckel.",
          en: "Lay the plywood on the honeycomb. Lay the running clock on it. Close the lid.",
        },
      },
      {
        say: {
          de: "Schalte das Livebild ein.",
          en: "Switch the live video on.",
        },
        run: command("live-view", "live.toggle"),
        look: {
          de: "Nach wenigen Sekunden liegt das Video unter der Zeichnung. Die Uhr läuft darin flüssig, höchstens eine Sekunde hinterher.",
          en: "After a few seconds the video lies under the drawing. The clock runs smoothly in it, at most a second behind.",
        },
      },
      {
        say: {
          de: "Klick im kleinen Balken des Videos auf „{live.near}“, dann wieder auf „{live.far}“.",
          en: "In the small bar of the video, click “{live.near}”, then “{live.far}” again.",
        },
        look: {
          de: "Das Bild wechselt die Kamera und kommt jedes Mal wieder.",
          en: "The picture changes the camera and comes back each time.",
        },
      },
      {
        say: {
          de: "Merk dir, wo eine Ecke des Sperrholzes im Video liegt. Nimm dann ein Foto auf.",
          en: "Note where a corner of the plywood lies in the video. Then take a photo.",
        },
        run: PHOTO,
        look: {
          de: "Die Ecke liegt auf dem Foto an derselben Stelle, auf 2 mm genau.",
          en: "The corner lies in the same place on the photo, within 2 mm.",
        },
      },
    ],
  },
  {
    id: "c1-last-scan",
    devices: ["c1"],
    stage: "look",
    title: { de: "Letzter Scan des C1", en: "Last scan of the C1" },
    what: {
      de: "Holt Promptline den Scan, den der C1 noch hat, und liegt er richtig?",
      en: "Does Promptline fetch the scan that the C1 still has, and does it lie right?",
    },
    needs: {
      de: "Nichts, wenn der C1 schon einmal gescannt hat. xTool Studio zum Vergleichen.",
      en: "Nothing, where the C1 has scanned before. xTool Studio to compare.",
    },
    minutes: 3,
    design: "c1",
    marks: [],
    pass: {
      de: "Das Material liegt in Promptline und in xTool Studio an derselben Stelle, auf 0,5 mm genau.",
      en: "The material lies in the same place in Promptline and in xTool Studio, within 0.5 mm.",
    },
    wrong: {
      de: "Der C1 hat keinen Scan mehr: Überspring den Test und komm nach „Matte scannen“ zurück.",
      en: "The C1 has no scan any more: skip the test and come back after “Scan the mat”.",
    },
    steps: [
      {
        say: { de: "Hol den letzten Scan.", en: "Fetch the last scan." },
        run: C1_LAST,
        look: {
          de: "Der Scan liegt unter der Zeichnung. Das Material darauf ist umrandet.",
          en: "The scan lies under the drawing. The material on it is outlined.",
        },
      },
      {
        say: {
          de: "Öffne den C1 in xTool Studio. Such dort denselben Scan.",
          en: "Open the C1 in xTool Studio. Find the same scan there.",
        },
        look: {
          de: "Das Material hat in beiden denselben Abstand zur Ecke oben links, auf 0,5 mm genau.",
          en: "The material is as far from the top left corner in both, within 0.5 mm.",
        },
      },
    ],
  },
  {
    id: "c1-outline",
    devices: ["c1"],
    stage: "look",
    title: {
      de: "Kontur eines Rohlings im Scan des C1",
      en: "Outline of a blank on the scan of the C1",
    },
    what: {
      de: "Folgt die Kontur im Scan genau der Kante?",
      en: "Does the outline on the scan follow the edge exactly?",
    },
    needs: {
      de: "Den Scan aus dem Test davor, mit einer Karte darauf.",
      en: "The scan of the test before, with a card on it.",
    },
    minutes: 2,
    design: "c1",
    marks: ["c1-outline"],
    pass: {
      de: "Die grüne Linie liegt rundum auf der Kante, auf 0,2 mm genau.",
      en: "The green line lies on the edge all round, within 0.2 mm.",
    },
    wrong: {
      de: "Die Linie springt auf einen Schatten oder auf die Matte.",
      en: "The line jumps to a shadow or to the mat.",
    },
    steps: [
      {
        say: { de: "Hol den letzten Scan.", en: "Fetch the last scan." },
        run: C1_LAST,
        look: {
          de: "Der Scan mit der Karte liegt unter der Zeichnung.",
          en: "The scan with the card lies under the drawing.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Klick dann im Scan mitten auf die Karte.",
          en: "Press the button. Then click the middle of the card on the scan.",
        },
        run: TRACE("c1"),
        look: {
          de: "Eine grüne Linie läuft um die Karte. Zoom mit dem Mausrad auf eine Ecke: Die Linie liegt genau auf der Kante.",
          en: "A green line runs round the card. Zoom to a corner with the wheel: the line lies exactly on the edge.",
        },
      },
    ],
  },
  {
    id: "o1-board",
    devices: ["o1"],
    stage: "look",
    title: { de: "Platte im O1", en: "The board in the O1" },
    what: {
      de: "Erkennt Promptline, welche Platte im O1 liegt?",
      en: "Does Promptline tell which board lies in the O1?",
    },
    needs: {
      de: "Die kleine und die große Platte des O1.",
      en: "The small and the large board of the O1.",
    },
    minutes: 2,
    design: "o1",
    marks: [],
    pass: {
      de: "Promptline nennt jedes Mal die richtige Platte.",
      en: "Promptline names the right board each time.",
    },
    wrong: {
      de: "Promptline nennt die andere Platte oder kennt keine.",
      en: "Promptline names the other board or knows none.",
    },
    steps: [
      {
        say: {
          de: "Leg die große Platte in den O1. Schließ den Deckel.",
          en: "Lay the large board into the O1. Close the lid.",
        },
      },
      {
        say: { de: "Lies die Platte.", en: "Read the board." },
        run: button("o1", "board", "laser.o1Board"),
        look: {
          de: "Promptline sagt: große Platte. Die Arbeitsfläche ist 330 × 420 mm groß.",
          en: "Promptline says: large board. The artboard is 330 × 420 mm.",
        },
      },
      {
        say: {
          de: "Tausch sie gegen die kleine Platte. Schließ den Deckel.",
          en: "Swap it for the small board. Close the lid.",
        },
      },
      {
        say: {
          de: "Lies die Platte noch einmal.",
          en: "Read the board again.",
        },
        run: button("o1", "board", "laser.o1Board"),
        look: {
          de: "Promptline sagt: kleine Platte. Die Arbeitsfläche ist 330 × 122 mm groß.",
          en: "Promptline says: small board. The artboard is 330 × 122 mm.",
        },
      },
    ],
  },

  // The device moves; nothing is cut or printed.
  {
    id: "x1-height",
    devices: ["x1"],
    stage: "move",
    title: { de: "Höhe messen", en: "Measure the height" },
    what: {
      de: "Misst der rote Punkt dieselbe Höhe wie xTool Studio?",
      en: "Does the red dot measure the same height as xTool Studio?",
    },
    needs: {
      de: "Das Sperrholz, 3 mm. xTool Studio zum Vergleichen.",
      en: "The plywood, 3 mm. xTool Studio to compare.",
    },
    minutes: 6,
    design: "x1",
    marks: ["x1-height"],
    pass: {
      de: "Promptline und xTool Studio messen dieselbe Höhe, auf 0,5 mm genau. Vier Punkte liegen weniger als 1 mm auseinander.",
      en: "Promptline and xTool Studio measure the same height, within 0.5 mm. Four points lie less than 1 mm apart.",
    },
    wrong: {
      de: "Der Kopf bleibt stehen. Das Bett bleibt oben. Die Höhe weicht ab. Stößt etwas an, drück sofort Stopp am X1.",
      en: "The head stops on its way. The bed stays up. The height is off. If anything hits, press stop on the X1 at once.",
    },
    steps: [
      PLYWOOD,
      PHOTO_STEP,
      {
        say: {
          de: "Drück den Knopf. Klick mitten auf das Sperrholz. Erlaube die Messung im Fenster.",
          en: "Press the button. Click the middle of the plywood. Allow the measurement in the window.",
        },
        run: MEASURE,
        does: "moves",
        look: {
          de: "Der Kopf fährt hin, misst und fährt zurück. Promptline nennt eine Höhe, etwa 49 mm.",
          en: "The head goes there, measures and goes back. Promptline names a height, about 49 mm.",
        },
      },
      {
        say: {
          de: "Miss dieselbe Stelle in xTool Studio.",
          en: "Measure the same spot in xTool Studio.",
        },
        does: "moves",
        look: {
          de: "xTool Studio zeigt dieselbe Höhe, auf 0,5 mm genau.",
          en: "xTool Studio shows the same height, within 0.5 mm.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Klick vier Stellen nahe den Ecken an. Klick auf „{laser.measurePickGo}“ und erlaube es.",
          en: "Press the button. Click four spots near the corners. Click “{laser.measurePickGo}” and allow it.",
        },
        run: button("x1", "measure-points", "laser.measurePoints"),
        does: "moves",
        look: {
          de: "Der Kopf fährt zu allen vier Stellen. Die Höhen liegen weniger als 1 mm auseinander.",
          en: "The head goes to all four spots. The heights lie less than 1 mm apart.",
        },
      },
    ],
  },
  {
    id: "x1-low",
    devices: ["x1"],
    stage: "move",
    title: {
      de: "Flaches Material und offener Deckel",
      en: "Low material and an open lid",
    },
    what: {
      de: "Hebt sich das Bett für flaches Material, und lehnt der X1 ab, was nicht geht?",
      en: "Does the bed rise for low material, and does the X1 refuse what can't be done?",
    },
    needs: {
      de: "Eine Karte, etwa 1 mm dick.",
      en: "A card, about 1 mm thick.",
    },
    minutes: 5,
    design: "x1",
    marks: ["x1-height"],
    pass: {
      de: "Das Bett hebt sich und senkt sich wieder. Mit offenem Deckel bewegt sich nichts.",
      en: "The bed rises and goes down again. With the lid open, nothing moves.",
    },
    wrong: {
      de: "Das Bett bleibt oben: Miss noch einmal, das senkt es ab. Der Kopf fährt mit offenem Deckel: Drück Stopp am X1.",
      en: "The bed stays up: measure again, which lowers it. The head moves with the lid open: press stop on the X1.",
    },
    steps: [
      {
        say: {
          de: "Leg nur die Karte flach auf die Wabe. Schließ den Deckel.",
          en: "Lay only the card flat on the honeycomb. Close the lid.",
        },
      },
      PHOTO_STEP,
      {
        say: {
          de: "Drück den Knopf. Klick mitten auf die Karte. Erlaube die Messung.",
          en: "Press the button. Click the middle of the card. Allow the measurement.",
        },
        run: MEASURE,
        does: "moves",
        look: {
          de: "Das Bett hebt sich, der Punkt misst, das Bett senkt sich wieder. Promptline nennt eine Höhe.",
          en: "The bed rises, the dot measures, the bed goes down again. Promptline names a height.",
        },
      },
      {
        say: {
          de: "Öffne den Deckel. Drück den Knopf, klick auf die Karte und erlaube die Messung.",
          en: "Open the lid. Press the button, click the card and allow the measurement.",
        },
        run: MEASURE,
        does: "refuses",
        look: {
          de: "Promptline sagt, dass der Deckel offen ist. Nichts bewegt sich.",
          en: "Promptline says that the lid is open. Nothing moves.",
        },
      },
      {
        say: {
          de: "Schließ den Deckel. Drück den Knopf, klick ganz unten rechts in die Ecke des Betts und erlaube es.",
          en: "Close the lid. Press the button, click the very bottom right corner of the bed and allow it.",
        },
        run: MEASURE,
        does: "refuses",
        look: {
          de: "Promptline sagt, dass der rote Punkt dort nicht hinkommt. Nichts bewegt sich.",
          en: "Promptline says that the red dot doesn't reach there. Nothing moves.",
        },
      },
    ],
  },
  {
    id: "x1-photo-height",
    devices: ["x1"],
    stage: "move",
    title: { de: "Foto mit Höhe", en: "Photo with height" },
    what: {
      de: "Kommen Foto und Höhe in einem Zug, und liegt das Foto danach richtig?",
      en: "Do the photo and the height come in one go, and does the photo lie right after it?",
    },
    needs: { de: "Das Sperrholz, 3 mm.", en: "The plywood, 3 mm." },
    minutes: 4,
    design: "x1",
    marks: ["x1-photo-height"],
    pass: {
      de: "Ein Foto, eine Frage, eine Messung. Im Verlauf steht dafür nur ein Schritt.",
      en: "One photo, one question, one measurement. The history has one step for it.",
    },
    wrong: {
      de: "Der Punkt misst neben dem Sperrholz. Es kommt keine Frage. Das Foto bleibt schief liegen.",
      en: "The dot measures beside the plywood. No question comes. The photo stays askew.",
    },
    steps: [
      PLYWOOD,
      {
        say: {
          de: "Drück den Knopf. Erlaube die Messung im Fenster.",
          en: "Press the button. Allow the measurement in the window.",
        },
        run: button("x1", "capture-measured", "laser.captureMeasured"),
        does: "moves",
        look: {
          de: "Zuerst kommt das Foto. Dann misst der Punkt mitten auf dem Sperrholz. Promptline nennt die Höhe.",
          en: "First the photo comes. Then the dot measures the middle of the plywood. Promptline names the height.",
        },
      },
      {
        say: { de: "Schau in den Verlauf.", en: "Look into the history." },
        run: command("panel:history", "palette.panel.history"),
        look: {
          de: "Oben steht ein einziger Schritt für Foto und Höhe.",
          en: "One step for the photo and the height stands on top.",
        },
      },
    ],
  },
  {
    id: "x1-detail",
    devices: ["x1"],
    stage: "move",
    title: { de: "Detailfoto", en: "Detail photo" },
    what: {
      de: "Setzt Promptline die Fotos der Nahkamera ohne Versatz zusammen?",
      en: "Does Promptline join the photos of the close camera without a step?",
    },
    needs: {
      de: "Das Sperrholz, am besten mit deutlicher Maserung oder bedruckt.",
      en: "The plywood, best with a clear grain or a print.",
    },
    minutes: 6,
    design: "x1",
    marks: ["x1-detail"],
    pass: {
      de: "Ein scharfes Foto vom ganzen Sperrholz. An den Nähten springt nichts um mehr als 0,5 mm.",
      en: "A sharp photo of the whole plywood. Nothing jumps by more than 0.5 mm at the seams.",
    },
    wrong: {
      de: "An den Nähten ist alles doppelt. Der Kopf fährt nach dem Abbrechen nicht zurück. Das Licht bleibt an.",
      en: "Everything shows twice at the seams. The head doesn't go back after a cancel. The light stays on.",
    },
    steps: [
      PLYWOOD,
      PHOTO_STEP,
      {
        say: {
          de: "Drück den Knopf. Lies im Fenster, wie viele Fotos es werden. Erlaube es.",
          en: "Press the button. Read in the window how many photos it takes. Allow it.",
        },
        run: button("x1", "capture-mosaic", "laser.captureMosaic"),
        does: "moves",
        look: {
          de: "Der Kopf fährt in Reihen über das Sperrholz. Die Fotos erscheinen eins nach dem anderen. Am Ende fährt der Kopf zurück.",
          en: "The head goes over the plywood in rows. The photos appear one after the other. At the end the head goes back.",
        },
      },
      {
        say: {
          de: "Zoom mit dem Mausrad auf die Maserung zwischen zwei Fotos.",
          en: "Zoom with the wheel to the grain between two photos.",
        },
        look: {
          de: "Die Maserung läuft ohne Sprung weiter, auf 0,5 mm genau.",
          en: "The grain runs on without a jump, within 0.5 mm.",
        },
      },
      {
        say: {
          de: "Starte es noch einmal und erlaube es. Drück nach dem zweiten Foto die Taste Esc.",
          en: "Start it once more and allow it. Press Esc after the second photo.",
        },
        run: button("x1", "capture-mosaic", "laser.captureMosaic"),
        does: "moves",
        look: {
          de: "Der Kopf hört nach dem laufenden Foto auf und fährt zurück. Das Licht geht aus. Das alte Foto bleibt.",
          en: "The head stops after the photo of the moment and goes back. The light goes off. The old photo stays.",
        },
      },
    ],
  },
  {
    id: "c1-scan",
    devices: ["c1"],
    stage: "move",
    title: { de: "Matte scannen", en: "Scan the mat" },
    what: {
      de: "Startet Promptline einen Scan am C1, und liegt er richtig?",
      en: "Does Promptline start a scan on the C1, and does it lie right?",
    },
    needs: {
      de: "Die Matte, 12 Zoll. Eine Karte, zum Beispiel eine Postkarte.",
      en: "The mat, 12 inches. A card, such as a postcard.",
    },
    minutes: 6,
    design: "c1",
    marks: ["c1-scan"],
    pass: {
      de: "Die Karte liegt im Scan dort, wo sie auf der Matte liegt, auf 0,5 mm genau.",
      en: "The card lies on the scan where it lies on the mat, within 0.5 mm.",
    },
    wrong: {
      de: "Der C1 zieht die Matte schief ein. Der Scan kommt nicht an. Die Karte ist verschoben.",
      en: "The C1 pulls the mat in askew. The scan doesn't arrive. The card is shifted.",
    },
    steps: [
      {
        say: {
          de: "Nimm die Matte aus dem C1. Drück den Knopf.",
          en: "Take the mat out of the C1. Press the button.",
        },
        run: C1_SCAN,
        does: "refuses",
        look: {
          de: "Promptline sagt, dass keine Matte eingelegt ist. Nichts bewegt sich.",
          en: "Promptline says that no mat is loaded. Nothing moves.",
        },
      },
      {
        say: {
          de: "Kleb die Karte schräg auf die Matte. Leg die Matte in den C1 ein.",
          en: "Stick the card onto the mat askew. Load the mat into the C1.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan im Fenster.",
          en: "Press the button. Allow the scan in the window.",
        },
        run: C1_SCAN,
        does: "moves",
        look: {
          de: "Der C1 zieht die Matte durch. Der Balken über der Zeichenfläche nennt jeden Schritt. Dann liegt der Scan unter der Zeichnung.",
          en: "The C1 pulls the mat through. The bar above the canvas names each step. Then the scan lies under the drawing.",
        },
      },
      {
        say: {
          de: "Miss mit dem Lineal: Wie weit ist eine Ecke der Karte vom Raster links und oben? Vergleich es mit dem Scan.",
          en: "Measure with a ruler: how far is a corner of the card from the grid on the left and at the top? Compare it with the scan.",
        },
        look: {
          de: "Beide Abstände stimmen, auf 0,5 mm genau. Die Karte ist umrandet.",
          en: "Both distances match, within 0.5 mm. The card is outlined.",
        },
      },
      {
        say: {
          de: "Schalte den C1 aus und wieder ein. Warte, bis er bereit ist. Hol dann den letzten Scan.",
          en: "Switch the C1 off and on again. Wait until it is ready. Then fetch the last scan.",
        },
        run: C1_LAST,
        does: "moves",
        look: {
          de: "Derselbe Scan kommt wieder. Oder Promptline sagt, dass es keinen mehr gibt: Auch das ist richtig.",
          en: "The same scan comes back. Or Promptline says that there is none any more: that is right as well.",
        },
      },
    ],
  },
  {
    id: "o1-scan",
    devices: ["o1"],
    stage: "move",
    title: { de: "Kleine Platte scannen", en: "Scan the small board" },
    what: {
      de: "Startet Promptline einen Scan am O1, und liegt er richtig?",
      en: "Does Promptline start a scan on the O1, and does it lie right?",
    },
    needs: {
      de: "Die kleine Platte des O1. Eine Karte, zum Beispiel eine Postkarte.",
      en: "The small board of the O1. A card, such as a postcard.",
    },
    minutes: 5,
    design: "o1",
    marks: ["o1-scan"],
    pass: {
      de: "Die Karte liegt im Scan dort, wo sie auf der Platte liegt, auf 0,5 mm genau.",
      en: "The card lies on the scan where it lies on the board, within 0.5 mm.",
    },
    wrong: {
      de: "Der O1 kommt nicht in seine Ausgangsposition: Prüf Deckel und Türen, und ob die Platte flach liegt. Der Scan ist zu dunkel oder verschoben.",
      en: "The O1 doesn't go home: check the lid and the doors, and that the board lies flat. The scan is too dark or shifted.",
    },
    steps: [
      {
        say: {
          de: "Leg die kleine Platte ein. Leg die Karte schräg darauf. Lass den Deckel offen. Drück den Knopf.",
          en: "Put the small board in. Lay the card on it askew. Leave the lid open. Press the button.",
        },
        run: O1_SCAN,
        does: "refuses",
        look: {
          de: "Promptline sagt, dass der Deckel offen ist. Nichts bewegt sich.",
          en: "Promptline says that the lid is open. Nothing moves.",
        },
      },
      {
        say: {
          de: "Schließ den Deckel. Drück den Knopf. Erlaube den Scan im Fenster.",
          en: "Close the lid. Press the button. Allow the scan in the window.",
        },
        run: O1_SCAN,
        does: "moves",
        look: O1_SCANS,
      },
      {
        say: {
          de: "Miss mit dem Lineal: Wie weit ist eine Ecke der Karte vom linken und vom oberen Rand der Platte? Vergleich es mit dem Scan.",
          en: "Measure with a ruler: how far is a corner of the card from the left and the top edge of the board? Compare it with the scan.",
        },
        look: {
          de: "Beide Abstände stimmen, auf 0,5 mm genau. Der Scan ist so hell wie in xTool Studio.",
          en: "Both distances match, within 0.5 mm. The scan is as bright as in xTool Studio.",
        },
      },
    ],
  },
  {
    id: "o1-scan-large",
    devices: ["o1"],
    stage: "move",
    title: { de: "Große Platte scannen", en: "Scan the large board" },
    what: {
      de: "Setzt Promptline die zwei Streifen der großen Platte richtig zusammen?",
      en: "Does Promptline join the two strips of the large board right?",
    },
    needs: {
      de: "Die große Platte des O1. Eine lange Karte oder ein Lineal.",
      en: "The large board of the O1. A long card or a ruler.",
    },
    minutes: 6,
    design: "o1",
    marks: ["o1-scan"],
    pass: {
      de: "Gerade Kanten laufen über die Naht ohne Stufe weiter. xTool Studio zeigt dasselbe Bild.",
      en: "Straight edges run on over the seam without a step. xTool Studio shows the same picture.",
    },
    wrong: {
      de: "In der Mitte hat die Kante eine Stufe. Ein Streifen ist heller als der andere.",
      en: "The edge has a step in the middle. One strip is brighter than the other.",
    },
    steps: [
      {
        say: {
          de: "Leg die große Platte ein. Leg die lange Karte längs über die Mitte, etwa 21 cm vom oberen Rand. Schließ den Deckel.",
          en: "Put the large board in. Lay the long card lengthwise over the middle, about 21 cm from the top edge. Close the lid.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan. Er dauert etwa zwei Minuten.",
          en: "Press the button. Allow the scan. It takes about two minutes.",
        },
        run: O1_SCAN,
        does: "moves",
        look: O1_SCANS,
      },
      {
        say: {
          de: "Zoom mit dem Mausrad auf die Mitte der Karte.",
          en: "Zoom with the wheel to the middle of the card.",
        },
        look: {
          de: "Die Kante läuft gerade weiter, ohne Stufe über 0,5 mm.",
          en: "The edge runs straight on, without a step of more than 0.5 mm.",
        },
      },
      {
        say: {
          de: "Zeig die Platte jetzt in xTool Studio an.",
          en: "Now show the board in xTool Studio.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Hol den Scan von xTool Studio.",
          en: "Fetch the scan of xTool Studio.",
        },
        run: button("o1", "board-scan", "laser.o1Scan"),
        look: {
          de: "Die Karte bleibt an derselben Stelle, auf 0,5 mm genau.",
          en: "The card stays in the same place, within 0.5 mm.",
        },
      },
    ],
  },
  {
    id: "o1-outline",
    devices: ["o1"],
    stage: "move",
    title: {
      de: "Kontur eines Rohlings im Scan des O1",
      en: "Outline of a blank on the scan of the O1",
    },
    what: {
      de: "Folgt die Kontur genau der Kante, auch bei klarem Acryl?",
      en: "Does the outline follow the edge exactly, clear acrylic too?",
    },
    needs: {
      de: "Ein Untersetzer oder Anhänger. Wenn du hast: ein Stück klares Acryl.",
      en: "A coaster or a tag. If you have it: a piece of clear acrylic.",
    },
    minutes: 5,
    design: "o1",
    marks: ["o1-trace"],
    pass: {
      de: "Die Linie liegt rundum auf der Kante. Promptline nennt im Mittel weniger als 0,1 mm Abstand.",
      en: "The line lies on the edge all round. Promptline names less than 0.1 mm on average.",
    },
    wrong: {
      de: "Die Linie folgt dem Schatten statt der Kante. Klares Acryl wird nicht gefunden.",
      en: "The line follows the shadow, not the edge. Clear acrylic isn't found.",
    },
    steps: [
      {
        say: {
          de: "Leg die Rohlinge mit Abstand auf die Platte. Schließ den Deckel.",
          en: "Lay the blanks on the board, apart from each other. Close the lid.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan.",
          en: "Press the button. Allow the scan.",
        },
        run: O1_SCAN,
        does: "moves",
        look: {
          de: "Promptline zählt so viele Stücke, wie auf der Platte liegen. Jedes ist umrandet.",
          en: "Promptline counts as many pieces as lie on the board. Each is outlined.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Klick dann mitten auf einen Rohling.",
          en: "Press the button. Then click the middle of a blank.",
        },
        run: TRACE("o1"),
        look: {
          de: "Eine grüne Linie läuft um den Rohling. Zoom auf die Kante: Die Linie liegt genau darauf.",
          en: "A green line runs round the blank. Zoom to the edge: the line lies exactly on it.",
        },
      },
    ],
  },

  // Something is made: the user starts each job, in xTool Studio or at the machine.
  {
    id: "x1-on-material",
    devices: ["x1"],
    stage: "make",
    title: { de: "Aufs Material legen", en: "Place on material" },
    what: {
      de: "Kommt ein Design in einem Zug aufs Material, und lasert der X1 es genau dort?",
      en: "Does a design come onto the material in one go, and does the X1 mark it right there?",
    },
    needs: {
      de: "Das Sperrholz, 3 mm, und ein kleineres Reststück. Ein Lineal.",
      en: "The plywood, 3 mm, and a smaller offcut. A ruler.",
    },
    minutes: 10,
    design: "label",
    marks: ["x1-on-material"],
    pass: {
      de: "Das Kreuz sitzt mitten auf dem größeren Stück, auf 1 mm genau.",
      en: "The cross sits in the middle of the larger piece, within 1 mm.",
    },
    wrong: {
      de: "Das Design liegt auf dem kleinen Stück. In xTool Studio liegt es woanders als in Promptline.",
      en: "The design lies on the small piece. It lies elsewhere in xTool Studio than in Promptline.",
    },
    steps: [
      {
        say: {
          de: "Leg beide Stücke auf die Wabe, das größere schräg. Lass Platz dazwischen. Schließ den Deckel.",
          en: "Lay both pieces on the honeycomb, the larger one askew. Leave room between them. Close the lid.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube die Messung im Fenster.",
          en: "Press the button. Allow the measurement in the window.",
        },
        run: button("x1", "on-material", "laser.onMaterial"),
        does: "moves",
        look: {
          de: "Das Kreuz liegt mitten auf dem größeren Stück, gedreht wie das Stück. xTool Studio geht auf.",
          en: "The cross lies in the middle of the larger piece, turned as the piece lies. xTool Studio opens.",
        },
      },
      {
        say: {
          de: "Nimm in xTool Studio ein Foto vom Bett auf.",
          en: "Take a photo of the bed in xTool Studio.",
        },
        look: {
          de: "Das Kreuz liegt auch dort mitten auf dem größeren Stück.",
          en: "The cross lies in the middle of the larger piece there as well.",
        },
      },
      {
        say: {
          de: "Starte den Job in xTool Studio. Der X1 ritzt nur dünne Linien.",
          en: "Start the job in xTool Studio. The X1 scores thin lines only.",
        },
        does: "makes",
        look: {
          de: "Miss mit dem Lineal: Das Kreuz sitzt in der Mitte des Stücks, auf 1 mm genau.",
          en: "Measure with the ruler: the cross sits in the middle of the piece, within 1 mm.",
        },
      },
    ],
  },
  {
    id: "x1-cross",
    devices: ["x1"],
    stage: "make",
    title: { de: "Kamera ausrichten", en: "Align the camera" },
    what: {
      de: "Findet die Kamera die geritzten Kreuze und stellt sich danach genau ein?",
      en: "Does the camera find the scored crosses and set itself by them?",
    },
    needs: {
      de: "Fünf Stücke Karton, etwa 1 mm dick und so groß wie eine Postkarte.",
      en: "Five pieces of card, about 1 mm thick and as large as a postcard.",
    },
    minutes: 12,
    design: "cross",
    marks: [],
    pass: {
      de: "Promptline findet 5 von 5 Kreuzen. Danach liegen sie auf dem Foto genau unter den gezeichneten.",
      en: "Promptline finds 5 of 5 crosses. After that they lie on the photo right under the drawn ones.",
    },
    wrong: {
      de: "Promptline findet zu wenige: Die Linien sind zu blass, oder der Karton hat sich bewegt.",
      en: "Promptline finds too few: the lines are too faint, or the card has moved.",
    },
    steps: [
      {
        say: {
          de: "Nimm ein Foto auf. Es zeigt, wo die fünf Kreuze liegen.",
          en: "Take a photo. It shows where the five crosses lie.",
        },
        run: PHOTO,
      },
      {
        say: {
          de: "Leg unter jedes Kreuz ein Stück Karton. Schließ den Deckel. Nimm noch ein Foto auf.",
          en: "Lay a piece of card under each cross. Close the lid. Take another photo.",
        },
        run: PHOTO,
        look: {
          de: "Jedes Kreuz liegt mitten auf einem Karton.",
          en: "Each cross lies in the middle of a card.",
        },
      },
      {
        say: {
          de: "Öffne die Kreuze in xTool Studio. Verschieb dort nichts.",
          en: "Open the crosses in xTool Studio. Move nothing there.",
        },
        run: STUDIO,
      },
      {
        say: {
          de: "Starte den Job in xTool Studio. Lass den Karton danach liegen.",
          en: "Start the job in xTool Studio. Leave the card where it is afterwards.",
        },
        does: "makes",
        look: {
          de: "Auf jedem Karton ist ein Kreuz geritzt, gut zu sehen.",
          en: "A cross is scored on each card, clearly visible.",
        },
      },
      {
        say: { de: "Richte die Kamera aus.", en: "Align the camera." },
        run: button("x1", "align", "laser.align"),
        look: {
          de: "Promptline sagt: 5 von 5 Kreuzen gefunden.",
          en: "Promptline says: 5 of 5 crosses found.",
        },
      },
      {
        say: { de: "Nimm noch ein Foto auf.", en: "Take one more photo." },
        run: PHOTO,
        look: {
          de: "Die geritzten Kreuze liegen genau unter den gezeichneten, auf 0,5 mm genau.",
          en: "The scored crosses lie right under the drawn ones, within 0.5 mm.",
        },
      },
    ],
  },
  {
    id: "o1-parts",
    devices: ["o1", "x1"],
    stage: "make",
    title: {
      de: "Auf geschnittene Teile drucken",
      en: "Print onto cut parts",
    },
    what: {
      de: "Erkennt Promptline die Teile, die der X1 geschnitten hat, und druckt der O1 genau darauf?",
      en: "Does Promptline tell the parts that the X1 cut, and does the O1 print right on them?",
    },
    needs: {
      de: "Sperrholz, 3 mm, etwa 22 × 11 cm. Die kleine Platte des O1. Die Anhänger daraus nimmst du auch für die nächsten Tests.",
      en: "Plywood, 3 mm, about 22 × 11 cm. The small board of the O1. The tags of it serve the next tests too.",
    },
    minutes: 25,
    design: "parts",
    marks: ["o1-parts"],
    pass: {
      de: "Jedes Teil trägt seinen eigenen Druck, auf 0,3 mm genau. Das umgedrehte Teil bleibt leer.",
      en: "Each part bears its own print, within 0.3 mm. The part turned over stays blank.",
    },
    wrong: {
      de: "Ein Teil bekommt den Druck eines anderen. Ein Teil wird nicht gefunden: Leg es weiter weg von den anderen.",
      en: "A part gets the print of another. A part isn't found: lay it farther from the others.",
    },
    steps: [
      {
        say: {
          de: "Leg das Sperrholz oben links in den X1. Schließ den Deckel.",
          en: "Lay the plywood into the top left of the X1. Close the lid.",
        },
      },
      {
        say: {
          de: "Öffne den Schnitt in xTool Studio. Fragt Promptline nach, klick auf „{steps.anyway}“: Hier wird erst geschnitten und dann gedruckt.",
          en: "Open the cut in xTool Studio. If Promptline asks, click “{steps.anyway}”: here the cut comes first, then the print.",
        },
        run: job("x1"),
        look: {
          de: "xTool Studio zeigt drei verschiedene Formen und drei gleiche Anhänger.",
          en: "xTool Studio shows three different shapes and three tags alike.",
        },
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        device: "x1",
        look: {
          de: "Alle sechs Teile fallen heraus.",
          en: "All six parts fall out.",
        },
      },
      {
        say: {
          de: "Leg die drei verschiedenen Formen auf die kleine Platte, beliebig gedreht. Dreh eine um. Schließ den Deckel des O1.",
          en: "Lay the three different shapes on the small board, turned any way. Turn one over. Close the lid of the O1.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan.",
          en: "Press the button. Allow the scan.",
        },
        run: O1_SCAN,
        does: "moves",
        look: {
          de: "Alle drei Teile sind umrandet.",
          en: "All three parts are outlined.",
        },
      },
      {
        say: {
          de: "Leg die Drucke auf die Teile.",
          en: "Lay the prints onto the parts.",
        },
        run: button("o1", "board-parts", "laser.o1Parts"),
        look: {
          de: "Zwei Teile haben ihre eigene Nummer, gedreht wie das Teil. Promptline nennt das umgedrehte, und als fehlend die drei Anhänger.",
          en: "Two parts have their own number, turned as the part lies. Promptline names the one turned over, and the three tags as missing.",
        },
      },
      {
        say: {
          de: "Öffne den Druck in xTool Studio.",
          en: "Open the print in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "In der Vorschau liegt jeder Druck auf seinem Teil.",
          en: "In the preview each print lies on its part.",
        },
      },
      {
        say: {
          de: "Starte den Druck in xTool Studio.",
          en: "Start the print in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Jede Nummer sitzt auf ihrem Teil, auf 0,3 mm genau.",
          en: "Each number sits on its part, within 0.3 mm.",
        },
      },
    ],
  },
  {
    id: "o1-blanks",
    devices: ["o1"],
    stage: "make",
    title: { de: "Auf Rohlinge drucken", en: "Print onto blanks" },
    what: {
      de: "Kommt ein Zeichen auf jeden Anhänger, gedreht, wie er liegt?",
      en: "Does a sign come onto each tag, turned as it lies?",
    },
    needs: {
      de: "Die drei gleichen Anhänger aus dem Test davor, oder drei gleiche Rohlinge. Die kleine Platte.",
      en: "The three tags alike of the test before, or three blanks alike. The small board.",
    },
    minutes: 10,
    design: "logo",
    marks: ["o1-blanks"],
    pass: {
      de: "Auf jedem Anhänger sitzt das Zeichen in der Mitte, gedreht wie der Anhänger.",
      en: "The sign sits in the middle of each tag, turned as the tag lies.",
    },
    wrong: {
      de: "Ein Anhänger bleibt leer. Das Zeichen steht schief auf dem Anhänger.",
      en: "A tag stays blank. The sign stands askew on the tag.",
    },
    steps: [
      {
        say: {
          de: "Leg die drei Anhänger mit Abstand auf die kleine Platte, einen davon quer. Schließ den Deckel.",
          en: "Lay the three tags on the small board, apart, one of them across. Close the lid.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan.",
          en: "Press the button. Allow the scan.",
        },
        run: O1_SCAN,
        does: "moves",
        look: {
          de: "Alle drei Anhänger sind umrandet.",
          en: "All three tags are outlined.",
        },
      },
      {
        say: {
          de: "Setz das Zeichen auf die Anhänger.",
          en: "Put the sign onto the tags.",
        },
        run: button("o1", "board-blanks", "laser.o1Blanks"),
        look: {
          de: "Jeder Anhänger trägt das Zeichen in der Mitte, gedreht, wie er liegt.",
          en: "Each tag bears the sign in its middle, turned as it lies.",
        },
      },
      {
        say: {
          de: "Öffne den Druck in xTool Studio.",
          en: "Open the print in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "In der Vorschau liegt jedes Zeichen auf seinem Anhänger.",
          en: "In the preview each sign lies on its tag.",
        },
      },
      {
        say: {
          de: "Starte den Druck in xTool Studio.",
          en: "Start the print in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Das Zeichen sitzt auf jedem Anhänger in der Mitte, auf 0,5 mm genau.",
          en: "The sign sits in the middle of each tag, within 0.5 mm.",
        },
      },
    ],
  },
  {
    id: "o1-jig",
    devices: ["o1", "x1"],
    stage: "make",
    title: { de: "Schablone für Rohlinge", en: "Jig for blanks" },
    what: {
      de: "Schneidet der X1 eine passende Schablone, und trifft der Druck jede Aussparung?",
      en: "Does the X1 cut a jig that fits, and does the print hit each pocket?",
    },
    needs: {
      de: "Sperrholz, 3 mm, etwa 42 × 11 cm. Die Anhänger. Papier. Die kleine Platte.",
      en: "Plywood, 3 mm, about 42 × 11 cm. The tags. Paper. The small board.",
    },
    minutes: 30,
    design: "logo",
    marks: ["o1-jig", "o1-jig-fill"],
    pass: {
      de: "Die Anhänger liegen ohne Spiel in der Schablone. Das Zeichen sitzt in jeder Aussparung, auf 0,5 mm genau.",
      en: "The tags lie in the jig without play. The sign sits in each pocket, within 0.5 mm.",
    },
    wrong: {
      de: "Die Anhänger passen nicht hinein oder wackeln. Alle Drucke sind gleich weit verschoben: Der Anschlag lag nicht in der Ecke.",
      en: "The tags don't go in, or they rattle. All prints are shifted alike: the stop didn't lie in the corner.",
    },
    steps: [
      {
        say: {
          de: "Leg nur einen Anhänger auf die kleine Platte. Schließ den Deckel.",
          en: "Lay only one tag on the small board. Close the lid.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan.",
          en: "Press the button. Allow the scan.",
        },
        run: O1_SCAN,
        does: "moves",
        look: {
          de: "Der Anhänger ist umrandet.",
          en: "The tag is outlined.",
        },
      },
      {
        say: { de: "Erstelle die Schablone.", en: "Make the jig." },
        run: button("o1", "board-jig", "laser.o1Jig"),
        look: {
          de: "Eine neue Platte zeigt die Schablone mit ihren Aussparungen und einen Anschlag in L-Form.",
          en: "A new plate shows the jig with its pockets and a stop in the shape of an L.",
        },
      },
      {
        say: {
          de: "Leg das Sperrholz in den X1. Schließ den Deckel. Öffne die Schablone in xTool Studio und wähle dort dein Sperrholz.",
          en: "Lay the plywood into the X1. Close the lid. Open the jig in xTool Studio and choose your plywood there.",
        },
        run: STUDIO,
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        device: "x1",
        look: {
          de: "Die Anhänger passen in die Aussparungen, ohne zu wackeln.",
          en: "The tags fit into the pockets without rattling.",
        },
      },
      {
        say: {
          de: "Leg das Papier auf die kleine Platte. Leg den Anschlag in die Ecke oben links und die Schablone fest daran.",
          en: "Lay the paper on the small board. Lay the stop into the top left corner, and the jig firmly against it.",
        },
      },
      {
        say: {
          de: "Leg die Anhänger hinein. Schließ den Deckel. Drück den Knopf und erlaube den Scan.",
          en: "Lay the tags in. Close the lid. Press the button and allow the scan.",
        },
        run: O1_SCAN,
        does: "moves",
      },
      {
        say: {
          de: "Setz das Zeichen in die Aussparungen.",
          en: "Put the sign into the pockets.",
        },
        run: button("o1", "board-jig-fill", "laser.o1JigFill"),
        look: {
          de: "In jeder Aussparung liegt ein Zeichen, genau auf dem Scan.",
          en: "A sign lies in each pocket, right on the scan.",
        },
      },
      {
        say: {
          de: "Öffne den Druck in xTool Studio.",
          en: "Open the print in xTool Studio.",
        },
        run: STUDIO,
      },
      {
        say: {
          de: "Starte den Druck. Leere Aussparungen druckt der O1 auf das Papier.",
          en: "Start the print. The O1 prints empty pockets onto the paper.",
        },
        does: "makes",
        look: {
          de: "Das Zeichen sitzt auf jedem Anhänger gleich, auf 0,5 mm genau.",
          en: "The sign sits alike on each tag, within 0.5 mm.",
        },
      },
    ],
  },
  {
    id: "o1-passes",
    devices: ["o1"],
    stage: "make",
    title: {
      de: "Farbe und Weiß übereinander",
      en: "Colour and white on each other",
    },
    what: {
      de: "Liegen zwei Drucke genau aufeinander, und druckt das Weiß nur, wo es soll?",
      en: "Do two prints lie exactly on each other, and does the white print only where it should?",
    },
    needs: {
      de: "Klares Acryl, etwa 8 × 8 cm. Die kleine Platte des O1.",
      en: "Clear acrylic, about 8 × 8 cm. The small board of the O1.",
    },
    minutes: 20,
    design: "acrylic",
    marks: ["o1-passes"],
    pass: {
      de: "Von vorn liegt das Weiß hinter Haus und Mond, auf 0,2 mm genau. Am Himmel ist kein Weiß.",
      en: "From the front the white lies behind the house and the moon, within 0.2 mm. The sky has no white.",
    },
    wrong: {
      de: "Weiß schaut am Rand heraus. Der zweite Druck ist verschoben. Das Bild ist seitenverkehrt.",
      en: "White shows at the edge. The second print is shifted. The picture is the wrong way round.",
    },
    steps: [
      {
        say: {
          de: "Hast du klares Acryl, etwa 8 × 8 cm?",
          en: "Do you have clear acrylic, about 8 × 8 cm?",
        },
        have: true,
      },
      {
        say: {
          de: "Leg das Acryl oben links auf die kleine Platte, 1 cm vom Rand. Kleb es fest. Schließ den Deckel.",
          en: "Lay the acrylic into the top left of the small board, 1 cm from the edge. Tape it down. Close the lid.",
        },
      },
      {
        say: {
          de: "Öffne die Drucke in xTool Studio.",
          en: "Open the prints in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "xTool Studio öffnet drei Projekte: „Druck 1 (Farbe)“ ohne Weiß, „Druck 2 (Weiß)“ ohne Farbe und „Druck 3 (Lack)“. Den Lack brauchst du erst im nächsten Test.",
          en: "xTool Studio opens three projects: “Print 1 (Colour)” without white, “Print 2 (White)” without colour, and “Print 3 (Varnish)”. The varnish is for the next test.",
        },
      },
      {
        say: {
          de: "Starte Druck 1. Lass das Acryl danach genau so liegen.",
          en: "Start print 1. Leave the acrylic exactly where it is afterwards.",
        },
        does: "makes",
        look: {
          de: "Das Bild ist da, spiegelverkehrt: Es wird durch das Acryl angesehen.",
          en: "The picture is there, mirrored: it is looked at through the acrylic.",
        },
      },
      {
        say: { de: "Starte Druck 2.", en: "Start print 2." },
        does: "makes",
        look: {
          de: "Dreh das Acryl um: Das Weiß liegt hinter Haus und Mond, auf 0,2 mm genau. Am Himmel ist keins.",
          en: "Turn the acrylic over: the white lies behind the house and the moon, within 0.2 mm. The sky has none.",
        },
      },
    ],
  },
  {
    id: "o1-align",
    devices: ["o1"],
    stage: "make",
    title: {
      de: "Auf einen Druck ausrichten",
      en: "Align to an earlier print",
    },
    what: {
      de: "Findet Promptline einen alten Druck wieder und druckt genau darauf?",
      en: "Does Promptline find an earlier print again and print right on it?",
    },
    needs: {
      de: "Das bedruckte Acryl aus dem Test davor. Lack im O1.",
      en: "The printed acrylic of the test before. Varnish in the O1.",
    },
    minutes: 12,
    design: "acrylic",
    marks: ["o1-passes"],
    pass: {
      de: "Der Lack liegt genau auf Haus und Mond, auf 0,3 mm.",
      en: "The varnish lies right on the house and the moon, within 0.3 mm.",
    },
    wrong: {
      de: "Promptline findet den Druck nicht: Leg das Acryl näher an die alte Stelle, höchstens 1 cm daneben.",
      en: "Promptline doesn't find the print: lay the acrylic nearer to its old place, 1 cm off at most.",
    },
    steps: [
      {
        say: {
          de: "Leg das Acryl mit dem Druck nach oben fast an die alte Stelle, etwas schief. Schließ den Deckel.",
          en: "Lay the acrylic, its print up, almost at its old place, a little askew. Close the lid.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan.",
          en: "Press the button. Allow the scan.",
        },
        run: O1_SCAN,
        does: "moves",
        look: {
          de: "Der Druck ist auf dem Scan gut zu sehen.",
          en: "The print shows clearly on the scan.",
        },
      },
      {
        say: {
          de: "Richte das Bild auf den Druck aus.",
          en: "Align the picture to the print.",
        },
        run: { kind: "pass", act: "align", label: "pass.align" },
        look: {
          de: "Das Bild dreht sich auf den Druck. Promptline nennt weniger als 0,3 mm Abweichung.",
          en: "The picture turns onto the print. Promptline names less than 0.3 mm of difference.",
        },
      },
      {
        say: {
          de: "Öffne Druck 3, den Lack, in xTool Studio.",
          en: "Open print 3, the varnish, in xTool Studio.",
        },
        run: { kind: "pass", act: "open:2", label: "pass.open" },
      },
      {
        say: {
          de: "Starte den Druck in xTool Studio.",
          en: "Start the print in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Halt das Acryl schräg ins Licht: Der Lack glänzt nur auf Haus und Mond, auf 0,3 mm genau.",
          en: "Hold the acrylic askew to the light: the varnish shines only on the house and the moon, within 0.3 mm.",
        },
      },
    ],
  },
  {
    id: "x1-offset",
    devices: ["x1", "o1"],
    stage: "make",
    title: { de: "Versatz O1 → X1", en: "Offset O1 → X1" },
    what: {
      de: "Wie weit liegt ein Druck des O1 im X1 daneben? Promptline gleicht das danach aus.",
      en: "How far off does a print of the O1 lie in the X1? Promptline makes up for it from then on.",
    },
    needs: {
      de: "Ein Blatt Papier oder dünner Karton, A4. Die große Platte des O1.",
      en: "A sheet of paper or thin card, A4. The large board of the O1.",
    },
    minutes: 20,
    design: "o1",
    marks: [],
    pass: {
      de: "In jeder Richtung läuft eine Liniengruppe genau durch. Promptline speichert den Versatz.",
      en: "In each direction one group of lines runs right through. Promptline keeps the offset.",
    },
    wrong: {
      de: "Keine Gruppe passt: Der Druck lag schief im X1. Die äußerste Gruppe passt: Mach den Test noch einmal.",
      en: "No group fits: the print lay askew in the X1. The outermost group fits: make the test once more.",
    },
    steps: [
      {
        say: {
          de: "Drück den Knopf. Klick im Fenster auf „{offset.openPrint}“. Schließ das Fenster dann.",
          en: "Press the button. Click “{offset.openPrint}” in the window. Then close the window.",
        },
        run: command("device-offset", "laser.deviceOffset"),
        look: {
          de: "xTool Studio zeigt zwei Skalen mit nummerierten Linien und drei Kreuze.",
          en: "xTool Studio shows two scales of numbered lines and three crosses.",
        },
      },
      {
        say: {
          de: "Leg das Papier oben links auf die große Platte. Schließ den Deckel. Starte den Druck.",
          en: "Lay the paper into the top left of the large board. Close the lid. Start the print.",
        },
        does: "makes",
        device: "o1",
        look: {
          de: "Alle Nummern sind gut zu lesen.",
          en: "All numbers read well.",
        },
      },
      {
        say: {
          de: "Leg den Druck in den X1, Ecke an Ecke oben links. Schließ den Deckel. Drück den Knopf und öffne die Linien des X1.",
          en: "Lay the print into the X1, corner to corner at the top left. Close the lid. Press the button and open the lines of the X1.",
        },
        run: command("device-offset", "laser.deviceOffset"),
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Neben jeder gedruckten Linie ist eine geritzte.",
          en: "A scored line lies beside each printed one.",
        },
      },
      {
        say: {
          de: "Such in jeder Skala die Gruppe, deren Linien genau ineinander laufen. Drück den Knopf, gib beide Nummern ein und klick auf „{offset.keep}“.",
          en: "In each scale, find the group whose lines run right into each other. Press the button, enter both numbers and click “{offset.keep}”.",
        },
        run: command("device-offset", "laser.deviceOffset"),
        look: {
          de: "Promptline nennt den Versatz, zum Beispiel X 0,3 mm.",
          en: "Promptline names the offset, such as X 0.3 mm.",
        },
      },
    ],
  },
  {
    id: "x1-marks",
    devices: ["x1", "o1"],
    stage: "make",
    title: {
      de: "Druck des O1 am X1 ausschneiden",
      en: "Cut a print of the O1 out on the X1",
    },
    what: {
      de: "Findet der X1 die gedruckten Marken und schneidet genau um den Druck?",
      en: "Does the X1 find the printed marks and cut right round the print?",
    },
    needs: {
      de: "Weißer Karton, etwa 1 mm, A5. Die große Platte des O1.",
      en: "White card, about 1 mm, A5. The large board of the O1.",
    },
    minutes: 20,
    design: "marks-x1",
    marks: ["x1-marks"],
    pass: {
      de: "Der weiße Rand um den Druck ist rundum gleich breit, auf 0,3 mm genau.",
      en: "The white rim round the print is equally wide all round, within 0.3 mm.",
    },
    wrong: {
      de: "Promptline findet nur zwei Marken: Eine liegt unter einem Halter oder glänzt. Der Rand ist an einer Seite breiter.",
      en: "Promptline finds only two marks: one lies under a holder or shines. The rim is wider on one side.",
    },
    steps: [
      {
        say: {
          de: "Öffne den Druck in xTool Studio.",
          en: "Open the print in xTool Studio.",
        },
        run: job("o1"),
        look: {
          de: "xTool Studio zeigt das Motiv und drei runde Marken daneben. Die Schnittlinie fehlt: Das ist richtig.",
          en: "xTool Studio shows the design and three round marks beside it. The cut line isn't there: that is right.",
        },
      },
      {
        say: {
          de: "Leg den Karton oben links auf die große Platte. Schließ den Deckel. Starte den Druck.",
          en: "Lay the card into the top left of the large board. Close the lid. Start the print.",
        },
        does: "makes",
        device: "o1",
        look: {
          de: "Alle drei Marken sind ganz auf dem Karton.",
          en: "All three marks are whole on the card.",
        },
      },
      {
        say: {
          de: "Hake oben im Balken den Druck des O1 ab. Leg den Karton schräg in den X1. Schließ den Deckel.",
          en: "Tick the print of the O1 in the bar at the top. Lay the card askew into the X1. Close the lid.",
        },
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube die Fotos der Nahkamera im Fenster.",
          en: "Press the button. Allow the photos of the close camera in the window.",
        },
        run: button("x1", "align-marks", "laser.alignMarks"),
        does: "moves",
        look: {
          de: "Um jede Marke erscheint ein Ring. Promptline nennt, wie genau es ist. Die Schnittlinie liegt auf dem Foto um den Druck.",
          en: "A ring appears round each mark. Promptline says how exact it is. The cut line lies round the print on the photo.",
        },
      },
      {
        say: {
          de: "Lass den Karton liegen. Öffne den Schnitt in xTool Studio.",
          en: "Leave the card where it is. Open the cut in xTool Studio.",
        },
        run: job("x1"),
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Der weiße Rand ist rundum gleich breit, auf 0,3 mm genau.",
          en: "The white rim is equally wide all round, within 0.3 mm.",
        },
      },
    ],
  },
  {
    id: "o1-cup",
    devices: ["o1"],
    stage: "make",
    title: {
      de: "Becher auf dem Drehaufsatz",
      en: "Cup on the rotary attachment",
    },
    what: {
      de: "Öffnet xTool Studio den Becher mit den richtigen Maßen, und passt der Druck rundum?",
      en: "Does xTool Studio open the cup with the right sizes, and does the print fit all round?",
    },
    needs: {
      de: "Der Drehaufsatz des O1. Ein gerader Becher oder ein Glas ohne Griff. Ein Streifen Papier, Klebeband, ein Messschieber.",
      en: "The rotary attachment of the O1. A straight cup or a glass without a handle. A strip of paper, tape, callipers.",
    },
    minutes: 20,
    design: "cup",
    marks: ["o1-rotary"],
    pass: {
      de: "Die zwei Striche am Rand treffen sich, wo der Druck einmal herum ist. „OBEN“ steht aufrecht.",
      en: "The two lines at the edges meet where the print has gone round once. “TOP” stands upright.",
    },
    wrong: {
      de: "Zwischen den Strichen bleibt eine Lücke, oder sie liegen übereinander: Der Durchmesser stimmt nicht. Das Bild steht auf dem Kopf.",
      en: "A gap stays between the lines, or they overlap: the diameter is wrong. The picture stands upside down.",
    },
    steps: [
      {
        say: {
          de: "Hast du den Drehaufsatz des O1 und einen geraden Becher?",
          en: "Do you have the rotary attachment of the O1 and a straight cup?",
        },
        have: true,
      },
      {
        say: {
          de: "Miss den Becher oben und unten. Gib beide Maße rechts bei „{field.cupTop}“ und „{field.cupBottom}“ ein.",
          en: "Measure the cup at the top and at the bottom. Enter both on the right at “{field.cupTop}” and “{field.cupBottom}”.",
        },
        run: command("panel:inspector", "palette.panel.inspector"),
        look: {
          de: "Die Arbeitsfläche wird so breit wie der Becher rundum: etwa 3,14 mal der Durchmesser.",
          en: "The artboard becomes as wide as the cup is round: about 3.14 times the diameter.",
        },
      },
      {
        say: {
          de: "Setz den Drehaufsatz ein. Kleb den Papierstreifen fest um den Becher. Leg den Becher auf.",
          en: "Put the rotary attachment in. Tape the strip of paper tightly round the cup. Lay the cup on.",
        },
      },
      {
        say: {
          de: "Öffne den Becher in xTool Studio.",
          en: "Open the cup in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "xTool Studio ist im Modus für den Drehaufsatz. Der Rahmen ist so breit wie die Arbeitsfläche. „OBEN“ liegt am oberen Rand des Bechers.",
          en: "xTool Studio is in its mode for the rotary attachment. The frame is as wide as the artboard. “TOP” lies at the top edge of the cup.",
        },
      },
      {
        say: {
          de: "Lass xTool Studio den Becher messen. Gedruckt wird dabei nichts.",
          en: "Let xTool Studio measure the cup. Nothing is printed by that.",
        },
        does: "moves",
        look: {
          de: "Der Becher dreht sich gleichmäßig. Der gemessene Durchmesser ist deiner, auf 1 mm genau.",
          en: "The cup turns evenly. The measured diameter is yours, within 1 mm.",
        },
      },
      {
        say: {
          de: "Starte den Druck. Er geht auf das Papier.",
          en: "Start the print. It goes onto the paper.",
        },
        does: "makes",
        look: {
          de: "Die beiden Striche treffen sich, auf 1 mm genau. „OBEN“ steht aufrecht.",
          en: "The two lines meet, within 1 mm. “TOP” stands upright.",
        },
      },
    ],
  },
  {
    id: "x1-cup",
    devices: ["x1"],
    stage: "make",
    title: {
      de: "Becher auf dem Drehaufsatz des X1",
      en: "Cup on the rotary attachment of the X1",
    },
    what: {
      de: "Liegt das Motiv richtig herum auf dem Becher, an der richtigen Stelle und in der richtigen Größe?",
      en: "Does the design lie on the cup the right way up, in the right place and in the right size?",
    },
    needs: {
      de: "Der Drehaufsatz RA3 des X1. Ein gerader Becher aus eloxiertem Metall, der misslingen darf, 60 bis 90 mm dick. Ein Messschieber, ein Streifen Papier.",
      en: "The rotary attachment RA3 of the X1. A straight cup of anodised metal that may go wrong, 60 to 90 mm across. Callipers, a strip of paper.",
    },
    minutes: 30,
    design: "cup-x1",
    marks: ["x1-rotary"],
    pass: {
      de: "Der Pfeil zeigt zum Rand des Bechers, das L steht rechts daneben. Die Linie trifft sich auf der Rückseite.",
      en: "The arrow points at the rim of the cup, with the L to its right. The line meets on the back.",
    },
    wrong: {
      de: "Der Pfeil zeigt zum Boden, oder das L ist gespiegelt. Auf der Rückseite bleibt eine Lücke. Das Motiv liegt zu weit am Rand oder an den Backen.",
      en: "The arrow points at the bottom, or the L is mirrored. A gap stays on the back. The design lies too near the rim or the jaws.",
    },
    steps: [
      {
        say: {
          de: "Hast du den Drehaufsatz RA3 und einen geraden Becher, der misslingen darf?",
          en: "Do you have the rotary attachment RA3 and a straight cup that may go wrong?",
        },
        have: true,
      },
      {
        say: {
          de: "Miss den Becher oben und unten. Gib beide Maße rechts bei „{field.cupTop}“ und „{field.cupBottom}“ ein.",
          en: "Measure the cup at the top and at the bottom. Enter both on the right at “{field.cupTop}” and “{field.cupBottom}”.",
        },
        run: command("panel:inspector", "palette.panel.inspector"),
        look: {
          de: "Die Arbeitsfläche wird so breit wie der Becher rundum. Rechts steht „{inspector.grip.outside}“ und „{inspector.motorEnd.top}“.",
          en: "The artboard becomes as wide as the cup is round. On the right it says “{inspector.grip.outside}” and “{inspector.motorEnd.top}”.",
        },
      },
      {
        say: {
          de: "Zieh die Linie rundum so breit wie die Arbeitsfläche. Schieb Pfeil und L zusammen in die Mitte.",
          en: "Drag the line all round as wide as the artboard. Move the arrow with the L to the middle.",
        },
      },
      {
        say: {
          de: "Setz den Drehaufsatz auf seine Stifte. Spann den Becher ein, den Rand zum Motor. Schließ den Deckel.",
          en: "Set the rotary attachment onto its pins. Clamp the cup, its rim at the motor. Close the lid.",
        },
      },
      {
        say: {
          de: "Öffne den Becher in xTool Studio.",
          en: "Open the cup in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "xTool Studio ist im Modus für den Drehaufsatz, mit Backen außen. Der Pfeil zeigt nach links, zum Motor.",
          en: "xTool Studio is in its mode for the rotary attachment, with outer jaws. The arrow points to the left, to the motor.",
        },
      },
      {
        say: {
          de: "Lass xTool Studio den Becher ausmessen. Graviert wird dabei nichts.",
          en: "Let xTool Studio measure the cup. Nothing is engraved by that.",
        },
        does: "moves",
        look: {
          de: "Der gemessene Durchmesser ist deiner, auf 1 mm genau. In der 3D-Vorschau zeigt der Pfeil zum Rand.",
          en: "The measured diameter is yours, within 1 mm. In the 3D preview the arrow points at the rim.",
        },
      },
      {
        say: {
          de: "Schieb das Motiv in xTool Studio dorthin, wo es liegen soll. Lass den Rahmen abfahren.",
          en: "Move the design in xTool Studio to where it belongs. Let it run the frame.",
        },
        does: "moves",
        look: {
          de: "Das rote Licht läuft um die Stelle vorn auf dem Becher.",
          en: "The red light runs round the place on the front of the cup.",
        },
      },
      {
        say: {
          de: "Starte die Gravur mit wenig Leistung.",
          en: "Start the engraving at low power.",
        },
        does: "makes",
        look: {
          de: "Pfeil und L sind so groß wie in Promptline, auf 0,5 mm genau. Die Linie trifft sich auf der Rückseite ohne Stufe.",
          en: "The arrow and the L are as large as in Promptline, within 0.5 mm. The line meets on the back without a step.",
        },
      },
    ],
  },
  {
    id: "x1-crystal",
    devices: ["x1"],
    stage: "make",
    title: {
      de: "Gravur im Kristall (UV)",
      en: "Engraving in a crystal (UV)",
    },
    what: {
      de: "Nimmt xTool Studio die Punkte von Promptline, und liegen sie richtig im Glas?",
      en: "Does xTool Studio take the points of Promptline, and do they lie right in the glass?",
    },
    needs: {
      de: "Das UV-Modul, 5 W. Ein Kristall, 50 × 80 × 50 mm.",
      en: "The UV module, 5 W. A crystal, 50 × 80 × 50 mm.",
    },
    minutes: 30,
    design: "crystal",
    marks: ["x1-crystal"],
    pass: {
      de: "Der Stern liegt vorn und die Schrift in der Mitte. Beide sind scharf. Das Glas hat keinen Riss.",
      en: "The star lies in front and the words in the middle. Both are sharp. The glass has no crack.",
    },
    wrong: {
      de: "Die Gravur liegt zu nah an der Oberfläche: Drück Stopp. xTool Studio hat die Größe geändert: Wähle beim Import, dass sie bleibt.",
      en: "The engraving lies too near the surface: press stop. xTool Studio changed the size: choose at the import that it stays.",
    },
    steps: [
      {
        say: {
          de: "Hast du das UV-Modul und einen Kristall?",
          en: "Do you have the UV module and a crystal?",
        },
        have: true,
      },
      {
        say: {
          de: "Sieh dir den Kristall in 3D an. Dreh ihn mit der Maus. Klick dann auf „{crystal.export}“ und speichere die Datei.",
          en: "Look at the crystal in 3D. Turn it with the mouse. Then click “{crystal.export}” and save the file.",
        },
        run: command("crystal3d", "crystal.menu"),
        look: {
          de: "Der Stern schwebt vorn, die Schrift dahinter. Keine Warnung steht darunter.",
          en: "The star floats in front, the words behind it. No warning stands below.",
        },
      },
      {
        say: {
          de: "Importiere die Datei in xTool Studio als Punktwolke in der Innengravur. Lass die Größe, wie sie ist.",
          en: "Import the file into xTool Studio as a point cloud of the inner engraving. Keep the size as it is.",
        },
        look: {
          de: "xTool Studio zeigt dieselbe Größe wie Promptline.",
          en: "xTool Studio shows the same size as Promptline.",
        },
      },
      {
        say: {
          de: "Setz das UV-Modul ein. Putz den Kristall und leg ihn hinein, die Vorderseite nach oben. Schließ den Deckel.",
          en: "Put the UV module in. Clean the crystal and lay it in, its front up. Close the lid.",
        },
      },
      {
        say: {
          de: "Miss den Kristall in xTool Studio. Starte dann den Job.",
          en: "Measure the crystal in xTool Studio. Then start the job.",
        },
        does: "makes",
        look: {
          de: "Stern und Schrift sind scharf und liegen so tief wie in der Ansicht. Das Glas hat keinen Riss.",
          en: "The star and the words are sharp and lie as deep as in the view. The glass has no crack.",
        },
      },
    ],
  },

  // The C1, blade by blade: the fine-point blade first, which stays in for most.
  bladeTest("fine-cut", "c1-fine-cut", 10, {
    title: { de: "Feinspitzklinge", en: "Fine-point blade" },
    have: {
      de: "Hast du die {c1.tool.fine-cut} und Stickerpapier?",
      en: "Do you have the fine-point blade and sticker paper?",
    },
    needs: {
      de: "Stickerpapier, etwa 14 × 13 cm. Die Klinge bleibt danach für die nächsten Tests im C1.",
      en: "Sticker paper, about 14 × 13 cm. The blade stays in the C1 for the next tests.",
    },
    lay: {
      de: "Setz die {c1.tool.fine-cut} ein. Kleb das Stickerpapier oben links auf die Matte. Leg die Matte ein.",
      en: "Put the fine-point blade in. Stick the sticker paper to the top left of the mat. Load the mat.",
    },
    clean: {
      de: "Oben: Der Sticker löst sich, der Träger ist ganz. Unten: Die Formen fallen heraus, die Ecken sind spitz, die Schrift ist lesbar.",
      en: "At the top: the sticker peels off, its backing is whole. Below: the shapes fall out, the corners are sharp, the words read well.",
    },
    wrong: {
      de: "Oben auch der Träger geschnitten: weniger Druck beim Halbschnitt. Unten nicht durch: mehr Druck, je 50 g. Fransen an der Schrift: langsamer.",
      en: "At the top the backing is cut too: less pressure for the kiss cut. Below it isn't through: more pressure, 50 g at a time. Frayed words: slower.",
    },
  }),
  {
    id: "c1-stickers",
    devices: ["c1"],
    stage: "make",
    title: { de: "Stickerbogen", en: "Sticker sheet" },
    what: {
      de: "Druckt und schneidet der C1 Sticker ohne weißen Rand, in der richtigen Reihenfolge?",
      en: "Does the C1 print and cut stickers without a white rim, in the right order?",
    },
    needs: {
      de: "Bedruckbares Stickerpapier, A5. Tinte im C1. Die {c1.tool.fine-cut}.",
      en: "Printable sticker paper, A5. Ink in the C1. The fine-point blade.",
    },
    minutes: 15,
    design: "stickers",
    marks: ["c1-bleed", "c1-fine-cut"],
    pass: {
      de: "Kein weißer Rand an den Stickern. Die Lasche hilft beim Abziehen.",
      en: "No white rim on the stickers. The tab helps to peel them.",
    },
    wrong: {
      de: "Ein weißer Rand auf einer Seite: Druck und Schnitt liegen nicht aufeinander. Der tiefe Schnitt kommt zuerst: Dann verrutscht der Sticker.",
      en: "A white rim on one side: print and cut don't lie on each other. The deep cut comes first: then the sticker slips.",
    },
    steps: [
      {
        say: {
          de: "Hast du bedruckbares Stickerpapier?",
          en: "Do you have printable sticker paper?",
        },
        have: true,
      },
      {
        say: {
          de: "Kleb das Stickerpapier oben links auf die Matte. Leg die Matte ein.",
          en: "Stick the sticker paper to the top left of the mat. Load the mat.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Öffne den Bogen in xTool Studio.",
          en: "Open the sheet in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "Der Druck, der Halbschnitt und der Durchschnitt stehen als eigene Schritte da, in dieser Reihenfolge.",
          en: "The print, the kiss cut and the die cut stand as steps of their own, in this order.",
        },
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Erst druckt der C1. Dann schneidet er leicht, zuletzt ganz durch.",
          en: "First the C1 prints. Then it cuts lightly, last right through.",
        },
      },
      {
        say: {
          de: "Zieh oben einen Sticker ab. Zieh unten einen an seiner Lasche vom Träger.",
          en: "Peel a sticker off at the top. Below, peel one off its backing by its tab.",
        },
        look: {
          de: "Beide lösen sich leicht. Kein Sticker hat einen weißen Rand.",
          en: "Both come off easily. No sticker has a white rim.",
        },
      },
    ],
  },
  {
    id: "c1-cut-print",
    devices: ["c1"],
    stage: "make",
    title: { de: "Gemaltes ausschneiden", en: "Cut out what is drawn" },
    what: {
      de: "Findet Promptline Formen auf dem Papier und schneidet der C1 genau darum?",
      en: "Does Promptline find shapes on the paper, and does the C1 cut right round them?",
    },
    needs: {
      de: "Ein Blatt Papier. Ein dicker Filzstift. Die {c1.tool.fine-cut}.",
      en: "A sheet of paper. A thick felt pen. The fine-point blade.",
    },
    minutes: 10,
    design: "c1",
    marks: [],
    pass: {
      de: "Rundum bleibt ein weißer Rand von etwa 1,5 mm.",
      en: "A white rim of about 1.5 mm stays all round.",
    },
    wrong: {
      de: "Der Rand ist auf einer Seite breiter: Das Papier hat sich bewegt, oder der Scan liegt falsch.",
      en: "The rim is wider on one side: the paper has moved, or the scan lies wrong.",
    },
    steps: [
      {
        say: {
          de: "Mal zwei Formen auf das Papier, so groß wie eine Münze, und füll sie aus. Kleb es auf die Matte. Leg sie ein.",
          en: "Draw two shapes on the paper, as large as a coin, and fill them. Stick it to the mat. Load the mat.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan.",
          en: "Press the button. Allow the scan.",
        },
        run: C1_SCAN,
        does: "moves",
      },
      {
        say: {
          de: "Zieh die Schnittlinien.",
          en: "Draw the cut lines.",
        },
        run: button("c1", "cut-scan", "laser.cut"),
        look: {
          de: "Um jede Form läuft eine Linie, überall etwa 1,5 mm entfernt.",
          en: "A line runs round each shape, about 1.5 mm away everywhere.",
        },
      },
      {
        say: {
          de: "Lass das Papier auf der Matte. Öffne den Schnitt in xTool Studio.",
          en: "Leave the paper on the mat. Open the cut in xTool Studio.",
        },
        run: STUDIO,
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Beide Formen sind ausgeschnitten. Der weiße Rand ist rundum gleich breit.",
          en: "Both shapes are cut out. The white rim is equally wide all round.",
        },
      },
    ],
  },
  {
    id: "c1-marks",
    devices: ["c1", "o1"],
    stage: "make",
    title: {
      de: "Druck des O1 am C1 ausschneiden",
      en: "Cut a print of the O1 out on the C1",
    },
    what: {
      de: "Findet der C1 die gedruckten Marken und schneidet genau um den Druck?",
      en: "Does the C1 find the printed marks and cut right round the print?",
    },
    needs: {
      de: "Fester Karton, bis 0,3 mm, A5. Die große Platte des O1. Die {c1.tool.fine-cut}.",
      en: "Firm card, up to 0.3 mm, A5. The large board of the O1. The fine-point blade.",
    },
    minutes: 20,
    design: "marks-c1",
    marks: ["c1-marks"],
    pass: {
      de: "Der weiße Rand um den Druck ist rundum gleich breit, auf 0,3 mm genau.",
      en: "The white rim round the print is equally wide all round, within 0.3 mm.",
    },
    wrong: {
      de: "Promptline findet nur zwei Marken: Eine liegt außerhalb der Matte. Der Rand ist an einer Seite breiter.",
      en: "Promptline finds only two marks: one lies beyond the mat. The rim is wider on one side.",
    },
    steps: [
      {
        say: {
          de: "Öffne den Druck in xTool Studio.",
          en: "Open the print in xTool Studio.",
        },
        run: job("o1"),
        look: {
          de: "xTool Studio zeigt das Motiv und drei runde Marken daneben.",
          en: "xTool Studio shows the design and three round marks beside it.",
        },
      },
      {
        say: {
          de: "Leg den Karton oben links auf die große Platte. Schließ den Deckel. Starte den Druck.",
          en: "Lay the card into the top left of the large board. Close the lid. Start the print.",
        },
        does: "makes",
        device: "o1",
        look: {
          de: "Alle drei Marken sind ganz auf dem Karton.",
          en: "All three marks are whole on the card.",
        },
      },
      {
        say: {
          de: "Hake oben im Balken den Druck des O1 ab. Kleb den Karton etwas schief auf die Matte. Leg sie ein.",
          en: "Tick the print of the O1 in the bar at the top. Stick the card to the mat, a little askew. Load the mat.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Drück den Knopf. Erlaube den Scan.",
          en: "Press the button. Allow the scan.",
        },
        run: C1_SCAN,
        does: "moves",
      },
      {
        say: {
          de: "Richte die Schnittlinie an den Marken aus.",
          en: "Align the cut line to the marks.",
        },
        run: button("c1", "align-marks", "laser.alignMarks"),
        look: {
          de: "Um jede Marke erscheint ein Ring. Die Schnittlinie liegt auf dem Scan um den Druck.",
          en: "A ring appears round each mark. The cut line lies round the print on the scan.",
        },
      },
      {
        say: {
          de: "Lass die Matte, wie sie ist. Öffne den Schnitt in xTool Studio.",
          en: "Leave the mat as it is. Open the cut in xTool Studio.",
        },
        run: job("c1"),
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Der weiße Rand ist rundum gleich breit, auf 0,3 mm genau.",
          en: "The white rim is equally wide all round, within 0.3 mm.",
        },
      },
    ],
  },
  {
    id: "c1-vinyl",
    devices: ["c1"],
    stage: "make",
    title: { de: "Folie in zwei Farben", en: "Vinyl in two colours" },
    what: {
      de: "Schneidet der C1 jede Farbe für sich, und passen beide zusammen?",
      en: "Does the C1 cut each colour by itself, and do both fit together?",
    },
    needs: {
      de: "Klebefolie in zwei Farben, je 13 × 13 cm. Übertragungsfolie. Die {c1.tool.fine-cut}.",
      en: "Adhesive vinyl in two colours, 13 × 13 cm each. Transfer tape. The fine-point blade.",
    },
    minutes: 25,
    design: "vinyl",
    marks: ["c1-vinyl"],
    pass: {
      de: "Der Träger bleibt ganz. Die Kreuze beider Farben liegen aufeinander, und die Farben schließen ohne Lücke an.",
      en: "The backing stays whole. The crosses of both colours lie on each other, and the colours meet without a gap.",
    },
    wrong: {
      de: "Kleine Teile gehen beim Entgittern mit: mehr Druck. Der Träger ist durch: weniger Druck.",
      en: "Small parts come off with the waste: more pressure. The backing is cut: less pressure.",
    },
    steps: [
      {
        say: {
          de: "Hast du Klebefolie in zwei Farben und Übertragungsfolie?",
          en: "Do you have adhesive vinyl in two colours and transfer tape?",
        },
        have: true,
      },
      {
        say: {
          de: "Kleb die erste Folie oben links auf die Matte, die Farbe nach oben. Leg die Matte ein.",
          en: "Stick the first vinyl to the top left of the mat, its colour up. Load the mat.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Öffne die erste Farbe in xTool Studio.",
          en: "Open the first colour in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "xTool Studio zeigt nur eine Farbe, mit Kreuzen an den Ecken und Linien zum Entgittern.",
          en: "xTool Studio shows one colour only, with crosses at the corners and lines for the weeding.",
        },
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Die Folie ist geschnitten, der Träger ist ganz. Der Abfall löst sich in Stücken.",
          en: "The vinyl is cut, its backing is whole. The waste comes off in pieces.",
        },
      },
      {
        say: {
          de: "Kleb die zweite Folie auf die Matte und leg sie ein. Öffne dann die zweite Farbe.",
          en: "Stick the second vinyl to the mat and load it. Then open the second colour.",
        },
        run: button("c1", "plate-next", "plates.next"),
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
      },
      {
        say: {
          de: "Entgittere beide Farben. Übertrag sie nacheinander auf Papier, Kreuz auf Kreuz.",
          en: "Weed both colours. Transfer them onto paper one after the other, cross onto cross.",
        },
        look: {
          de: "Die Kreuze liegen aufeinander. Die Farben schließen ohne Lücke an.",
          en: "The crosses lie on each other. The colours meet without a gap.",
        },
      },
    ],
  },
  {
    id: "c1-iron",
    devices: ["c1"],
    stage: "make",
    title: {
      de: "Flexfolie und Bügelschablone",
      en: "Heat transfer vinyl and its template",
    },
    what: {
      de: "Wird die Folie gespiegelt geschnitten, und passen die Teile in die Schablone?",
      en: "Is the vinyl cut mirrored, and do the pieces fit into the template?",
    },
    needs: {
      de: "Flexfolie, 15 × 15 cm. Backpapier. Ein Baumwolltuch. Ein Bügeleisen. Die {c1.tool.fine-cut}.",
      en: "Heat transfer vinyl, 15 × 15 cm. Baking paper. A cotton cloth. An iron. The fine-point blade.",
    },
    minutes: 35,
    design: "iron",
    marks: ["c1-iron-on", "c1-iron-template"],
    pass: {
      de: "Das F steht auf dem Stoff richtig herum. Jedes Teil fällt in sein Fenster in der Schablone.",
      en: "The F stands the right way round on the cloth. Each piece drops into its window of the template.",
    },
    wrong: {
      de: "Das F ist seitenverkehrt: Schalte „Spiegeln“ in xTool Studio aus. Ein Fenster ist zu eng.",
      en: "The F is the wrong way round: switch the mirror of xTool Studio off. A window is too tight.",
    },
    steps: [
      {
        say: {
          de: "Hast du Flexfolie, Backpapier und ein Bügeleisen?",
          en: "Do you have heat transfer vinyl, baking paper and an iron?",
        },
        have: true,
      },
      {
        say: {
          de: "Kleb die Flexfolie auf die Matte, die glänzende Seite nach unten. Leg die Matte ein.",
          en: "Stick the vinyl to the mat, its shiny side down. Load the mat.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Öffne die Folie in xTool Studio. Lass „Spiegeln“ dort aus.",
          en: "Open the vinyl in xTool Studio. Leave the mirror off there.",
        },
        run: STUDIO,
        look: {
          de: "Das F steht in xTool Studio seitenverkehrt: Das ist richtig.",
          en: "The F stands the wrong way round in xTool Studio: that is right.",
        },
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
        look: {
          de: "Die Folie ist geschnitten, der glänzende Träger ist ganz.",
          en: "The vinyl is cut, its shiny carrier is whole.",
        },
      },
      {
        say: {
          de: "Kleb das Backpapier auf die Matte. Leg sie ein. Öffne dann die Schablone.",
          en: "Stick the baking paper to the mat. Load it. Then open the template.",
        },
        run: button("c1", "plate-next", "plates.next"),
        look: {
          de: "xTool Studio zeigt die Schablone mit einem Fenster für jedes Teil und seiner Nummer.",
          en: "xTool Studio shows the template with a window for each piece and its number.",
        },
      },
      {
        say: {
          de: "Starte den Job in xTool Studio.",
          en: "Start the job in xTool Studio.",
        },
        does: "makes",
      },
      {
        say: {
          de: "Entgittere die Folie. Leg die Schablone auf das Tuch und die Teile in ihre Fenster.",
          en: "Weed the vinyl. Lay the template on the cloth, and the pieces into their windows.",
        },
        look: {
          de: "Jedes Teil fällt in sein Fenster, ohne zu klemmen.",
          en: "Each piece drops into its window without sticking.",
        },
      },
      {
        say: {
          de: "Leg ein zweites Backpapier darauf. Bügle, wie es auf der Folie steht. Lass es abkühlen.",
          en: "Lay a second baking paper on top. Iron as the vinyl's maker says. Let it cool down.",
        },
        look: {
          de: "Die Teile halten. Das F steht richtig herum.",
          en: "The pieces hold. The F stands the right way round.",
        },
      },
    ],
  },
  {
    id: "c1-pen",
    devices: ["c1"],
    stage: "make",
    title: { de: "Umschlag mit Stift", en: "Envelope with the pen" },
    what: {
      de: "Schreibt der C1 mit dem Stift, prägt er die Falze und schneidet er den Umschlag?",
      en: "Does the C1 write with the pen, press the folds and cut the envelope?",
    },
    needs: {
      de: "Der Stift und die Prägespitze des C1. Tonpapier, A4. Die {c1.tool.fine-cut}.",
      en: "The pen and the embossing tip of the C1. Coloured paper, A4. The fine-point blade.",
    },
    minutes: 15,
    design: "envelope",
    marks: ["c1-pen"],
    pass: {
      de: "Jeder Buchstabe ist ein einziger Strich. Die Adresse sitzt mitten auf der Vorderseite. Der Umschlag faltet sich an den Falzen.",
      en: "Each letter is a single line. The address sits in the middle of the front. The envelope folds along its folds.",
    },
    wrong: {
      de: "Der Stift setzt aus: mehr Druck, je 10 g. Das Papier reißt am Falz: weniger Druck beim Prägen.",
      en: "The pen skips: more pressure, 10 g at a time. The paper tears at the fold: less pressure for the embossing.",
    },
    steps: [
      {
        say: {
          de: "Hast du den Stift und die Prägespitze für den C1?",
          en: "Do you have the pen and the embossing tip for the C1?",
        },
        have: true,
      },
      {
        say: {
          de: "Kleb das Papier oben links auf die Matte. Leg die Matte ein.",
          en: "Stick the paper to the top left of the mat. Load the mat.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Öffne den Umschlag in xTool Studio.",
          en: "Open the envelope in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "xTool Studio zeigt drei Werkzeuge: Stift, Prägen und die Feinspitzklinge.",
          en: "xTool Studio shows three tools: the pen, embossing and the fine-point blade.",
        },
      },
      {
        say: {
          de: "Starte den Job. Setz das Werkzeug ein, das xTool Studio nennt, jedes Mal wenn es fragt.",
          en: "Start the job. Put in the tool that xTool Studio names, each time that it asks.",
        },
        does: "makes",
        look: {
          de: "Erst schreibt und prägt der C1. Zuletzt schneidet er den Umriss.",
          en: "First the C1 writes and embosses. Last it cuts the outline.",
        },
      },
      {
        say: {
          de: "Falte den Umschlag, die Schrift nach außen.",
          en: "Fold the envelope, the words outside.",
        },
        look: {
          de: "Die Adresse sitzt mitten auf der Vorderseite. Das Papier faltet sich genau an den Linien.",
          en: "The address sits in the middle of the front. The paper folds right along the lines.",
        },
      },
    ],
  },
  {
    id: "c1-foil",
    devices: ["c1"],
    stage: "make",
    title: { de: "Karte mit Goldfolie", en: "Card with gold foil" },
    what: {
      de: "Überträgt der Heißprägestift die Folie sauber?",
      en: "Does the hot foil pen transfer the foil cleanly?",
    },
    needs: {
      de: "Der Heißprägestift, die Prägespitze und Goldfolie. Glatter Karton, A5. Die {c1.tool.fine-cut}.",
      en: "The hot foil pen, the embossing tip and gold foil. Smooth card, A5. The fine-point blade.",
    },
    minutes: 15,
    design: "card",
    marks: ["c1-foil"],
    pass: {
      de: "Der Name glänzt ohne Lücken. Er sitzt mitten auf der Vorderseite der Karte.",
      en: "The name shines without gaps. It sits in the middle of the front of the card.",
    },
    wrong: {
      de: "Lücken in der Schrift: mehr Druck, je 50 g, oder langsamer. Folie klebt neben der Schrift: weniger Temperatur.",
      en: "Gaps in the words: more pressure, 50 g at a time, or slower. Foil sticks beside the words: a lower temperature.",
    },
    steps: [
      {
        say: {
          de: "Hast du den Heißprägestift, die Prägespitze und Goldfolie?",
          en: "Do you have the hot foil pen, the embossing tip and gold foil?",
        },
        have: true,
      },
      {
        say: {
          de: "Kleb den Karton oben links auf die Matte. Kleb die Folie straff darüber, das Gold nach oben. Leg die Matte ein.",
          en: "Stick the card to the top left of the mat. Tape the foil over it tightly, its gold up. Load the mat.",
        },
        does: "moves",
      },
      {
        say: {
          de: "Öffne die Karte in xTool Studio.",
          en: "Open the card in xTool Studio.",
        },
        run: STUDIO,
        look: {
          de: "xTool Studio zeigt den Heißprägestift mit Gold bei 100 °C, dazu Prägen und die Feinspitzklinge.",
          en: "xTool Studio shows the hot foil pen with gold at 100 °C, and embossing and the fine-point blade.",
        },
      },
      {
        say: {
          de: "Starte den Job. Fass die Spitze danach nicht an: Sie ist heiß. Nimm die Folie vor dem Schneiden ab.",
          en: "Start the job. Don't touch the tip afterwards: it is hot. Take the foil off before the cut.",
        },
        does: "makes",
        look: {
          de: "Der Name glänzt ohne Lücken.",
          en: "The name shines without gaps.",
        },
      },
      {
        say: {
          de: "Falte die Karte.",
          en: "Fold the card.",
        },
        look: {
          de: "Der Name sitzt mitten auf der Vorderseite.",
          en: "The name sits in the middle of the front.",
        },
      },
    ],
  },
  bladeTest("deep-cut", "c1-deep-cut", 10, {
    title: { de: "Tiefschnittklinge", en: "Deep-point blade" },
    have: {
      de: "Hast du die {c1.tool.deep-cut} und dicken Karton, etwa 1 mm?",
      en: "Do you have the deep-point blade and thick card, about 1 mm?",
    },
    needs: {
      de: "Dicker Karton oder Magnetfolie, bis 1 mm, etwa 15 × 9 cm.",
      en: "Thick card or magnet sheet, up to 1 mm, about 15 × 9 cm.",
    },
    lay: {
      de: "Setz die {c1.tool.deep-cut} ein. Kleb den Karton oben links auf die Matte. Leg die Matte ein.",
      en: "Put the deep-point blade in. Stick the card to the top left of the mat. Load the mat.",
    },
    clean: {
      de: "Alle Formen fallen heraus. Die Ecken des Sterns sind spitz. Die Kanten sind glatt und stehen senkrecht.",
      en: "All shapes fall out. The corners of the star are sharp. The edges are smooth and upright.",
    },
    wrong: {
      de: "Nicht durch: ein Durchgang mehr, dann mehr Druck, je 100 g. Ecken eingerissen: langsamer.",
      en: "Not through: one more pass, then more pressure, 100 g at a time. Torn corners: slower.",
    },
  }),
  bladeTest("knife", "c1-knife", 20, {
    title: { de: "Schneidklinge", en: "Cutting blade" },
    have: {
      de: "Hast du die {c1.tool.knife} und Graupappe oder Leder, etwa 2 mm?",
      en: "Do you have the cutting blade and greyboard or leather, about 2 mm?",
    },
    needs: {
      de: "Graupappe, Leder oder Balsaholz, etwa 2 mm, 15 × 9 cm. Klebeband für die Ränder.",
      en: "Greyboard, leather or balsa, about 2 mm, 15 × 9 cm. Tape for the edges.",
    },
    lay: {
      de: "Setz die {c1.tool.knife} ein. Leg das Material oben links auf die Matte und kleb alle Ränder fest. Leg die Matte ein.",
      en: "Put the cutting blade in. Lay the material at the top left of the mat and tape all its edges down. Load the mat.",
    },
    clean: {
      de: "Alle Formen lösen sich ohne Nachschneiden. Die Kanten stehen senkrecht. Kreis und Stern haben keine Stufen.",
      en: "All shapes come out without cutting by hand. The edges are upright. The circle and the star have no steps.",
    },
    wrong: {
      de: "Nicht durch: mehr Durchgänge, je 2. Das Material verrutscht: weniger Druck und mehr Durchgänge. Balsaholz splittert: weniger Druck.",
      en: "Not through: more passes, 2 at a time. The material slips: less pressure and more passes. Balsa splinters: less pressure.",
    },
  }),
  bladeTest("rotary", "c1-rotary", 10, {
    title: { de: "Rotationsklinge", en: "Rotary blade" },
    have: {
      de: "Hast du die {c1.tool.rotary} und Baumwollstoff oder Filz?",
      en: "Do you have the rotary blade and cotton fabric or felt?",
    },
    needs: {
      de: "Baumwollstoff oder dünner Filz, etwa 23 × 9 cm. Die Matte für Stoff, wenn du sie hast. Gebügelter Stoff liegt besser.",
      en: "Cotton fabric or thin felt, about 23 × 9 cm. The mat for fabric, if you have it. Ironed fabric lies better.",
    },
    lay: {
      de: "Setz die {c1.tool.rotary} ein. Streich den Stoff oben links glatt auf die Matte. Leg die Matte ein.",
      en: "Put the rotary blade in. Smooth the fabric onto the top left of the mat. Load the mat.",
    },
    clean: {
      de: "Kein Faden hält mehr. Der Kreis ist geschlossen. An den Spitzen des Sterns darf der Schnitt etwas länger sein: Die Klinge ist ein Rad.",
      en: "No thread holds any more. The circle is closed. The cut may run on a little at the points of the star: the blade is a wheel.",
    },
    wrong: {
      de: "Einzelne Fäden halten: mehr Druck, je 200 g. Der Stoff schiebt sich zusammen: langsamer, und drück ihn fester an.",
      en: "Single threads hold: more pressure, 200 g at a time. The fabric bunches up: slower, and press it down more firmly.",
    },
  }),
  bladeTest("ultrasonic", "c1-ultrasonic", 15, {
    title: { de: "Ultraschall-Schneider", en: "Ultrasonic cutter" },
    have: {
      de: "Hast du den {c1.tool.ultrasonic} und Filz, Moosgummi oder Leder?",
      en: "Do you have the ultrasonic cutter and felt, craft foam or leather?",
    },
    needs: {
      de: "Filz, Moosgummi oder Leder, 2 bis 3 mm, etwa 15 × 9 cm.",
      en: "Felt, craft foam or leather, 2 to 3 mm, about 15 × 9 cm.",
    },
    lay: {
      de: "Setz den {c1.tool.ultrasonic} ein. Kleb das Material oben links auf die Matte. Leg die Matte ein.",
      en: "Put the ultrasonic cutter in. Stick the material to the top left of the mat. Load the mat.",
    },
    clean: {
      de: "Alle Formen fallen heraus. Die Kanten sind glatt, nicht verschmolzen und nicht ausgefranst.",
      en: "All shapes fall out. The edges are smooth, neither melted nor frayed.",
    },
    wrong: {
      de: "Nicht durch: mehr Leistung, je 10 %, dann langsamer. Kanten verschmolzen: weniger Leistung.",
      en: "Not through: more power, 10 % at a time, then slower. Melted edges: less power.",
    },
  }),
  bladeTest("chop", "c1-chop", 10, {
    title: {
      de: "Ultraschall: hacken und stanzen",
      en: "Ultrasonic chop and punch",
    },
    have: {
      de: "xTool Studio 1.11 bietet Hacken und Stanzen für den C1 noch nicht an. Bietet dein xTool Studio es an? Wenn nicht, überspring den Test.",
      en: "xTool Studio 1.11 doesn't offer the chop and the punch for the C1 yet. Does your xTool Studio offer them? If not, skip the test.",
    },
    needs: {
      de: "Ein neueres xTool Studio, das Hacken und Stanzen für den C1 anbietet. Filz oder Leder, 2 bis 3 mm.",
      en: "A newer xTool Studio that offers the chop and the punch for the C1. Felt or leather, 2 to 3 mm.",
    },
    lay: {
      de: "Lass den {c1.tool.ultrasonic} im C1. Kleb das Material oben links auf die Matte. Leg die Matte ein.",
      en: "Leave the ultrasonic cutter in the C1. Stick the material to the top left of the mat. Load the mat.",
    },
    clean: {
      de: "Links ist gehackt, rechts gestanzt. Beide Formen fallen heraus, die Kanten sind glatt.",
      en: "The left shape is chopped, the right one punched. Both fall out, their edges smooth.",
    },
    wrong: {
      de: "xTool Studio lehnt die Datei ab: Dann kennt es die beiden noch nicht. Nicht durch: mehr Leistung, je 10 %.",
      en: "xTool Studio refuses the file: then it doesn't know the two yet. Not through: more power, 10 % at a time.",
    },
  }),
];
