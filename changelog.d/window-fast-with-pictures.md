### Performance

- **The window stays quick with many large pictures.** A drawing with dozens of pictures at 500 PPI made the window slow: the chat lagged, a step of the agent took tens of seconds to show, and a preview for the agent took 17 seconds. The canvas now shows each picture at the size that you see it, decoded in the background, and keeps it for the next drawing. Opening such a drawing, steps of the agent, typing in the chat and previews for the agent are fast again, and the window uses far less memory. Exports still use every picture at its full 500 PPI.

### Bug fixes

- **The canvas no longer stops with "memory access out of bounds".** With many large pictures the canvas could run out of memory, after which Promptline said that it couldn't start its canvas, and the window and the agent's tools stopped working. The canvas now takes far less memory, and if its graphics engine still breaks it starts again by itself, says so once, and draws your drawing again. A window whose page crashed loads it again, with your drawing and the chat.
- **Varnish and white prints are no longer made sharp by the AI model.** A picture whose O1 print passes print only white, varnish or a relief is brought to 500 PPI without the model, which took a processor core for minutes on each such picture.
