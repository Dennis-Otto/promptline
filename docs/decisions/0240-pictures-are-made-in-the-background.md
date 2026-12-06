# Pictures are made in the background, and the agent holds their place

- Status: accepted
- Date: 2026-12-06

## Context

`generate_pictures` asks Codex or the API of OpenAI for new pictures, which takes one to three minutes. The tool waited for them, so the turn of the agent waited too: for those minutes the chat showed it working, and the user could send no other message. Most of the time the agent had nothing to do with the pictures itself. The chat shows them as a slideshow, and the user chooses one.

## Options

1. Keep the tool waiting for its pictures.
2. Make the pictures in the background: the tool answers at once with a job, and the turn ends. The chat shows the job as it runs and then its pictures. Where the agent needs them in the same turn, it waits with a tool of its own. Where the user asked for the picture on the drawing, a placeholder holds its place until the picture takes it.
3. Make them in the background and start a new turn of the agent when they are ready, with the pictures in its message.

## Decision

Option 2.

- **The job.** `generate_pictures` starts a job, `pictures-1` and on, and answers with its id. The window shows a row with a turning ring, how many pictures, and the time that the job runs. When the job ends, the row gives way to the slideshow, or says why there are no pictures.
- **The wait.** `wait_for_pictures` waits for a job and answers with its pictures, at most five minutes. After that it says that the job still runs, so a turn never hangs on it.
- **The placeholder.** With `place`, the tool puts a light grey square onto a new layer for raster engraving at once, as a step of the agent. When the job ends, the first picture takes its place: as wide, in its own proportions, with its prompt and its provider, as one more step of the agent. Where the job made none, the placeholder goes again, with its layer where nothing else lies on it. A placeholder that the user deleted or replaced meanwhile stays as it is.

Option 3 was not chosen: it starts a turn that the user didn't send, costs a round of the model for every job, and can collide with a message that the user sends meanwhile.

## Consequences

- The chat stays usable while pictures are made, and the agent says that they come soon instead of waiting.
- A turn that places a picture without `place` must wait for it with `wait_for_pictures`, as before.
- The jobs live in the app only: a job that runs when the app quits is lost, as a waiting tool was before.
- The step that fills a placeholder can come during a later turn, and then counts among the steps of that turn.
- Other clients of the MCP server get the same jobs. A client without them, such as a test, still waits in `generate_pictures`.
