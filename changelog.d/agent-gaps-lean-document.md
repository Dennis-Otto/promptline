### Performance

- **The chat agent reads the drawing in smaller pieces.** Reading the document answers with at
  most about 20,000 characters, where it could take 59,000: every property of every object now
  comes a page at a time, a page stops before it grows too long, and long path data comes only
  when asked for. The agent still reaches every object and property, and its context lasts longer.
