# A finished design is traced as it is, and only its circles and lines are made exact

- Status: accepted
- Date: 2026-12-26

## Context

A user sent the chat the finished picture of a round sign with a family name, made by a picture model, and asked for it as a drawing to cut. It took 38 messages. The trace followed the faint halo round the shape, so that everything came out too thick, and each pixel counted as dark or not, so that curves had steps or, smoothed, lost their form. The ring of the picture was 2 % oval, as those of picture models often are, which nobody saw at first and which no smoothing corrects. The agent then built the design again with circles and a font, which the user didn't want: the lettering of the picture was the design. The pointed inner tips of the letters, where a laser burns longest, could not be rounded, as *Round Corners* knew only corners between two straight sides.

## Options

1. Let the agent build such a design again from shapes and fonts. Circles are exact, but the lettering is another one, and each correction costs minutes and a part of the user's plan.
2. Have a picture model make the picture cleaner first. It changes the design each time, and its circles stay as they are.
3. Trace the picture between its pixels by how much ink each holds, tell from the picture whether its shape or what is dark is meant, and make only what is plainly a circle or a straight edge exact, all of it here on the computer.

## Decision

Option 3. The trace takes the ink of each pixel, from 0 to 255, and places an edge between two pixels where it crosses the level. A picture of one colour on a clear or plain background is traced as the whole shape, by its alpha or its distance from the background; any other by what is dark. A curve becomes a circle, and an edge a straight line, only where most of its length lies on one within a small share of its size; circles about one middle share it, and a ring gets one width. Free curves, such as letters, are never changed. *Round Corners* rounds the corners between curves as well, and can take only the inner or the outer ones.

In the chat, a short request to make a picture a drawing runs without the agent, for a picture of the drawing, one that comes with the message and one that the chat made, as [decision 0640](0640-what-runs-here-comes-before-a-model-that-the-user-pays-for.md) asks. The same holds for opening the drawing in xTool Studio, which cost the agent the reading of its whole history. The tools tell the agent that a design that comes finished is traced and kept, never built again.

## Consequences

The sign of the first message now takes about a second: its edges are off by less than a tenth of a pixel, its ring is round, and its lettering is that of the picture. A picture whose circles are meant to be uneven, such as a ring drawn by hand, keeps them with *Circles and lines exact* off. A photo still needs a line drawing or a silhouette first, which the chat says where a trace has too many shapes.
