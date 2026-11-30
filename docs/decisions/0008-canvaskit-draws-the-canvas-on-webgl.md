# CanvasKit draws the canvas on WebGL

- Status: accepted
- Date: 2026-11-30

## Context

The canvas has to stay fluid with thousands of paths, such as a traced photo or a nested sheet of parts, and what it shows has to be what the export writes. The geometry needs boolean operations of paths and offsets with the kerf.

## Options

1. The SVG of the browser as the canvas, with a library of geometry beside it: what the canvas shows is the export, but the DOM slows down with many paths.
2. A library of the canvas, such as Paper.js or Fabric.js, whose own model would become the document.
3. CanvasKit, Skia in WebAssembly, drawing on WebGL, from a document of its own, with Clipper2 for offsets.

## Decision

Option 3. CanvasKit draws the document with WebGL, the engine of Chromium itself; its path operations do the booleans and the simplification of paths, and Clipper2 the offsets and the compensation of the kerf. opentype.js turns text into paths, and Potrace and VTracer trace images. A test draws each fixture both with CanvasKit and from the exported SVG and compares the pixels, so that the canvas and the export never drift apart.

## Consequences

Promptline ships the WebAssembly of CanvasKit, a few megabytes, and draws everything itself: selection, handles and guides included. The comparison of pixels needs fixtures for every kind of object and every operation.
