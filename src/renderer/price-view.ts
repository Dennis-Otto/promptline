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

/** The sign of a currency of three letters, such as € for EUR, else its code, such as CHF. */
export function currencySign(currency: string): string {
  const parts = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency,
  }).formatToParts(0);
  return (
    parts.find((part) => part.type === "currency") as Intl.NumberFormatPart
  ).value;
}

/** An amount of money, such as "12.50 €", in the currency of the settings. */
export function amount(
  value: number,
  currency: string,
  locale: Locale = "en",
): string {
  return `${formatNumber(locale, value.toFixed(2))} ${currencySign(currency)}`;
}

/** The price as HTML, in the language and the currency. */
export function priceHtml(
  price: Price,
  locale: Locale = "en",
  currency = "EUR",
): string {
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
      amount(cost, currency, locale),
    ]),
    ...(price.margin > 0
      ? [
          [
            text("quote.margin", { rate: formatNumber(locale, price.margin) }),
            amount(cents(cents(price.total) - shown), currency, locale),
          ] as [string, string],
        ]
      : []),
    [text("price.each"), amount(price.each, currency, locale)],
    [text("price.total"), amount(price.total, currency, locale)],
  ];
  return (
    `<div class="price"><span class="title">${escapeHtml(text("price.title"))}</span>` +
    `<label class="field"><span class="label">${escapeHtml(text("price.quantity"))}</span>` +
    `<input name="quantity" value="${price.quantity}" inputmode="numeric" autocomplete="off"></label>` +
    `<dl>${rows.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl></div>`
  );
}
