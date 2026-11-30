# The window follows Apple's Human Interface Guidelines, with the same icons on every system

- Status: accepted
- Date: 2026-11-30

## Context

Promptline should look professional and calm, the way its maintainer knows the editors of the Mac, and the same on Windows, macOS and Linux. [Apple's Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines) describe such an interface in detail: the content first, controls in a layer of their own that floats above it, materials that let the content show through, both appearances, and accessibility from the start. Apple's own symbols, SF Symbols, and its fonts may be used only on Apple's platforms, though, and the icons should be the same on every system.

## Options

1. The look of each system: Fluent on Windows, Aqua on macOS, GTK on Linux. Native, but three designs to maintain, and different icons on each.
2. A look of its own, without a standard to follow.
3. The guidelines of Apple as the standard on every system, with free icons that every system may show.

## Decision

Option 3. The window follows the Human Interface Guidelines on every system:

- **The canvas is the content.** The toolbar, the tools and the sidebar float above it in a layer of their own, of a translucent material that blurs what lies beneath. With *Reduce Transparency*, the material is solid.
- **The toolbar** has few items in groups, monochrome icons and no background of its own, and the name of the document as its title, not the name of the app. It can hide for work without distraction.
- **The sidebar** holds the chat, the layers and the inspector, at most two levels deep, and can hide. Its icons take the accent colour of the system.
- **Light and dark** are both first-class, with colours that adapt and a contrast of at least 4.5:1; in the dark, the white of the artboard is softened.
- **Accessibility:** every control works from the keyboard and has a label, and motion stops with *Reduce Motion*.
- **The icons** are those of [Lucide](https://lucide.dev) under the ISC licence, the same on every system, bundled with the app. The text uses the font of the interface of each system.

## Consequences

Promptline looks the same everywhere and like a tool of the Mac. It draws its window itself, its title bar included, and needs the accent colour and the settings of contrast, transparency and motion of each system, which Electron and CSS give it. A screenshot test of the window in both appearances keeps the design from drifting.
