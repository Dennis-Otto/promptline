/**
 * A stand-in for the X1's live video in the built app, for the end-to-end test and the
 * probes: H.264 made in the page by WebCodecs' own VideoEncoder, Annex B, no file of
 * video kept in the repository, and a handler of "laser-live" in the main process that
 * sends its units over a MessageChannelMain at 20 a second, as the real one does. No X1
 * is ever reached.
 */

/** Encodes a short video of a pattern in the page: its units, as base64, with which is a key. */
export async function makeVideo(page, options) {
  return page.evaluate(async ({ width, height, frames, label, hue }) => {
    const units = [];
    const encoder = new VideoEncoder({
      output: (chunk) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        let text = "";
        for (let at = 0; at < data.length; at += 8192) {
          text += String.fromCharCode(...data.subarray(at, at + 8192));
        }
        units.push({ key: chunk.type === "key", data: btoa(text) });
      },
      error: (error) => {
        throw error;
      },
    });
    encoder.configure({
      codec: "avc1.42001f",
      width,
      height,
      framerate: 20,
      bitrate: 600_000,
      latencyMode: "realtime",
      avc: { format: "annexb" },
    });
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    for (let index = 0; index < frames; index += 1) {
      context.fillStyle = `hsl(${hue} 25% 28%)`;
      context.fillRect(0, 0, width, height);
      context.strokeStyle = "rgb(230 230 230 / 60%)";
      context.lineWidth = 2;
      for (let x = 0; x <= width; x += width / 16) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, height);
        context.stroke();
      }
      for (let y = 0; y <= height; y += height / 9) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width, y);
        context.stroke();
      }
      context.fillStyle = "#f2c94c";
      context.fillRect(
        (index / frames) * width * 0.8,
        height * 0.45,
        width * 0.12,
        height * 0.2,
      );
      context.fillStyle = "#ffffff";
      context.font = `${Math.round(height / 9)}px sans-serif`;
      context.fillText(`${label} ${index}`, width * 0.05, height * 0.2);
      const frame = new VideoFrame(canvas, { timestamp: index * 50_000 });
      encoder.encode(frame, { keyFrame: index % 20 === 0 });
      frame.close();
    }
    await encoder.flush();
    encoder.close();
    return units;
  }, options);
}

/** The place of a picture on the bed, as the main process works it out, made up. */
export function fakePlace(camera, x, y, width, height, columns = 8, rows = 4) {
  const points = [];
  const uv = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const [px, py] = [(column / columns) * width, (row / rows) * height];
      points.push(px, py);
      // A little barrel, as a lens bends, so that the mesh shows.
      const [nx, ny] = [px / width - 0.5, py / height - 0.5];
      const bend = 1 - 0.08 * (nx * nx + ny * ny);
      const [u, v] =
        camera === "far" ? [nx * bend, ny * bend] : [-ny * bend, nx * bend];
      uv.push(0.5 + u * 0.96, 0.5 + v * 0.96);
    }
  }
  return { camera, x, y, width, height, columns, rows, points, uv };
}

/**
 * Puts the stand-in into the main process: "laser-status" paired, and "laser-live",
 * which sends the units of the camera asked for at 20 a second. `globalThis.fakeLive`
 * in the main process steers it: hold() lets another client hold the video, takeOver()
 * takes it away while it runs, release() lets it go again.
 */
export async function fakeLive(app, videos, places) {
  await app.evaluate(
    ({ ipcMain, MessageChannelMain, BrowserWindow }, { videos, places }) => {
      const units = Object.fromEntries(
        Object.entries(videos).map(([camera, list]) => [
          camera,
          list.map((each) => ({
            key: each.key,
            unit: new Uint8Array(Buffer.from(each.data, "base64")),
          })),
        ]),
      );
      const fake = {
        calls: [],
        states: [],
        sent: 0,
        held: false,
        port: null,
        timer: null,
        n: 0,
        camera: null,
      };
      globalThis.fakeLive = fake;
      const broadcast = (status) => {
        fake.states.push(status.state);
        for (const window of BrowserWindow.getAllWindows()) {
          window.webContents.send("laser-live-state", status);
        }
        return status;
      };
      const stop = () => {
        clearInterval(fake.timer);
        fake.timer = null;
      };
      const elsewhere = (camera) =>
        broadcast({
          state: "elsewhere",
          camera,
          place: places[camera],
          detail: "Another client shows the live video.",
        });
      fake.hold = () => {
        fake.held = true;
      };
      fake.release = () => {
        fake.held = false;
      };
      fake.takeOver = () => {
        fake.held = true;
        stop();
        elsewhere(fake.camera);
      };
      ipcMain.removeHandler("laser-status");
      ipcMain.handle("laser-status", () => ({
        paired: true,
        ip: "192.0.2.10",
        name: "xTool X1",
        serial: null,
        busy: false,
      }));
      ipcMain.removeHandler("laser-live");
      ipcMain.handle("laser-live", (event, camera, thickness, options = {}) => {
        fake.calls.push({ camera, thickness, ...options });
        stop();
        if (camera === null) {
          fake.port?.close();
          fake.port = null;
          fake.camera = null;
          return { ok: true, value: broadcast({ state: "off", camera: null }) };
        }
        if (!fake.port || options.port) {
          fake.port?.close();
          const { port1, port2 } = new MessageChannelMain();
          event.sender.postMessage("laser-live-port", null, [port2]);
          fake.port = port1;
        }
        fake.camera = camera;
        if (fake.held) {
          return { ok: true, value: elsewhere(camera) };
        }
        const place = places[camera];
        const list = units[camera];
        let at = 0;
        fake.timer = setInterval(() => {
          const each = list[at % list.length];
          at += 1;
          fake.n += 1;
          fake.sent += 1;
          fake.port?.postMessage({
            n: fake.n,
            camera,
            key: each.key,
            unit: each.unit,
          });
          if (at === 1) {
            broadcast({ state: "live", camera, place });
          }
        }, 50);
        return {
          ok: true,
          value: broadcast({ state: "starting", camera, place }),
        };
      });
    },
    { videos, places },
  );
}
