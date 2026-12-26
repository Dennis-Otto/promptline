// The styles of the window and of the phone, as text: what holds for every rule of them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  accentProperties,
  contrast,
  DARK_GROUND,
  LIGHT_GROUND,
  READABLE,
} from "../src/renderer/accent.ts";

const RENDERER = path.join(import.meta.dirname, "..", "src", "renderer");
const read = (...file: string[]) =>
  readFileSync(path.join(RENDERER, ...file), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
const STYLES = {
  window: read("style.css"),
  phone: read("phone", "phone.css"),
};

/** The body of the rule of a selector alone; "" for none. */
function bodyOf(css: string, selector: string): string {
  const rules = css.matchAll(/([^{}]+)\{([^{}]*)\}/g);
  for (const [, selectors, body] of rules) {
    if ((selectors as string).trim() === selector) {
      return (body as string).trim();
    }
  }
  return "";
}

const DARK = "@media (prefers-color-scheme: dark)";
type Properties = ReadonlyMap<string, string>;
type Paint = { readonly rgb: readonly number[]; readonly alpha: number };

/** The custom properties of a style in the light or the dark look. */
function propertiesOf(css: string, dark: boolean): Properties {
  const [light, rest] = css.split(DARK) as [string, string];
  const rooted = (part: string) =>
    [...part.matchAll(/:root\s*\{([^{}]*)\}/g)].flatMap(([, body]) =>
      [...(body as string).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
        ([, name, value]) => [name as string, value as string] as const,
      ),
    );
  return new Map([
    ...rooted(light),
    ...(dark ? rooted(rest.slice(0, rest.indexOf("}") + 1)) : []),
  ]);
}

/** A colour of a style, with what it leaves clear. */
function paintOf(value: string, properties: Properties): Paint {
  const named = /^var\((--[\w-]+)\)$/.exec(value);
  if (named) {
    const found = properties.get(named[1] as string);
    assert.ok(found, `${named[1]} is defined nowhere.`);
    return paintOf(found, properties);
  }
  const hex = /^#([0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    return {
      rgb: [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)),
      alpha: 1,
    };
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ (\d+)%)?\)$/.exec(value);
  if (rgb) {
    return {
      rgb: rgb.slice(1, 4).map(Number),
      alpha: rgb[4] === undefined ? 1 : Number(rgb[4]) / 100,
    };
  }
  const tint = /^color-mix\(in srgb, (.+) (\d+)%, transparent\)$/.exec(value);
  assert.ok(tint, `The test reads no colour like ${value}.`);
  return {
    rgb: paintOf(tint[1] as string, properties).rgb,
    alpha: Number(tint[2]) / 100,
  };
}

