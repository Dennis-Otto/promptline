// Draws the icons of Promptline Lite, the page of the phone, from
// src/renderer/phone/icon.svg: the PNGs beside it that the home screen of a phone
// takes, 180 px for an iPhone and 192 and 512 px for Android. Electron draws them, so
// they look as Chromium shows the SVG; the PNGs are kept in the repository, and this
// runs again only after a change of the icon:
//
//   node scripts/fetch-electron.mjs && npx electron scripts/phone-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { app, BrowserWindow } from "electron";

const folder = path.resolve(
  import.meta.dirname,
  "..",
  "src",
  "renderer",
  "phone",
);
const svg = readFileSync(path.join(folder, "icon.svg"), "utf8");

/** The picture of the SVG at a size, as the first frame that the page paints. */
async function drawn(size) {
  const window = new BrowserWindow({
    show: false,
    width: size,
    height: size,
    useContentSize: true,
    frame: false,
    webPreferences: { offscreen: true },
  });
  const page = `<!doctype html><html><body style="margin:0;overflow:hidden;background:transparent"><img width="${size}" height="${size}" style="display:block" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}"></body></html>`;
  // The frames as the page paints them; the last one, once the picture stands, counts.
  let last = null;
  window.webContents.on("paint", (_event, _dirty, frame) => {
    const { width, height } = frame.getSize();
    if (width === size && height === size) {
      last = frame;
    }
  });
  await window.loadURL(
    `data:text/html;base64,${Buffer.from(page).toString("base64")}`,
  );
  await window.webContents.executeJavaScript(
    "document.images[0].decode().then(() => new Promise((done) => setTimeout(done, 400)))",
  );
  last = null;
  window.webContents.invalidate();
  while (!last) {
    await new Promise((done) => setTimeout(done, 50));
  }
  window.destroy();
  return last;
}

// One pixel of the page is one pixel of the PNG, whatever the screen is.
app.commandLine.appendSwitch("force-device-scale-factor", "1");
app.disableHardwareAcceleration();
app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  for (const size of [180, 192, 512]) {
    writeFileSync(
      path.join(folder, `icon-${size}.png`),
      (await drawn(size)).toPNG(),
    );
  }
  app.quit();
});
