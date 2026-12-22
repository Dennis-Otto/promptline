// The bar above the canvas that says which model works on a picture and how it ended, as
// the steps of test/e2e.mjs on models read it: its titles as they come, since the bar goes
// by itself some seconds after the model is done, before a busy computer looks at it.

/**
 * Notes the titles of the bar from now on. `since` gives those that came since it was
 * asked last, in their order, and `stop` ends the notes.
 */
export async function barTitles(page) {
  await page.evaluate(() => {
    const read = () =>
      document.querySelector("#depth-look .title")?.textContent ?? "";
    let last = read();
    const titles = [];
    const watch = new MutationObserver(() => {
      const title = read();
      if (title !== last && title !== "") {
        titles.push(title);
      }
      last = title;
    });
    watch.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    globalThis.barWatch = { titles, stop: () => watch.disconnect() };
  });
  return {
    since: () => page.evaluate(() => globalThis.barWatch.titles.splice(0)),
    stop: () => page.evaluate(() => globalThis.barWatch.stop()),
  };
}
