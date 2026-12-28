<div align="center">

<img src="build/icon.svg" alt="Das Logo von Promptline: eine Eingabe, die zur Linie eines Vektors wird und im Funken eines Lasers endet" width="96" height="96">

# Promptline

**Beschreib ein Teil im Chat. Claude Code oder Codex zeichnet es in Millimetern, prüft es für deinen xTool X1, O1 oder C1, zeigt es in 3D und öffnet es in xTool Studio.**

Kostenlos und Open Source · Windows, macOS und Linux, auf Deutsch und Englisch · der Chat läuft über dein eigenes Abo von Claude oder ChatGPT; von Hand zeichnest du auch ohne

[![Neuestes Release](https://img.shields.io/github/v/release/Dennis-Otto/promptline?label=release)](https://github.com/Dennis-Otto/promptline/releases/latest)
[![Dokumentation](https://img.shields.io/badge/docs-website-526cfe?logo=materialformkdocs&logoColor=white)](https://dennis-otto.github.io/promptline/)
[![CI](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml)
[![Lizenz: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)

[**Herunterladen**](https://github.com/Dennis-Otto/promptline/releases/latest) · [**Was du brauchst**](#was-du-brauchst-und-was-es-kostet) · [**Dein erstes Projekt**](docs/first-project.md) · [Dokumentation](https://dennis-otto.github.io/promptline/) · [Änderungen](CHANGELOG.md) · [💛 Unterstützen](https://github.com/sponsors/Dennis-Otto) · [English](README.md)<br>
Die Anleitungen hinter den Links und einige der Bilder gibt es bisher nur auf Englisch.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/clock.de.dark.gif">
  <img src="docs/images/screenshots/clock.de.gif" alt="Aus einer einzigen Nachricht zeichnet der Chat den Bausatz einer astronomischen Uhr auf die Arbeitsfläche eines X1: Zifferblatt, Räder, Pendel und Zeiger, danach in Birkensperrholz gezeigt." width="1024">
</picture>

*Eine Nachricht, mehr als 120 Schritte des Agenten: der Bausatz einer astronomischen Uhr auf den 615 × 320 mm eines X1, in Birkensperrholz, mit Rädern, die ineinandergreifen. Er ist das Beispielprojekt der App.*

</div>

## Was du damit machen kannst

**[Eine Werkzeugkiste, die du in 3D zerlegst](docs/3d.md)**, bevor du sie schneidest, und **[eine Laterne, fotografiert für deinen Shop](docs/3d.md#product-pictures)**, bevor es sie gibt:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/apart.dark.gif">
  <img src="docs/images/screenshots/apart.gif" alt="Eine Werkzeugkiste aus Pappel in der 3D-Ansicht: Ein Schieberegler nimmt ihre sechs Platten auseinander, sie dreht sich und setzt sich wieder zusammen." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/product.dark.png">
  <img src="docs/images/screenshots/product.jpg" alt="Ein Produktbild einer Laterne aus Nussbaum, die Wände ein Gitter aus Sternen, die Verbindungen dunkel vom Laser." width="400">
</picture>

**[Eine Armillarsphäre in einem K9-Kristall](docs/xtool-devices.md#inside-a-crystal)** und **[die Montageanleitung, die zu einer Box gehört](docs/3d.md#assembly-guides)**:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/crystal.dark.gif">
  <img src="docs/images/screenshots/crystal.gif" alt="Ein Kristallblock dreht sich einmal: darin eine Armillarsphäre aus winzigen Punkten, darunter 50° N, an den Kanten seine Maße in mm." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/guide.dark.png">
  <img src="docs/images/screenshots/guide.png" alt="Zwei Seiten einer Montageanleitung: das Deckblatt mit der fertigen Box und Schritte mit den neuen Teilen in Blau und mit Pfeilen." width="400">
</picture>

**[Sticker für den C1](docs/xtool-devices.md#sticker-sheets)**, jeder mit einer Lasche zum Abziehen, und **[Schlüsselanhänger auf der Platte des O1](docs/xtool-devices.md#series-on-the-board)**, jeder dort bedruckt, wo er liegt:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/stickers.dark.png">
  <img src="docs/images/screenshots/stickers.png" alt="Ein Bogen runder Sticker mit Bergen im Sonnenuntergang, jeder mit einer Schnittlinie und einer kleinen Lasche, an der Ecke eine Passermarke." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/blanks.dark.png">
  <img src="docs/images/screenshots/blanks.png" alt="Schlüsselanhänger aus Ahorn, von Hand auf die Platte des O1 gelegt, jeder mit demselben Druck, gedreht, wie der Anhänger liegt." width="400">
</picture>

**[Ein Foto in jeder Rastermethode](docs/pictures.md#raster-engraving)**, bevor du es gravierst, und **[das alles auch auf dem Handy](docs/phone.md)**:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/compare.de.dark.png">
  <img src="docs/images/screenshots/compare.de.png" alt="Ein Foto von Bergen, auf Birke graviert, in acht Rastermethoden nebeneinander, von Graustufen bis Halbton." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/phone.dark.png">
  <img src="docs/images/screenshots/phone.png" alt="Drei Seiten von Promptline auf einem Handy: der Chat, der Deckel der Kiste, wie der Laser ihn macht, und die Kiste in 3D." width="400">
</picture>

## Was du brauchst, und was es kostet

Promptline kostet nichts und verlangt kein Konto.

- **Eine Maschine:** ein xTool X1, O1 oder C1. Entwerfen, prüfen und in 3D ansehen kannst du auch schon, bevor du eine hast.
- **Einen Computer:** Windows 10 oder neuer, 64 Bit, macOS 13 oder neuer oder Linux auf einem x86-64-Prozessor.
- **xTool Studio,** das den Auftrag ausführt. xTool bietet es [für Windows und macOS an, nicht für Linux](https://support.xtool.com/article/2403). Unter Linux schreibt *xTool-Dateien speichern …* das Projekt, und du öffnest es in xTool Studio auf einem anderen Computer.
- **Für den Chat eins von beiden:**
  - **Claude Code** mit einem bezahlten Abo von Claude, ab Pro. [Das kostenlose enthält es nicht](https://code.claude.com/docs/en/setup#authenticate).
  - **Codex,** angemeldet mit deinem ChatGPT. OpenAI sagt, [welches Abo wie viel enthält](https://learn.chatgpt.com/docs/pricing).

Der Chat verbraucht die Limits dieses Abos und sagt nach jeder Aufgabe, wie viel davon sie gebraucht hat. Ohne beides zeichnest du von Hand: Boxen mit Fingerzinken, Zahnräder, QR-Codes und die anderen Teile aus dem Menü **+**, das Verschachteln, die Prüfung, die 3D-Ansicht und die Übergabe an xTool Studio funktionieren alle auch so.

Mehr kostet nur, was du eigens verlangst, etwa neue Bilder über einen eigenen Schlüssel. Promptline [zeigt ihren Preis und hält dein Budget ein](docs/pictures.md#what-pictures-cost).

## Was es kann

xTool Studio steuert die Maschine, in Promptline entsteht der Entwurf: Du sagst, was du machen möchtest, der Agent zeichnet es auf die Zeichenfläche, und du arbeitest von Hand weiter. Was Promptline übergibt, ist bereit für die Maschine.

- **Für xTool gemacht.** Die Arbeitsfläche ist der Arbeitsbereich deiner Maschine, und jede Ebene trägt ihren Prozess und ihre Werte. *In xTool Studio öffnen* übergibt jede Platte als Projekt und fragt vorher, wenn einer Ebene Leistung und Geschwindigkeit fehlen ([xTool-Geräte](docs/xtool-devices.md)).
- **Der Chat zeichnet, du entscheidest.** Schreib oder [diktiere](docs/check-and-chat.md#dictate-a-message), schick Fotos, PDFs oder eine Skizze, lenk den Agenten, während er arbeitet, und behalte jede Antwort oder nimm sie zurück ([die Prüfung und der Chat](docs/check-and-chat.md)).
- **Parametrisch wie in CAD.** Parameter, Formeln, Bedingungen, Fingerzinken, Zahnräder und Scharniere: Du änderst eine Zahl, und aus 4 mm werden 6 mm ([parametrisch entwerfen](docs/parametric.md)).
- **Geprüft, bevor es brennt.** Offene Konturen, doppelte Linien, zu dünne Stege und Löcher, die nicht zu ihren Stiften passen: Ein Klick zeigt jede Stelle auf der Zeichenfläche ([die Prüfung](docs/check-and-chat.md)).
- **In 3D, bevor du schneidest.** Dreh das zusammengesetzte Stück, nimm es auseinander und hol dir eine Montageanleitung als PDF und Produktbilder für deinen Shop, auch von Tassen, Kristallen und Nachtlichtern, und eine Vorschau, die dein Kunde freigibt ([in 3D](docs/3d.md)).
- **Vom Satz zum Bausatz.** *Ein Vogelhaus für Meisen, 20 cm hoch*: Der Chat sagt, wo die Bretter sitzen, und Promptline macht die Zinken, Zapfen und Schlitze, legt die Teile auf Platten und setzt sie in 3D zusammen ([mit deinen Worten](docs/3d.md#a-piece-of-boards-in-your-words)).
- **Vom 3D-Modell zum Bausatz.** Zieh eine STL oder eine 3MF ins Fenster: Promptline zerlegt sie in Bretter mit Zinken und Schlitzen oder in Schichten ([ein 3D-Modell in flachen Teilen](docs/3d.md#a-3d-model-in-flat-parts)).
- **Schlägt für dich nach.** Schick dem Chat einen Link oder frag, wie groß ein Raspberry Pi ist: Er sucht im Web, liest Seiten samt ihren Plänen und Bildern und nennt seine Quelle ([Recherche im Web](docs/check-and-chat.md#research-on-the-web)).
- **Im Kristall.** Fotos, Texte und 3D-Modelle als Punktwolke in K9-Glas, für den X1 mit seinem UV-Modul ([im Kristall](docs/xtool-devices.md#inside-a-crystal)).
- **Rund um einen Becher.** Tassen, Becher und Flaschen, aufrecht gezeichnet, wie sie stehen, für den Drehaufsatz des O1 und, noch experimentell, den des X1 ([rund um einen Becher](docs/xtool-devices.md#round-a-cup-on-the-x1)). Ein Bild läuft ganz herum, und niemand sieht, wo es anfängt ([ganz herum](docs/pictures.md#all-the-way-round-a-cup)).
- **Drucken und schneiden.** Jedes Werkzeug des C1 und Drucke des O1 in mehreren Durchgängen, ausgeschnitten vom X1 oder vom C1. Einiges davon ist experimentell ([auf mehreren Geräten](docs/xtool-devices.md#a-project-on-several-devices)), und eine Anleitung führt dich durch [einen Test an deinen eigenen Geräten](docs/xtool-devices.md#a-checklist-for-the-first-tests).
- **Kleine Serien.** Namen und Bestellungen aus einer Liste, auf so viele Platten verschachtelt, wie sie brauchen, mit der Zeit, dem Preis und einem Angebot als PDF ([kleine Serien](docs/features.md#small-production)). Ein Auftragsbuch weiß, was fällig ist und welche Datei wirklich mit welchen Werten gelaufen ist ([Aufträge](docs/orders.md)).
- **Deine Werkstatt im Blick.** Becher, Kristalle und Schiefertafeln einmal gemessen und mit einem Klick genommen, dazu ein Lager, das deine Platten und Reste kennt, einen kleinen Auftrag auf den kleinsten passenden Rest legt und sagt, was du nachkaufen musst ([deine Rohlinge](docs/editor.md#your-blanks), [dein Lager](docs/editor.md#your-stock)).
- **Bilder, die sich gut gravieren.** Motive freistellen, Strichzeichnungen machen, Text erkennen und jede Rastermethode vergleichen, alles auf deinem Computer. *Druck das vollflächig auf die Leinwand* füllt sie von Rand zu Rand ([Bilder](docs/pictures.md)).
- **Ein Schild für jede Familie.** Den Namen in einem fertigen Design markieren, und Promptline zeichnet einen anderen an seine Stelle, im selben Stil, während alles übrige genau so bleibt ([ein anderer Name im Design](docs/pictures.md#another-name-in-a-design)). Eine ganze Liste von Namen geht genauso: nebeneinander durchlesen, dann auf die Platten legen ([viele Namen](docs/pictures.md#many-names-in-a-design)).
- **Auf dem Handy.** Der Chat, die Zeichenfläche und das Livebild des X1 in deinem Heimnetz, gekoppelt mit einem QR-Code ([auf dem Handy](docs/phone.md)).
- **Für deine anderen Agenten.** Ein MCP-Server gibt Claude Code im Terminal, Claude Desktop und Cursor die Werkzeuge des Chats ([Agenten über MCP](docs/mcp.md)).

[Was Promptline kann](docs/features.md) beschreibt alles davon, Thema für Thema.

## In Aktion

### Eine Kiste, die ihrem Material folgt

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/box.dark.gif">
  <img src="docs/images/screenshots/box.gif" alt="Der Chat zeichnet eine Werkzeugkiste mit Fingerzinken, Windrose und Schild, legt ihre Platten auf den X1 und macht sie für dickeres Sperrholz neu." width="1024">
</picture>

Eine Kiste von 220 × 140 × 90 mm aus 4 mm Pappel, mit einer Windrose auf dem Deckel, einem Schild auf der Vorderseite und Grifflöchern in den Seiten. *Mach sie für 6 mm Pappel* ändert eine einzige Zahl: Jeder Zinken wird neu gezeichnet, die Außenmaße bleiben, und die Windrose sitzt weiter in der Mitte des Deckels.

### Ein 3D-Modell, das zum Bausatz wird

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/flat-parts.dark.gif">
  <img src="docs/images/screenshots/flat-parts.gif" alt="Ein Vogelhaus, dem Chat als 3D-Modell geschickt, zerlegt in sieben Bretter mit Zinken auf der Platte des X1, die sich danach in der 3D-Ansicht zusammensetzen." width="1024">
</picture>

Schick eine 3MF, eine STL oder eine andere 3D-Datei, etwa ein Modell, das Claude in seiner App gebaut hat, und Promptline zerlegt sie in Bretter für den Laser. Das Modell hatte keine Verbindungen: Wo sich zwei Bretter trafen, bekamen beide Zinken ([ein 3D-Modell in flachen Teilen](docs/3d.md#a-3d-model-in-flat-parts)).

### Ein 3D-Modell, das zu Papier wird

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/papercraft.dark.gif">
  <img src="docs/images/screenshots/papercraft.gif" alt="Ein Lampenschirm, dem Chat als OBJ-Datei geschickt, in ein Stück aufgefaltet, mit farbigen Flächen, Laschen, Falzen und nummerierten Kanten, auf der Matte des C1." width="1024">
</picture>

Schick dem Chat eine OBJ oder eine andere 3D-Datei, und er faltet sie auf, in so wenige Stücke, wie auf die Matte des C1 passen: jede Fläche in ihrer Farbe, Laschen zum Kleben, Falze zum Falten und dieselbe Nummer auf beiden Seiten jeder Kante ([Papercraft aus 3D](docs/xtool-devices.md#papercraft-from-3d)).

### Eine Serie für einen ganzen Makerspace, und was sie kostet

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/series.dark.gif">
  <img src="docs/images/screenshots/series.gif" alt="Der Chat entwirft einen sechseckigen Schlüsselanhänger, macht einen für jeden von vierzig Namen, verteilt sie auf dem X1 und antwortet mit einer Tabelle, was die Platte kostet." width="1024">
</picture>

Ein Entwurf mit `{Name}` in seinem Text, eine Kopie für jeden von vierzig Namen, auf der Platte verteilt, und der Preis als Tabelle: Material, Laserzeit, Einrichtung, die Summe mit ihrem Aufschlag und der Preis für einen Schlüsselanhänger. *Angebot …* macht daraus ein Angebot als PDF ([ein Angebot für einen Auftrag](docs/xtool-devices.md#a-quote-for-a-job)).

### So, wie der Laser es macht

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/look.de.dark.png">
  <img src="docs/images/screenshots/look.de.png" alt="Die Uhr in der Materialvorschau, auf Birkensperrholz mit seiner Maserung, daneben die Ebenen mit ihren Prozessen, Leistung, Tempo und Durchgängen." width="1280">
</picture>

Die Materialvorschau zeigt den Entwurf, wie er vom Bett kommt: die Farbe und die Maserung des Materials und jede Gravur in ihrem Grauton. Die Ebenen tragen den Prozess und die Werte der Maschine.

Mehr Bilder findest du in den Anleitungen: [das Zahlenschloss](docs/3d.md#hinges-latches-and-locks), [die Prüfung](docs/check-and-chat.md#findings-with-their-places), [das Livebild unter dem Entwurf](docs/xtool-devices.md#live-video), [Folie in Farben](docs/xtool-devices.md#vinyl-in-colours) und [drei Entwürfe zur Auswahl](docs/check-and-chat.md#drafts-to-choose-from).

## So funktioniert es

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/diagrams/from-a-message-to-the-machine.de.dark.svg">
  <img src="docs/images/diagrams/from-a-message-to-the-machine.de.svg" alt="Von der Nachricht zur Maschine: Du beschreibst das Teil im Chat, mit Worten, einem Foto oder einer Skizze, am Computer oder auf dem Handy. Claude Code oder Codex zeichnet es über dein eigenes Abo mit den Werkzeugen von Promptline auf die Zeichenfläche, parametrisch und in Millimetern, und du arbeitest von Hand weiter. Die Prüfung für die Maschine findet, was schiefgehen würde, und der Agent behebt es. Das Stück zeigt sich in 3D, bevor es geschnitten wird, in Promptline zusammengesetzt oder in SolidCraft gebaut. „In xTool Studio öffnen“ übergibt jede Platte mit dem Prozess und den Einstellungen jeder Ebene, und xTool Studio führt den Auftrag auf dem X1, dem O1 oder dem C1 aus.">
</picture>

### Promptline und xTool Studio

| Promptline | xTool Studio |
| --- | --- |
| Entwerfen mit der KI und von Hand, parametrische Teile, Nachzeichnen, Bilder, das Modell in 3D | die Maschine steuern, ihre Kamera und das Ausrichten auf dem Material |
| der Prozess jeder Ebene: Schneiden, Ritzen, Gravieren, Drucken, Drucken & schneiden, und das Modul des X1 | Leistung, Tempo und Durchgänge für jedes Material, fein abgestimmt, dazu das Weiß und der Lack des O1 |
| die Prüfung für die Maschine: Schnittfuge, offene Konturen, der Arbeitsbereich | die Vorschau, der Fokus und der Start des Auftrags |
| die Übergabe: ein Projekt für xTool Studio je Platte, oder SVG und DXF in mm | der Import, das Material, der Auftrag |

[Entscheidung 0031](docs/decisions/0031-promptline-complements-xtool-studio.md) hält fest, warum Promptline den Auftrag xTool Studio überlässt.

## Installation

Lade aus dem [neuesten Release](https://github.com/Dennis-Otto/promptline/releases/latest) das Installationsprogramm für dein System herunter:

- **Windows:** die Datei, die auf `.exe` endet
- **macOS:** `mac-arm64.dmg` für Apple Silicon (M1 und neuer), `mac-x64.dmg` für Intel
- **Linux:** die Datei, die auf `.AppImage` endet

Die Dateien sind noch nicht von Microsoft oder Apple signiert, darum warnt dein System einmal davor. [Was du dann anklickst](docs/releases.md#open-an-unsigned-installer), steht in der Anleitung. Die installierte App aktualisiert sich aus jedem neuen Release selbst; unter macOS lädst du das Update von Hand herunter, bis sie signiert ist.

Der Chat braucht [Claude Code](https://code.claude.com/docs/en/setup) oder [Codex](https://github.com/openai/codex). Fehlt Claude Code, bietet der erste Start an, es zu installieren und dich anzumelden, in einem Terminal, bei dem du zusiehst. Promptline startet beide nur mit seinen eigenen Werkzeugen; das [Konzept](docs/concept.md) erklärt, wie.

[SolidCraft](https://github.com/tangency-labs/solidcraft), eine kostenlose CAD-App, brauchst du nicht unbedingt: Mit ihr neben Promptline [baut der Chat die Platten auch als CAD-Modell](docs/3d.md#build-the-design-in-solidcraft).

Aus dem Code startest du es so, in einem Fenster von Electron, mit Node 24 oder neuer:

```sh
npm ci --ignore-scripts
npm start
```

## Erste Schritte

1. Starte Promptline. Beim ersten Start richtest du es in einem einzigen Fenster ein, in dem alles schon ausgewählt ist: die Sprache, deine Maschine und ob Claude Code oder Codex bereit ist.
2. Ein neuer Tab fragt *Was möchtest du machen?*: Schreib es in den Chat oder nimm eine der Ideen. *Beispielprojekt öffnen* zeigt einen fertigen Entwurf.

    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/start.de.dark.png">
      <img src="docs/images/screenshots/start.de.png" alt="Die Startseite eines neuen Tabs: Was möchtest du machen?, Ideen für den Chat, Teile, die sofort da sind, und das Beispielprojekt." width="1280">
    </picture>

3. Sprich mit dem Chat, bis der Entwurf stimmt, und ändere von Hand, was du möchtest. Kopple deine Maschine im Fenster *xTool-Geräte*, damit ein Foto oder ein Scan des Materials unter der Zeichnung liegt.
4. Ist der Entwurf fertig, bringt ihn *In xTool Studio öffnen* in der Titelleiste nach xTool Studio, wo du den Auftrag startest.

[Dein erstes Projekt](docs/first-project.md) führt Schritt für Schritt durch eine Box, mit dem Chat oder von Hand. Ein gespeichertes Projekt, eine Datei `.promptline`, öffnet sich mit einem Doppelklick. Um dem Agenten vom Handy aus zu schreiben, wähle **Ablage > Handy …** und scanne den QR-Code.

## Neuigkeiten

- **[1.53](https://github.com/Dennis-Otto/promptline/releases/tag/v1.53.0):** ein Teil, das größer ist als die Maschine, in Stücken, die zusammenpassen, Geräte, die Promptline unter einer neuen Adresse wiederfindet, und ein beschädigtes Projekt, das sich mit allem öffnet, was davon noch da ist.
- **[1.52](https://github.com/Dennis-Otto/promptline/releases/tag/v1.52.0):** SVG und DXF, die beim Import wissen, was geschnitten, geritzt und graviert wird, ein Bausatz, der sich der Dicke deines Bretts anpasst, und die Schnittfuge jedes Lasermoduls.
- **[1.51](https://github.com/Dennis-Otto/promptline/releases/tag/v1.51.0):** Claude Code, installiert aus der Einrichtung heraus, eine Vorschau, während aus einem Bild Linien für den Laser werden, und Schaltflächen, an denen ihr Name steht.
- **[1.50](https://github.com/Dennis-Otto/promptline/releases/tag/v1.50.0):** frühere Versionen eines Projekts, eine Prüfung, die Fehler mit einem Klick behebt, Blöcke einer DXF, Rechnungen und Einheiten in jedem Längenfeld und Maße, die du auf dem Handy nimmst.
- **[1.49](https://github.com/Dennis-Otto/promptline/releases/tag/v1.49.0):** ein Bausatz aus Brettern nach einem einzigen Satz, ein 3D-Modell, das in flache Teile zerfällt, Recherche im Web, runde Becher auf dem X1 und ein geführter Test deiner eigenen Geräte.
- **[1.48](https://github.com/Dennis-Otto/promptline/releases/tag/v1.48.0):** eine Seite für jede Aufgabe auf der Website, eine Prüfung auf Markierungen, die der Laser über einen Schnitt brennt, und Kapitel in Montageanleitungen.

[Die Roadmap](docs/roadmap.md) erzählt, was jede Version gebracht hat und was als Nächstes kommt, und [CHANGELOG.md](CHANGELOG.md) nennt jede Änderung.

## Dokumentation

Auf der [Website](https://dennis-otto.github.io/promptline/) stehen alle Anleitungen:

- **Loslegen:** [was Promptline kann](docs/features.md), [dein erstes Projekt](docs/first-project.md) und [wenn etwas nicht klappt](docs/troubleshooting.md)
- **Zeichnen:** [von Hand arbeiten](docs/editor.md) mit jedem Tastenkürzel, [parametrisch entwerfen](docs/parametric.md), [Bilder](docs/pictures.md), [in 3D, bevor du schneidest](docs/3d.md) und [eine Bibliothek auf jedem Rechner](docs/library.md)
- **Chatten:** [die Prüfung und der Chat](docs/check-and-chat.md), [auf dem Handy](docs/phone.md) und [Agenten über MCP](docs/mcp.md)
- **Herstellen:** [xTool-Geräte](docs/xtool-devices.md), mit [Platten](docs/xtool-devices.md#several-plates), [Materialtests](docs/xtool-devices.md#material-tests), [Kristall](docs/xtool-devices.md#inside-a-crystal), [Bechern](docs/xtool-devices.md#round-a-cup-on-the-x1) und [dem C1](docs/xtool-devices.md#cutting-on-the-c1)
- **Hintergründe:** [Konzept](docs/concept.md), [Geschwindigkeit](docs/performance.md), [Sicherheitskonzept](docs/security.md), [Releases und Installation](docs/releases.md), [Roadmap](docs/roadmap.md) und [Entscheidungen](docs/decisions/README.md)

## Entwicklung

[![Testabdeckung 100 %](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](CONTRIBUTING.md)
[![CodeQL](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Dennis-Otto/promptline/badge)](https://scorecard.dev/viewer/?uri=github.com/Dennis-Otto/promptline)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18179/badge)](https://www.bestpractices.dev/projects/18179)
[![OpenSSF Baseline](https://www.bestpractices.dev/projects/18179/baseline)](https://www.bestpractices.dev/projects/18179)
[![REUSE](https://api.reuse.software/badge/github.com/Dennis-Otto/promptline)](https://api.reuse.software/info/github.com/Dennis-Otto/promptline)
[![Issues: Triage durch den Issue-Assistenten](https://img.shields.io/badge/issues-triaged%20by%20issue%20assistant-blue)](https://dennis-otto.github.io/issue-assistant/)
[![Sponsern](https://img.shields.io/badge/sponsor-%E2%99%A5-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Dennis-Otto)

Jede Änderung kommt über einen Pull Request, dessen Titel den [Conventional Commits](https://www.conventionalcommits.org/) folgt, mit Commits, die ein Sign-off (`git commit -s`) und eine Signatur (`git commit -S`) haben. Die Prüfungen der CI laufen auf deinem Rechner mit

```sh
bash scripts/check.sh
```

[CONTRIBUTING.md](CONTRIBUTING.md) erklärt die Einrichtung und die Regeln. Die Bilder dieser Seite kommen aus der App selbst: `bash scripts/screenshots.sh` baut sie in einem Container und lässt einen Stellvertreter von Claude Code mit den echten Werkzeugen zeichnen, Szene für Szene, wie [test/pictures/scenes.mjs](test/pictures/scenes.mjs) sie erzählt. Das Diagramm ist ein Bild seiner Mermaid-Quelle in [docs/diagrams/](docs/diagrams/from-a-message-to-the-machine.de.mmd), das `bash scripts/diagrams.sh` zeichnet.

## Releases

Der Release-Bot hält einen Pull Request für das nächste Release offen, mit der Version und den Änderungen aus den gemergten Pull Requests. Sein Merge veröffentlicht das Release mit den Installationsprogrammen, der SBOM und einer signierten Provenance; [CHANGELOG.md](CHANGELOG.md) nennt jede Änderung.

## Hilfe und Sicherheit

Fragen und Probleme: siehe [SUPPORT.md](SUPPORT.md). *Problem melden …* im Menü von Promptline kopiert die letzten Fehler für einen Bericht, ohne Pfade, Adressen oder Seriennummern. Sicherheitslücken melde bitte vertraulich, wie [SECURITY.md](SECURITY.md) es beschreibt.

## Lizenz

AGPL-3.0-or-later; siehe [LICENSE](LICENSE). Jede Datei nennt ihre Lizenz in der maschinenlesbaren Form von [REUSE](https://reuse.software). xTool, xTool Studio, X1, O1 und C1 sind Namen von xTool; Promptline wird von xTool weder hergestellt noch unterstützt.
