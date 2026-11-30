/**
 * An alert that the window shows as a sheet of its own page, in the look of the app,
 * instead of a message box of the system: what to do with unsaved changes, and why a
 * file failed. The main process asks, the page answers with the number of a button.
 */
export interface AlertRequest {
  /** A warning asks; an error tells. */
  readonly kind: "warning" | "error";
  readonly message: string;
  readonly detail: string;
  readonly buttons: readonly string[];
  /** The button that Enter presses, drawn in the accent. */
  readonly defaultId: number;
  /** The button that Escape presses. */
  readonly cancelId: number;
}

/** An alert on its way to the page, with the number that its answer comes back with. */
export interface AskedAlert extends AlertRequest {
  readonly id: number;
}
