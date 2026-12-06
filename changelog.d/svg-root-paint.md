### Bug fixes

- **SVG files keep their outlines:** an SVG file that sets its paint on the `svg` element itself, such as `fill="none" stroke="#000000"`, came in with every shape filled black, its inner lines hidden in the black; so did a file whose styles name classes, as Illustrator and CorelDRAW write them. The import, the chat with `import_svg` and pasting now take the paint of the `svg` element and the rules of the classes of its styles.
