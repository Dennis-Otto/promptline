/**
 * What was worked out last, kept while the same is asked again: such as the order of a
 * sheet, which its preview and then its button ask for, and the commands that the search
 * offers, which each of its keys asks for. One answer alone, let go with `forget`, so
 * that no drawing of a closed project stays in memory for it.
 */
export class KeptLast<Made> {
  #kept: { readonly asked: readonly unknown[]; readonly made: Made } | null =
    null;

  /** What `make` gives, made anew only where something of `asked` is another than last time. */
  of(asked: readonly unknown[], make: () => Made): Made {
    const kept = this.#kept;
    if (
      kept &&
      kept.asked.length === asked.length &&
      kept.asked.every((each, at) => Object.is(each, asked[at]))
    ) {
      return kept.made;
    }
    const made = make();
    this.#kept = { asked: [...asked], made };
    return made;
  }

  forget(): void {
    this.#kept = null;
  }
}
