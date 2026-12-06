/**
 * The feature tree in the sidebar: the parameters with what each reads, then each
 * parametric object below those that it depends on, indented by how deep it lies, with
 * what it comes from in a line under its name. A click on an object selects it.
 */
import {
  Hexagon,
  type IconNode,
  Link2,
  PenTool,
  Sigma,
  Type,
  Variable,
} from "lucide";
import type { FeatureTree } from "../shared/document/features.ts";
import type { Id } from "../shared/document/model.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** The deepest indent, so that a long chain stays in the sidebar. */
const MAX_INDENT = 6;

/** The rows of the tree, the selected objects marked. */
export function featuresHtml(
  tree: FeatureTree,
  selection: readonly Id[] = [],
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  if (tree.parameters.length === 0 && tree.features.length === 0) {
    return `<li class="feature-empty hint">${escapeHtml(text("features.empty"))}</li>`;
  }
  const names = new Map(tree.features.map((each) => [each.id, each.name]));
  const parameters = tree.parameters.map(
    (parameter) =>
      `<li class="feature parameter"><span class="icon" aria-hidden="true">${iconSvg(Variable)}</span>` +
      `<span class="label">${escapeHtml(`${parameter.name} = ${parameter.expression}`)}</span>` +
      `<span class="detail">${escapeHtml(text("features.usedBy", { count: parameter.usedBy.length }))}</span></li>`,
  );
  const features = tree.features.map((feature) => {
    const icon: IconNode = feature.generated
      ? Hexagon
      : feature.type === "text"
        ? Type
        : feature.on.length > 0
          ? Link2
          : feature.formulas.length > 0
            ? Sigma
            : PenTool;
    const said = [
      text(`kind.${feature.type}` as MessageKey),
      ...(feature.box ? [text("features.box", { name: feature.box })] : []),
      ...(feature.parameters.length > 0
        ? [text("features.reads", { names: feature.parameters.join(", ") })]
        : []),
      ...(feature.constraints > 0
        ? [text("features.constraints", { count: feature.constraints })]
        : []),
      ...feature.on.map((each) =>
        text(`features.${each.relation}` as MessageKey, {
          name: names.get(each.id) as string,
        }),
      ),
    ];
    const selected = selection.includes(feature.id);
    return (
      `<li class="feature" style="--depth: ${Math.min(feature.depth, MAX_INDENT)}">` +
      `<button type="button" data-feature="${escapeHtml(feature.id)}"${selected ? ' aria-current="true"' : ""} title="${escapeHtml(text("features.select", { name: feature.name }))}">` +
      `<span class="icon" aria-hidden="true">${iconSvg(icon)}</span>` +
      `<span class="label">${escapeHtml(feature.name)}</span>` +
      `<span class="detail">${escapeHtml(said.join(" · "))}</span></button></li>`
    );
  });
  return [
    ...(parameters.length > 0
      ? [
          `<li class="feature-title">${escapeHtml(text("features.parameters"))}</li>`,
          ...parameters,
        ]
      : []),
    ...(features.length > 0
      ? [
          `<li class="feature-title">${escapeHtml(text("features.objects"))}</li>`,
          ...features,
        ]
      : []),
  ].join("");
}
