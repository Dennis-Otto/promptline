### Bug fixes

- **Promptline Lite opens its chat at once, also with a large drawing.** The phone used to load the whole drawing with every picture in it before it showed the chat, which took tens of seconds with a drawing of many large pictures. Now the chat comes first, within a moment, and the canvas follows: each picture comes by itself as the canvas shows it, at most 2048 pixels on its longer side, and so does the photo of the bed or the scan. The phone keeps them, so opening the page again or a change of the drawing loads only the new pictures.
