### Bug fixes

- What you type into the inspector stays yours while the drawing changes, as while an agent works. Half a number typed became a step of its own, Tab left the next field without its selection, so that 50 typed over a height of 30 made 5030, and the second parameter changed put its value into the first.
- A value typed for an object is of that object, also where a click on another one follows right away: the other one took it before, and a click beside every object lost it.
- The power, the speed and the other values of a layer stay yours in the same way: typing 120 mm/s while an agent drew made the layer cut at 1 mm/s, and the next keys, such as Backspace, went to the drawing. Tab goes from the power to the speed and stays there.
- A button of the inspector or of a layer pressed right after a value typed does what it says. Its click got lost where the value drew the panel anew meanwhile.
- A button, a list and a box of the inspector reached by the keyboard keep the focus after they were used.
- An address typed to pair a device stays in its field as the search ends, and so does the focus.
- The width or height typed for a turned ellipse no longer moves it to the side: its left or top edge stays, as that of one that isn't turned.
- The window says in German, too, why a formula, a parameter, a stretch, a living hinge, a sticker sheet, vinyl in colours, weeding lines, words on a card or an iron-on template can't be made, and what helps there. It showed the English words meant for the agent, with the names of its tools.
- The bar above the canvas says in German, too, why no subject was cut out, no line drawing, text or 3D model came of a picture, and what you can do about it.
- Escape and Cancel in the editor of an assembly guide ask before they throw your changes away.

### Performance

- The inspector no longer waits for half a second at each change where thousands of objects are selected and thousands lie on a hidden layer.