/** What shows of colours one over the other, the lowest first, as a hex colour. */
function shown(properties: Properties, ...layers: string[]): string {
  const [ground, ...over] = layers.map((each) => paintOf(each, properties));
  let rgb = (ground as Paint).rgb;
  for (const paint of over) {
    rgb = rgb.map(
      (value, at) =>
        value * (1 - paint.alpha) + (paint.rgb[at] as number) * paint.alpha,
    );
  }
  return `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

/** Holds words readable on each of the grounds, in the look of the properties. */
function readable(
  properties: Properties,
  words: readonly string[],
  grounds: readonly (readonly string[])[],
  look: string,
  least = READABLE,
) {
  for (const ground of grounds) {
    for (const word of words) {
      const found = contrast(
        shown(properties, ...ground, word),
        shown(properties, ...ground),
      );
      assert.ok(
        found >= least,
        `${word} on ${ground.join(" under ")} has a contrast of ${found.toFixed(2)} in the ${look} look.`,
      );
    }
  }
}

describe("the colours of the words", () => {
  it("can be read in the window, on a sheet and on a filled row of it, light and dark", () => {
    for (const look of ["light", "dark"]) {
      const properties = propertiesOf(STYLES.window, look === "dark");
      const solid = ["var(--material-solid)"];
      const filled = [...solid, "var(--fill)"];
      assert.equal(
        shown(properties, ...filled),
        look === "dark" ? DARK_GROUND : LIGHT_GROUND,
      );
      const words = [
        "--text",
        "--text-secondary",
        "--accent-text",
        "--danger",
        "--warning",
        "--ok",
        "--process-cut",
        "--process-score",
        "--process-engrave",
        "--process-print",
        "--helper",
      ].map((name) => `var(${name})`);
      readable(properties, words, [solid, filled], look);
      // An error of the chat and of the guide on its own red, a place on its own blue.
      const tint = (name: string, share: number) => [
        ...solid,
        `color-mix(in srgb, var(${name}) ${share}%, transparent)`,
      ];
      readable(
        properties,
        ["var(--danger)"],
        [tint("--danger", 12), tint("--danger", 14)],
        look,
      );
      readable(
        properties,
        ["var(--accent-text)"],
        [tint("--accent", 14)],
        look,
      );
      readable(properties, ["var(--on-accent)"], [["var(--accent)"]], look);
      // On the sidebar, whose material lets the drawing shine through: over a black
      // engraving and over white paper, on a filled row of it as well.
      const glass = ["#000000", "#ffffff"].flatMap((drawing) => [
        [drawing, "var(--material)"],
        [drawing, "var(--material)", "var(--fill)"],
      ]);
      readable(
        properties,
        ["var(--text)", "var(--text-secondary)"],
        glass,
        look,
      );
      // The ring of the focus, as a control: 3 to 1.
      readable(
        properties,
        ["color-mix(in srgb, var(--accent-text) 80%, transparent)"],
        [solid, filled],
        look,
        3,
      );
      assert.match(
        bodyOf(STYLES.window, "button:where(:focus-visible)"),
        /outline: 3px solid color-mix\(in srgb, var\(--accent-text\) 80%, transparent\);/,
      );
    }
  });

  it("can be read on the phone, on its page, its bars and its messages, light and dark", () => {
    for (const look of ["light", "dark"]) {
      const properties = propertiesOf(STYLES.phone, look === "dark");
      const grounds = [["var(--bg)"], ["var(--panel)"], ["var(--agent)"]];
      readable(
        properties,
        ["var(--text)", "var(--muted)", "var(--accent-text)"],
        grounds,
        look,
      );
      readable(
        properties,
        ["var(--failure)"],
        [["var(--bg)"], ["var(--panel)"]],
        look,
      );
      readable(
        properties,
        ["var(--user-text)"],
        [["var(--user)"], ["var(--accent)"], ["var(--stop)"], ["var(--done)"]],
        look,
      );
      // The dots, as controls: 3 to 1.
      readable(
        properties,
        ["var(--fine)", "var(--coming)", "var(--failure)"],
        [["var(--bg)"], ["var(--panel)"]],
        look,
        3,
      );
    }
    // The accent as an area, never as the colour of words, which is a darker one.
    assert.doesNotMatch(STYLES.phone, /[;{\s]color: var\(--accent\);/);
  });

  it("stand in the window in a fixed colour only on a ground of their own", () => {
    for (const [, selectors, body] of STYLES.window.matchAll(
      /([^{}]+)\{([^{}]*)\}/g,
    )) {
      const fixed = /(?:^|[;\s])color:\s*(white|#[0-9a-f]+|rgb\([^)]*\))/i.exec(
        body as string,
      );
      assert.ok(
        !fixed ||
          /background(-color)?:/.test(body as string) ||
          OWN_GROUND.some((each) => (selectors as string).includes(each)),
        `${(selectors as string).trim()} has the fixed colour ${fixed?.[1]}, which the other look doesn't change.`,
      );
      assert.ok(
        !/background:\s*var\(--accent\)/.test(body as string) ||
          !/(?:^|[;\s])color:\s*(white|#fff)/.test(body as string),
        `${(selectors as string).trim()} is white on the accent, which may be yellow: var(--on-accent).`,
      );
    }
  });

  it("can be read on the accent of any system, and in it", () => {
    for (const accent of [
      "#0a84ff",
      "#ffb900",
      "#ffc600",
      "#0078d4",
      "#ff2d55",
      "#8e8e93",
      "#34c759",
      "#000000",
      "#ffffff",
    ]) {
      const made = accentProperties(accent) as Record<
        "--accent" | "--on-accent" | "--accent-on-light" | "--accent-on-dark",
        string
      >;
      for (const [words, ground] of [
        [made["--on-accent"], made["--accent"]],
        [made["--accent-on-light"], LIGHT_GROUND],
        [made["--accent-on-dark"], DARK_GROUND],
      ] as const) {
        const found = contrast(words, ground);
        assert.ok(
          found >= READABLE,
          `${words} on ${ground}, of the accent ${accent}: ${found.toFixed(2)}.`,
        );
      }
    }
    // Black words on a light accent, which stays as it is; white on the others.
    assert.equal(accentProperties("#ffb900")["--on-accent"], "#1d1d1f");
    assert.equal(accentProperties("#ffb900")["--accent"], "#ffb900");
    assert.equal(accentProperties("#0078d4")["--on-accent"], "#ffffff");
    // The style brings what the accent of Promptline itself gives.
    const own = propertiesOf(STYLES.window, false);
    for (const [name, value] of Object.entries(accentProperties("#0a84ff"))) {
      assert.equal(own.get(name), value);
    }
  });
});

