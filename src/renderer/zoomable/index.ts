/**
 * A picture that zooms in its frame, as live-zoom.ts works it out: the wheel and a pinch
 * of the trackpad zoom about the pointer, two fingers about their middle, a drag or one
 * finger moves the zoomed picture, a double click or tap toggles between its fit and
 * 2.5×, and + − 0 and the arrows do it by keys while the frame has the focus. The zoom
 * is a CSS transform of the layer that holds the picture, so that no picture is drawn
 * again for it. It keeps its factor and its middle as the frame changes its size, as on
 * entering or leaving full screen, and fits again for a picture of another shape. The
 * sheet of the window and the Live tab of the phone use it.
 */
import {
  FIT,
  type Frame,
  frameOf,
  keyZoom,
  type Point,
  refit,
  type Size,
  sameShape,
  stepZoom,
  toggleZoom,
  wheelZoom,
  type Zoom,
  ZoomGesture,
  zoomed,
  zoomTransform,
} from "../live-zoom.ts";

/** The zoom of a picture, as the page drives it. */
export interface Zoomable {
  /** The zoom now. */
  zoom(): Zoom;
  /** As large as the picture fits again. */
  fit(): void;
  /** A step of + or − about the middle. */
  step(direction: 1 | -1): void;
  /** The picture may have another size now, such as another camera's: it fits again where its shape changed. */
  refresh(): void;
}

export interface ZoomableOptions {
  /** The size of the picture as it shows, turned where the page turns it; no size where it has none yet. */
  picture(): Size;
  /** Where the picture lies at its fit in a frame of a size, where not as large as it fits in its middle. */
  frame?(size: Size, picture: Size): Frame;
  /** Each change of the zoom. */
  changed?(zoom: Zoom): void;
}

/** Zooms the layer in a frame, which takes the pointer, the wheel and the keys. */
export function zoomable(
  frame: HTMLElement,
  layer: HTMLElement,
  options: ZoomableOptions,
): Zoomable {
  const gesture = new ZoomGesture();
  let zoom: Zoom = FIT;
  let shape = options.picture();
  let size: Size = { width: frame.clientWidth, height: frame.clientHeight };
  // A picture without a size for a moment, as while its video starts again, keeps the
  // shape it had, and with it the zoom.
  const picture = (): Size => {
    const now = options.picture();
    return now.width > 0 && now.height > 0 ? now : shape;
  };
  const geometry = (of: Size = size): Frame =>
    (options.frame ?? frameOf)(of, picture());
  const show = (next: Zoom) => {
    if (next.scale === zoom.scale && next.x === zoom.x && next.y === zoom.y) {
      return;
    }
    zoom = next;
    layer.style.transform = zoomTransform(next);
    frame.toggleAttribute("data-zoomed", zoomed(next));
    options.changed?.(next);
  };
  const pointOf = (event: MouseEvent): Point => {
    const rect = frame.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  frame.addEventListener("pointerdown", (event) => {
    // The buttons over the picture do their own.
    if (event.button !== 0 || (event.target as Element).closest("button")) {
      return;
    }
    frame.setPointerCapture(event.pointerId);
    gesture.down(
      { id: event.pointerId, ...pointOf(event) },
      zoom,
      performance.now(),
    );
    frame.toggleAttribute("data-dragging", true);
  });
  frame.addEventListener("pointermove", (event) => {
    const next = gesture.move(
      { id: event.pointerId, ...pointOf(event) },
      zoom,
      geometry(),
    );
    if (next) {
      show(next);
    }
  });
  for (const type of ["pointerup", "pointercancel"] as const) {
    frame.addEventListener(type, (event) => {
      const double = gesture.up(
        event.pointerId,
        zoom,
        performance.now(),
        type === "pointercancel",
      );
      frame.toggleAttribute("data-dragging", gesture.active);
      if (double) {
        show(toggleZoom(zoom, double, geometry()));
      }
    });
  }
  frame.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      show(wheelZoom(zoom, event, pointOf(event), geometry()));
    },
    { passive: false },
  );
  frame.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const next = keyZoom(event.key, zoom, geometry());
    if (next) {
      event.preventDefault();
      event.stopPropagation();
      show(next);
    }
  });
  new ResizeObserver(() => {
    const next = { width: frame.clientWidth, height: frame.clientHeight };
    // A frame that shows nothing, as while it is hidden, keeps its zoom for when it shows again.
    if (
      next.width === 0 ||
      next.height === 0 ||
      (next.width === size.width && next.height === size.height)
    ) {
      return;
    }
    const before = geometry(size);
    size = next;
    show(refit(zoom, before, geometry()));
  }).observe(frame);
  return {
    zoom: () => zoom,
    fit: () => show(FIT),
    step: (direction) => show(stepZoom(zoom, direction, geometry())),
    refresh() {
      const now = picture();
      if (!sameShape(now, shape)) {
        shape = now;
        show(FIT);
      }
    },
  };
}
