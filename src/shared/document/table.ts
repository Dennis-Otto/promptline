/**
 * A table of names or orders as a spreadsheet saves it, such as a CSV: the text of its
 * file and the cells of its lines, for the window and the chat alike.
 */

/** The text of a file of orders: UTF-8, else Windows-1252, as Excel in Germany saves a CSV. */
export function orderFileText(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * The cells of a line of a table, split where the separator stands outside of double
 * quotes, as a spreadsheet writes a cell that holds the separator, such as
 * "Müller, Anna"; each trimmed, its quotes taken away.
 */
export function cellsOf(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let at = 0; at < line.length; at += 1) {
    const character = line[at] as string;
    if (quoted) {
      if (character !== '"') {
        cell += character;
      } else if (line[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else {
        quoted = false;
      }
    } else if (character === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (character === separator) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }
  cells.push(cell.trim());
  return cells;
}
