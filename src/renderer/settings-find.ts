/**
 * Whether a setting has the words that the user looks for: each of them somewhere in its
 * name, its hint or the name of its group, whatever its case and its accents. As a plain
 * function, so that the tests run it without a page.
 */

/** Words without case, accents and signs that only join them. */
function plain(words: string): string {
  return words
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function hasWords(setting: string, sought: string): boolean {
  const said = plain(setting);
  return plain(sought)
    .split(/[\s,]+/)
    .every((word) => said.includes(word));
}
