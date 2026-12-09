/**
 * The modules that the page loads only once it needs them, such as those of the sheets
 * that the user opens rarely: esbuild bundles each apart (scripts/bundle.mjs), so that
 * the page starts with less to read, and the page fetches it the first time.
 */

/**
 * Loads modules the first time that the returned function is called, and hands them
 * over once; every later call waits for the same loading. A loading that failed, as
 * when the file is missing, is tried again by the next call.
 */
export function later<Modules>(
  load: () => Promise<Modules>,
  take: (modules: Modules) => void,
): () => Promise<void> {
  let loading: Promise<void> | null = null;
  return () => {
    loading ??= load().then(take, (error: unknown) => {
      loading = null;
      throw error;
    });
    return loading;
  };
}
