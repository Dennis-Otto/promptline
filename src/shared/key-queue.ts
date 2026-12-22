/**
 * A queue of items in the order of their keys, the smallest first: the first number
 * where two keys differ decides, and keys alike keep no order. A heap, so that each
 * step compares a few of the many items: the unfolding of a model and the parts that
 * assemble_parts tries both take thousands.
 */
export class KeyQueue<T extends { readonly key: readonly number[] }> {
  readonly #items: T[] = [];

  get size(): number {
    return this.#items.length;
  }

  static #less(
    a: { readonly key: readonly number[] },
    b: { readonly key: readonly number[] },
  ): boolean {
    let at = 0;
    while (at < a.key.length && a.key[at] === b.key[at]) {
      at += 1;
    }
    return (a.key[at] as number) < (b.key[at] as number);
  }

  push(item: T): void {
    const items = this.#items;
    items.push(item);
    let at = items.length - 1;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (!KeyQueue.#less(item, items[up] as T)) {
        break;
      }
      items[at] = items[up] as T;
      at = up;
    }
    items[at] = item;
  }

  /** The item of the smallest key, taken out; the queue must hold one. */
  pop(): T {
    const items = this.#items;
    const top = items[0] as T;
    const last = items.pop() as T;
    if (items.length > 0) {
      let at = 0;
      for (;;) {
        const left = 2 * at + 1;
        if (left >= items.length) {
          break;
        }
        const right = left + 1;
        const child =
          right < items.length &&
          KeyQueue.#less(items[right] as T, items[left] as T)
            ? right
            : left;
        if (!KeyQueue.#less(items[child] as T, last)) {
          break;
        }
        items[at] = items[child] as T;
        at = child;
      }
      items[at] = last;
    }
    return top;
  }
}