/** Parts whose ground another rule gives them: pictures, and the whole screen in black. */
const OWN_GROUND = [
  ".live-badge b",
  ".live-frame:fullscreen .live-note",
  ".sketch-type",
];

describe("the styles of the window and of the phone", () => {
  it("hide what is hidden, whatever display another rule gives it", () => {
    for (const [name, css] of Object.entries(STYLES)) {
      assert.equal(bodyOf(css, "[hidden]"), "display: none !important;", name);
    }
  });

  it("use no property that nothing defines", () => {
    // Those that the code sets on an element.
    const given = new Set([
      "--depth",
      "--level",
      "--sidebar-width",
      "--sketch-width",
      "--stage-height",
      "--stage-width",
      "--zoom",
      "--zoom-x",
      "--zoom-y",
    ]);
    for (const [name, css] of Object.entries(STYLES)) {
      const defined = new Set(
        [...css.matchAll(/(--[\w-]+):/g)].map(([, each]) => each),
      );
      const missing = [...css.matchAll(/var\((--[\w-]+)/g)]
        .map(([, each]) => each as string)
        .filter((each) => !defined.has(each) && !given.has(each));
      assert.deepEqual([...new Set(missing)], [], name);
    }
  });

  it("give every sheet of the window its look by one class", () => {
    // Not by a list of sheets that a new one is missing in, as two sheets were, which
    // came as wide as their longest line, with bare words for their buttons.
    const buttons = ".sheet :is(.sheet-buttons, .alert-buttons)";
    assert.match(bodyOf(STYLES.window, buttons), /display: flex/);
    assert.match(
      bodyOf(STYLES.window, `${buttons} button:is(.primary, .default)`),
      /background: var\(--accent\)/,
    );
    assert.match(bodyOf(STYLES.window, ".sheet"), /width: min\(440px/);
    const page = readFileSync(path.join(RENDERER, "index.html"), "utf8");
    const dialogs = [...page.matchAll(/<dialog\s([^>]*)>/g)].map(
      ([, attributes]) => ({
        id: /id="([^"]+)"/.exec(attributes as string)?.[1] ?? "",
        sheet: /class="glass sheet"/.test(attributes as string),
      }),
    );
    assert.ok(dialogs.length > 30);
    // A question, the search and the two with a × at their head are laid out apart.
    assert.deepEqual(
      dialogs
        .filter(({ sheet }) => !sheet)
        .map(({ id }) => id)
        .sort(),
      ["alert", "palette", "settings", "shortcuts"],
    );
  });

  it("frame what is chosen in the contrast themes of Windows, which take its ground away", () => {
    const [, forced = ""] = STYLES.window.split(
      "@media (forced-colors: active)",
    );
    const framed = [...forced.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
      ([, , body]) => /outline: 3px solid Highlight;/.test(body as string),
    )?.[1];
    for (const state of [
      '[aria-pressed="true"]',
      '[aria-selected="true"]',
      ".primary",
      ".default",
    ]) {
      assert.ok(framed?.includes(state), `${state} has no frame.`);
    }
    // A colour to choose is that colour, not the one of the theme.
    assert.match(forced, /\.swatch,[\s\S]*forced-color-adjust: none;/);
  });
});

describe("the width in the inspector", () => {
  it("has room for a value of a metre and its hundredths beside its chain, at the usual width of the sidebar", () => {
    const css = STYLES.window;
    const px = (selector: string, property: string) => {
      const value = new RegExp(`(?:^|;)\\s*${property}:\\s*(-?[\\d.]+)px`).exec(
        bodyOf(css, selector),
      )?.[1];
      assert.ok(value !== undefined, `${selector} has no ${property} in px.`);
      return Number(value);
    };
    const chained = "#panel-inspector .field:has(> .ratio)";
    // A column of the inspector at 320 px, half of a thin scroll bar less, and the "mm"
    // of the unit, as Chromium measures them with Segoe UI.
    const [column, unit] = [139 - 5, 16];
    const room =
      column -
      8 -
      px(".field:has(> .stepper)", "padding-right") -
      px(".field .label", "min-width") -
      px("#panel-inspector button.ratio", "width") -
      2 * px("#panel-inspector .field > .ratio", "margin-inline") -
      unit -
      3 * px(chained, "gap");
    // As wide as 1136.15 in the same font; 39 px, and 34 beside a scroll bar, before.
    assert.ok(room >= 45, `The value has ${room} px.`);
  });
});
