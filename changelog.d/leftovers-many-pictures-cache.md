### Performance

- **Drawings with many pictures draw and preview quickly.** The window kept at most 16 pictures
  decoded, so a drawing with more decoded every picture again for each drawing and each preview of
  the chat. It now keeps as many as fit into 768 MB: a preview of 24 pictures took 355 ms each
  time, now 60 to 100 ms.
