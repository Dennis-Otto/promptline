/**
 * Whether a slider of the inspector is held, such as the bend of a text or the contrast
 * of an engraved picture: meanwhile the canvas shows what it makes, and the inspector
 * stays as it is under the pointer. A slider let go where it began sends no `change`, as
 * nothing changed, so the hold ends with the pointer too: the inspector stood still for
 * good otherwise, and showed the text while another object was selected.
 */
export class SliderHold {
  #held = false;

  get held(): boolean {
    return this.#held;
  }

  /** The slider moved. */
  move(): void {
    this.#held = true;
  }

  /** The slider was let go at another value, which becomes a step. */
  end(): void {
    this.#held = false;
  }

  /**
   * The pointer was let go anywhere: `unchanged` hears of it where no `change` comes of
   * it, which would come before `later` runs.
   */
  pointerUp(unchanged: () => void, later: (run: () => void) => void): void {
    if (!this.#held) {
      return;
    }
    later(() => {
      if (this.#held) {
        this.#held = false;
        unchanged();
      }
    });
  }
}
