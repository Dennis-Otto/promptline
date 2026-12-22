/**
 * The price of the job in the inspector, with nothing selected: a field of the
 * quantity, and what the material, the time of the laser and the setup cost, the
 * markup on them, and the price per piece and in all. A plain function, so that the
 * tests run it.
 */
import { spokenTime } from "../shared/document/job.ts";
import type { Price } from "../shared/document/price.ts";
import { deviceName } from "../shared/document/steps.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** An amount of money, such as "12.50 €". */
export function euros(value: number, locale: Locale = "en"): string {
  return `${formatNumber(locale, value.toFixed(2))} €`;
}

/** The price as HTML, in the language. */
export function priceHtml(price: Price, locale: Locale = "en"): string {
  const text = textOf(locale);
  // The time of each device where the O1 or the C1 makes any of it, and the ink.
  const time: [string, number][] = price.devices
    ? [
        ...price.devices.map((device): [string, number] => {
          const time = spokenTime(device.seconds);
          const name = deviceName(device.device);
          return [
            // A machine not of xTool's, such as the user's own, is a laser.
            name
              ? text("price.device", { device: name, time })
              : `${text("price.laser")} (${time})`,
            (device.cost - device.ink) * price.quantity,
          ];
        }),
        ...(price.ink > 0
          ? [
              [text("price.ink"), price.ink * price.quantity] as [
                string,
                number,
              ],
            ]
          : []),
      ]
    : [[text("price.laser"), price.laser * price.quantity]];
  const costs: [string, number][] = [
    [text("price.material"), price.material * price.quantity],
    ...time,
    [text("price.setup"), price.setup],
  ];
  // The markup is what the total has over the amounts above it as they show, so that
  // they add up to the cent.
  const cents = (value: number) => Number(value.toFixed(2));
  const shown = costs.reduce((sum, [, cost]) => sum + cents(cost), 0);
  const rows: [string, string][] = [
    ...costs.map(([label, cost]): [string, string] => [
      label,
      euros(cost, locale),
    ]),
    ...(price.margin > 0
      ? [
          [
            text("quote.margin", { rate: formatNumber(locale, price.margin) }),
            euros(cents(cents(price.total) - shown), locale),
          ] as [string, string],
        ]
      : []),
    [text("price.each"), euros(price.each, locale)],
    [text("price.total"), euros(price.total, locale)],
  ];
  return (
    `<div class="price"><span class="title">${escapeHtml(text("price.title"))}</span>` +
    `<label class="field"><span class="label">${escapeHtml(text("price.quantity"))}</span>` +
    `<input name="quantity" value="${price.quantity}" inputmode="numeric" autocomplete="off"></label>` +
    `<dl>${rows.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl></div>`
  );
}
