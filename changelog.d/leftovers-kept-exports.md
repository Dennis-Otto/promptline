### Fixed

- **Exports, 3D views and new pictures survive a restart.** The files that the chat agent exports
  for you, its views of the 3D model and the new pictures of the picture model now live in
  Promptline's own data folder instead of a temporary folder that the system empties. A chat
  opened again still offers its exports to download, still lets you choose of its slideshows, and
  the agent still finds its views. Files of earlier versions are copied there when they are read.
