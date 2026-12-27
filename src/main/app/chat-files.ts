/**
 * What the user does with the files of the chat: a picture chosen, a file saved or opened, the
 * model in 3D and the pictures of the product.
 */

import { logged } from "../../shared/chat-log.ts";
import { solidModel } from "../../shared/solid/model.ts";
import { modelSender } from "../../shared/solid/model-delta.ts";
import { packedModel } from "../../shared/solid/packed.ts";
import { downloadChatFile, openChatFile } from "../chat-download.ts";
import { crystalShown, exportCrystal } from "../crystal-window.ts";
import { pickedPlace, pictureUrl } from "../pictures.ts";
import { withoutRim } from "../without-rim.ts";
import type { AsksPart } from "./asks.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";
import type { WrapsPart } from "./wraps.ts";

export function startChatFiles(
  { electron, history, work, materials, appWindows, current }: AppHost,
  { text }: SettingsPart,
  { changed }: DrawingPart,
  { askGeometry }: AsksPart,
  { attached, ownDrawing, product, offerFile }: PicturesPart,
  { keepStyle }: PictureWorkPart,
  { place: roundTheCup }: WrapsPart,
) {
  const { ipcMain } = electron;
  // A picture chosen in the slideshow of the chat stays in the chat, and goes onto
  // the drawing where the user wants it there.
  ipcMain.handle(
    "picture-pick",
    async (_event, file: unknown, place: unknown) => {
      if (typeof file !== "string") {
        return false;
      }
      let bytes: Uint8Array;
      try {
        bytes = attached.read(file);
      } catch {
        return false;
      }
      const src = pictureUrl(bytes);
      keepStyle(file);
      current.chatLog = logged(current.chatLog, { type: "picture", src });
      for (const window of appWindows()) {
        window.webContents.send("chat-event", { type: "picture", src });
      }
      // One that was made to go round a cup goes round it, its ends joined.
      if (place === true && roundTheCup(file)) {
        return true;
      }
      // A picture drawn for a part goes onto that part, cut to its outline.
      const frame = attached.origin(file)?.frame;
      if (place === true && frame) {
        const { TOOLS } = await import("../mcp/tools.ts");
        const tool = TOOLS.find(
          (each) => each.name === "put_picture_on_part",
        ) as (typeof TOOLS)[number];
        try {
          await tool.run(
            {
              history,
              client: "Promptline",
              changed,
              geometry: ownDrawing.own(askGeometry),
              attachment: attached.read,
              origin: attached.origin,
            },
            { picture: file, part: frame.part } as never,
          );
        } catch {
          // The part is gone: the picture stays in the chat, where the agent hears
          // of the choice and puts it where the user wants it.
        }
        return true;
      }
      // What it shows goes into the middle, as add_picture places it without its rim.
      const spot =
        place === true
          ? pickedPlace(
              (await withoutRim(work, history.document, bytes, {})).bytes,
              history.document.artboard,
            )
          : null;
      if (spot) {
        const { TOOLS } = await import("../mcp/tools.ts");
        const tool = TOOLS.find((each) => each.name === "add_picture");
        await tool?.run(
          {
            history,
            client: "Promptline",
            changed,
            work,
            attachment: attached.read,
            origin: attached.origin,
          },
          { file, x: spot.x, y: spot.y, width: spot.width } as never,
        );
      }
      return true;
    },
  );
  // A file of the chat saved where the user chooses, such as a guide or a picture.
  ipcMain.handle("chat-download", (_event, asked: unknown) =>
    downloadChatFile(electron, asked, attached.read, (file, why) =>
      current.dialogs.failed(text("file.notSaved", { file }), why),
    ),
  );
  // A PDF of the chat, such as a guide, opened in the program of the system.
  ipcMain.handle("chat-open", (_event, file: unknown) =>
    openChatFile(electron, file, attached.read),
  );
  // The design as a 3D model, which the 3D view of the window turns: docs/mcp.md. Its
  // outlines packed, which the IPC copies as blocks of memory (packed.ts), after the
  // first time only the parts that changed since the model the window holds
  // (model-delta.ts).
  const sendModel = modelSender();
  ipcMain.handle("model3d", (event, held: unknown) =>
    sendModel(
      event.sender,
      packedModel(solidModel(history.document, materials.list())),
      held,
    ),
  );
  // The crystal of the plate that shows, in 3D for the view of the window, and saved
  // for xTool Studio where the user chooses: crystal-window.ts.
  ipcMain.handle("crystal-scene", () =>
    crystalShown(
      history.document,
      current.opened.plate,
      work,
      current.opened.decodePicture,
    ),
  );
  ipcMain.handle("crystal-export", () =>
    exportCrystal(
      electron,
      history.document,
      current.opened.plate,
      work,
      current.opened.decodePicture,
    ),
  );
  // A product picture from the command of the 3D view, as render_product makes it:
  // on a card of the chat, by the same checks.
  ipcMain.handle("product-picture", async (_event, asked: unknown) => {
    const { drawing } = history;
    return (await import("../mcp/product-pictures.ts")).productFromWindow(
      {
        history,
        client: "Promptline",
        changed,
        materials,
        product,
        offerFile: (bytes, name) => offerFile(bytes, name, drawing),
      },
      asked,
      current.locale,
    );
  });
  // A picture of the chat whole, for the sheet of its pictures, which has it small;
  // only one that the chat holds, else none.
  ipcMain.handle("chat-picture", (_event, file: unknown) => {
    try {
      return typeof file === "string" ? pictureUrl(attached.read(file)) : null;
    } catch {
      return null;
    }
  });
}
