### Performance

- **Previews with the bed photo send only what they show.** `render_preview` sends the window only the part of the bed photo that the preview shows, at the density that it needs, instead of the whole photo on every call, and none where the preview doesn't show the photo: 5 to 165 KB instead of 1.5 to 2.5 MB. Where the window decoded the photo again for each preview, a preview takes 280 to 350 ms instead of 480 to 680 ms.
