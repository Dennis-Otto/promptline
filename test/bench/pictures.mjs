// The pictures of the benchmark's projects, drawn in the page of the app, where the
// browser encodes JPEG and PNG: a scene of shapes on a gradient with fine grain, as a
// generated picture brought to 500 pixels per inch holds, and every PNG clear round
// its motif. projects.ts says how large each is; nothing comes from a real picture.
// Playwright runs drawBenchPictures in the page, so it uses nothing from outside.

/**
 * Draws the pictures of pictureSpecs in the page: each at its pixels at 500 PPI and at
 * the smaller size it came as, as data URLs; the same specs draw the same pixels.
 */
export async function drawBenchPictures(specs) {
  const randomOf = (seed) => {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), state | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
  };
  const urlOf = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  // A tile of grain, laid over the scene, so that a JPEG holds about as many bytes
  // as a photo or a generated picture of its size does.
  const grain = new OffscreenCanvas(256, 256);
  const dots = new ImageData(256, 256);
  const random = randomOf(99);
  for (let at = 0; at < dots.data.length; at += 4) {
    const value = Math.floor(random() * 255);
    dots.data.set([value, 255 - value, (value * 3) % 255, 255], at);
  }
  grain.getContext("2d").putImageData(dots, 0, 0);
  const made = [];
  for (const spec of specs) {
    const next = randomOf(spec.seed);
    const paper = new OffscreenCanvas(spec.width, spec.height);
    const pen = paper.getContext("2d");
    const { width, height } = spec;
    const hue = Math.floor(next() * 360);
    if (spec.alpha) {
      // A motif on a clear ground, as a sticker or a decal is.
      pen.beginPath();
      pen.ellipse(
        width / 2,
        height / 2,
        width * 0.45,
        height * 0.42,
        0,
        0,
        Math.PI * 2,
      );
      pen.clip();
    }
    const fill = pen.createLinearGradient(0, 0, width, height);
    fill.addColorStop(0, `hsl(${hue} 70% 55%)`);
    fill.addColorStop(1, `hsl(${(hue + 140) % 360} 60% 35%)`);
    pen.fillStyle = fill;
    pen.fillRect(0, 0, width, height);
    for (let shape = 0; shape < 60; shape += 1) {
      pen.fillStyle = `hsl(${Math.floor(next() * 360)} 75% ${30 + Math.floor(next() * 40)}% / 0.7)`;
      pen.beginPath();
      pen.arc(
        next() * width,
        next() * height,
        (0.02 + next() * 0.15) * Math.min(width, height),
        0,
        Math.PI * 2,
      );
      pen.fill();
    }
    pen.lineWidth = Math.max(2, width / 200);
    pen.strokeStyle = "#1a1a1a";
    for (let line = 0; line < 20; line += 1) {
      pen.beginPath();
      pen.moveTo(next() * width, next() * height);
      pen.bezierCurveTo(
        next() * width,
        next() * height,
        next() * width,
        next() * height,
        next() * width,
        next() * height,
      );
      pen.stroke();
    }
    pen.globalAlpha = spec.alpha ? 0.05 : 0.09;
    pen.fillStyle = pen.createPattern(grain, "repeat");
    pen.fillRect(0, 0, width, height);
    pen.globalAlpha = 1;
    const type = spec.alpha ? "image/png" : "image/jpeg";
    const src = await urlOf(await paper.convertToBlob({ type, quality: 0.9 }));
    const small = new OffscreenCanvas(spec.unscaledWidth, spec.unscaledHeight);
    small
      .getContext("2d")
      .drawImage(paper, 0, 0, spec.unscaledWidth, spec.unscaledHeight);
    const unscaled = await urlOf(
      await small.convertToBlob({ type, quality: 0.92 }),
    );
    made.push({ src, unscaled });
  }
  return made;
}
