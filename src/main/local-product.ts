/**
 * "Mach ein Produktbild" and "make a preview to approve" in the chat, which need no
 * agent: the picture of what the drawing is made into, and the page that its customer
 * approves, drawn here as the sheets of the window draw them. What asks for more, such
 * as a colour, a price or a customer, goes to the agent. Plain functions, so that the
 * tests run them without the chat.
 */
import type { ObjectReference } from "../shared/attachments.ts";
import type { Document } from "../shared/document/model.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { goodsName } from "../shared/product/approval.ts";
import { goodsKind } from "../shared/product/goods.ts";
import type { LocalRequest } from "./local-turn.ts";
import { MOST_WORDS, wordsOf } from "./local-words.ts";

/** The words that ask for a product picture, and for the page to approve, each set in any order. */
const ASKS: readonly {
  readonly tool: "render_product" | "make_approval_sheet";
  readonly words: readonly string[];
}[] = [
  ...["produktbild", "produktbilder", "produktfoto", "produktfotos"].map(
    (word) => ({ tool: "render_product" as const, words: [word] }),
  ),
  ...["picture", "pictures", "photo", "photos", "image", "shot"].map(
    (word) => ({ tool: "render_product" as const, words: ["product", word] }),
  ),
  ...[
    ["freigabe", "vorschau"],
    ["freigabevorschau"],
    ["freigabeblatt"],
    ["freigabeseite"],
    ["approval", "sheet"],
    ["approval", "page"],
    ["approval", "preview"],
    ["approve", "preview"],
    ["approve", "page"],
  ].map((words) => ({ tool: "make_approval_sheet" as const, words })),
];

/**
 * What such a message may have round it: politeness, articles, whom it is for, and the
 * verbs that only say "do". Any other word asks for more, which the agent answers.
 */
const ROUND = new Set(
  "bitte mal doch jetzt noch nun einmal kannst könntest du mir uns ein eine einen das den die der dem davon daraus hiervon von vom für zur zum als kunden kundin kunde mach mache machen erstelle erstellen erzeuge erzeugen zeig zeige zeichne ich brauche möchte hätte gern gerne please can could you me us a an the of it this that from make create draw show i need want would like for to my customer client".split(
    " ",
  ),
);

/** Whether a message only asks whether one is needed: "Brauche ich ein Produktbild?" */
function isQuestion(prompt: string, words: readonly string[]): boolean {
  return (
    /\?\s*$/.test(prompt) &&
    !words.some((word) => /^(?:kannst|könntest|can|could)$/.test(word))
  );
}

/**
 * What a message asks where it asks for a product picture or for the page to approve,
 * of the drawing as it is and nothing more; null for any other. A page of a drawing with
 * a picture in it the agent makes, which reads the names in the picture.
 */
export function productRequestOf(
  prompt: string,
  document: Document,
  references: readonly ObjectReference[],
  locale: Locale,
): LocalRequest | null {
  const words = wordsOf(prompt);
  const asked = [...new Set(words.filter((word) => !ROUND.has(word)))].sort();
  const ask = ASKS.find(
    (each) => [...each.words].sort().join() === asked.join(),
  );
  if (
    !ask ||
    words.length > MOST_WORDS ||
    references.length > 0 ||
    isQuestion(prompt, words)
  ) {
    return null;
  }
  if (ask.tool === "make_approval_sheet") {
    return Object.values(document.objects).some(({ kind }) => kind === "image")
      ? null
      : { tool: ask.tool, input: { language: locale }, picture: null };
  }
  return {
    tool: ask.tool,
    // The file takes the name of what it shows.
    input: {
      title: goodsName(goodsKind(document), textOf(locale), "product.title"),
    },
    picture: null,
  };
}

/** What the chat says of a product picture or of a page to approve that was made here, with the texts to check on it. */
export function productAnswer(
  locale: Locale,
  tool: LocalRequest["tool"],
  result: unknown,
): string {
  const text = textOf(locale);
  if (tool === "render_product") {
    return text("chat.localProduct");
  }
  const { texts } = result as { texts: readonly { readonly text: string }[] };
  return [
    text("chat.localApproval"),
    texts.length > 0
      ? text("chat.localApprovalTexts", {
          texts: texts
            .map((each) => text("chat.localQuoted", { text: each.text }))
            .join(", "),
        })
      : text("chat.localApprovalNoTexts"),
  ].join("\n\n");
}
