/**
 * Forms of the page written anew by their markup, as where another choice shows other
 * fields or an answer of the network comes, without taking from the user what is under
 * their hands: the field that had the focus has it again, and a part whose markup stays
 * the same stays as it is, with what is being typed into it.
 */

/** A field as this needs it. */
export type FormField = Pick<
  HTMLInputElement,
  "name" | "selectionStart" | "selectionEnd"
> & {
  focus(): void;
  setSelectionRange?(start: number, end: number | null): void;
};

/**
 * Writes a form anew by `write`, whose fields take their values from what they said:
 * the field that is `active` gets the focus back by its name, with its cursor, so that
 * the arrow keys go on through a list and typing goes on.
 */
export function redrawn(
  root: { querySelectorAll(selector: string): Iterable<unknown> },
  write: () => void,
  active: unknown,
): void {
  const fields = () =>
    Array.from(root.querySelectorAll("input, select, textarea")) as FormField[];
  const before = fields().find((field) => field === active);
  // Read before the field goes with its form.
  const [start, end] = [before?.selectionStart, before?.selectionEnd];
  write();
  const after = before?.name
    ? fields().find((field) => field.name === before.name)
    : undefined;
  after?.focus();
  // A list or a box to tick has no cursor.
  if (typeof start === "number") {
    after?.setSelectionRange?.(start, end ?? start);
  }
}

/** A part of a section, such as the form of one key. */
interface Part<Each> {
  readonly outerHTML: string;
  replaceWith(next: Each): void;
}

/** The markup of each part as it was written, as the page adds to some, such as the arrows of a number. */
const written = new WeakMap<object, string>();

/**
 * Brings a section to its new parts one by one: each whose markup is another than was
 * written takes the place of the one before, and every other stays. Another number of
 * parts writes the section whole.
 */
export function rewritten<Each extends Part<Each>>(
  section: {
    readonly children: ArrayLike<Each>;
    replaceChildren(...parts: Each[]): void;
  },
  next: readonly Each[],
): void {
  for (const part of next) {
    written.set(part, part.outerHTML);
  }
  const before = Array.from(section.children);
  if (before.length !== next.length) {
    section.replaceChildren(...next);
    return;
  }
  for (const [at, part] of next.entries()) {
    const old = before[at] as Each;
    if (written.get(old) !== written.get(part)) {
      old.replaceWith(part);
    }
  }
}
