### Performance

- The check of a design with thousands of findings, such as parts laid too close to each other, no longer takes seconds: 5,000 such parts take 0.2 instead of 3 seconds.
- The 3D pictures of an assembly guide take 2 to 3 seconds, however busy the window is. While an answer streamed or a live video ran, the pictures of 38 steps took up to 45 seconds. Product pictures, sketches, marked regions and pasted WebP pictures no longer wait either.
- Promptline opens its window about a tenth of a second sooner: the tools of the crystals load only once they are needed.
- The check in the window is ready soon after many quick steps in a large drawing, such as those of the agent. It checks the newest drawing next, not every one on the way: after 20 steps in a drawing of 10,000 objects 5 instead of 49 seconds later.
- The window answers while the agent counts how many more of a part fit. The count takes a few seconds in a large drawing, during which the window stood still, up to 18 seconds in a drawing of 2,000 objects.
- Measuring or scaling many objects costs the agent less of your quota: `measure` and `transform_objects` answer with the boxes of the first 100 and how many more there are. For 5,000 objects that was more than 350 kB of text each time.
