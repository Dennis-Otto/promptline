/**
 * The keyboard in the trees of the layers: Tab goes to one row of each tree, the arrows
 * from row to row, which select as a click does, with Shift as well as the ones before;
 * left and right close and open a group, F2 names the row, and Tab goes on to its
 * buttons, which show then. The rows are drawn anew with each step of the drawing, so the
 * focus goes back to the row that had it. The end-to-end test runs it.
 */

/** What the trees need of the window. */
export interface TreeHost {
  /** Shows a part of a large tree in the place of its placeholder. */
  readonly open: (rest: HTMLElement) => void;
}

/** The row that has the focus, by its object or group, and its layer. */
let held: string | null = null;

const keyOf = (row: HTMLElement) =>
  `${row.closest<HTMLElement>("ul.tree")?.dataset.layer} ${row.dataset.object ?? row.dataset.group}`;
const rowsOf = (tree: Element) => [
  ...tree.querySelectorAll<HTMLElement>(".node, .tree-rest"),
];

/** Names the rows of a tree, which were just written, for a screen reader. */
function nameRows(list: HTMLElement, tree: HTMLElement) {
  tree.setAttribute("role", "tree");
  tree.setAttribute("aria-multiselectable", "true");
  tree.setAttribute(
    "aria-label",
    list.querySelector(
      `li.layer[data-layer="${CSS.escape(tree.dataset.layer ?? "")}"] .name`,
    )?.textContent ?? "",
  );
  for (const members of tree.querySelectorAll(".members")) {
    members.setAttribute("role", "none");
    members.firstElementChild?.setAttribute("role", "group");
  }
  for (const row of tree.querySelectorAll<HTMLElement>(".node")) {
    row.setAttribute("role", "treeitem");
    row.setAttribute("aria-level", row.closest(".members") ? "2" : "1");
    // Its name and what the machine does with it, without its buttons.
    row.setAttribute(
      "aria-label",
      [...row.querySelectorAll(".name, .own-process")]
        .map((each) => each.textContent)
        .join(", "),
    );
    row.tabIndex = -1;
  }
}

/**
 * Has Tab go to one row of each tree: the one that had the focus, else the first that is
 * selected, else the first. Rows that were written anew get their names, and the one that
 * had the focus gets it back.
 */
export function tendTrees(list: HTMLElement, written: boolean): void {
  for (const tree of list.querySelectorAll<HTMLElement>("ul.tree")) {
    if (written) {
      nameRows(list, tree);
    }
    const rows = [...tree.querySelectorAll<HTMLElement>(".node")];
    const again = held && rows.find((row) => keyOf(row) === held);
    const stop =
      again ||
      (rows.find((row) => row.getAttribute("aria-selected") === "true") ??
        rows[0]);
    const before = tree.querySelector<HTMLElement>('.node[tabindex="0"]');
    if (before && before !== stop) {
      before.tabIndex = -1;
    }
    if (stop) {
      stop.tabIndex = 0;
    }
    if (again && document.activeElement === document.body) {
      again.focus({ preventScroll: true });
    }
  }
}

/** Has the keys of the trees do what they say. */
export function followTreeKeys(list: HTMLElement, host: TreeHost): void {
  const rowOf = (target: EventTarget | null) =>
    target instanceof HTMLElement && target.matches(".node") ? target : null;
  list.addEventListener("focusin", (event) => {
    const row = rowOf(event.target);
    held = row ? keyOf(row) : null;
  });
  // Elsewhere, it isn't the trees that the next redraw gives the focus to.
  addEventListener(
    "pointerdown",
    () => {
      held = null;
    },
    true,
  );
  list.addEventListener("focusout", (event) => {
    if (event.relatedTarget) {
      held = null;
    }
  });
  /** The row so many places on, whose part of a large tree opens first where it waits. */
  const beside = (row: HTMLElement, by: 1 | -1) => {
    const tree = row.closest("ul.tree") as HTMLElement;
    const next = () => rowsOf(tree)[rowsOf(tree).indexOf(row) + by];
    const rest = next();
    if (rest?.matches(".tree-rest")) {
      host.open(rest);
    }
    return next();
  };
  /** The last row of a tree. */
  const last = (tree: Element) => {
    const rest = rowsOf(tree).at(-1);
    if (rest?.matches(".tree-rest")) {
      host.open(rest);
    }
    return rowsOf(tree).at(-1);
  };
  /** Goes to a row and selects it as a click does, with Shift beside what is selected. */
  const go = (row: Element | null | undefined, extend: boolean) => {
    if (row instanceof HTMLElement && row.matches(".node")) {
      row.focus();
      row.scrollIntoView({ block: "nearest" });
      row.dispatchEvent(
        new MouseEvent("click", { bubbles: true, shiftKey: extend }),
      );
    }
  };
  list.addEventListener("keydown", (event) => {
    const row = rowOf(event.target);
    const tree = row?.closest("ul.tree");
    if (!(row && tree) || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const caret = row.querySelector<HTMLElement>(".caret");
    const open = row.getAttribute("aria-expanded");
    switch (event.key) {
      case "ArrowDown":
        go(beside(row, 1), event.shiftKey);
        break;
      case "ArrowUp":
        go(beside(row, -1), event.shiftKey);
        break;
      case "Home":
        go(rowsOf(tree)[0], event.shiftKey);
        break;
      case "End":
        go(last(tree), event.shiftKey);
        break;
      case "ArrowRight":
        if (open === "false") {
          caret?.click();
        }
        break;
      case "ArrowLeft":
        if (open === "true") {
          caret?.click();
        } else {
          go(row.closest(".members")?.previousElementSibling, false);
        }
        break;
      case "Enter":
      case " ":
        go(row, event.shiftKey);
        break;
      case "F2":
        row
          .querySelector(".name")
          ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
        break;
      default:
        return;
    }
    // The arrows move nothing on the canvas meanwhile.
    event.preventDefault();
    event.stopPropagation();
  });
}
