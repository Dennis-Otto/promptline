### Performance

- **The agent uses far less of your quota on a large drawing.** It read the whole drawing again
  and again, a dozen times and more in one answer, and in one project that took all of the
  hours of its model. Now each answer of `get_document`, `list_parts` and `read_bed` carries
  the version of the drawing, and the agent reads again only what changed since, by it or by
  you in the window, as its instructions tell it. With the calls of two real chats, the answers
  of the tools that read took about two thirds fewer tokens: 1.15 and 1.01 million before, 0.38
  and 0.33 million now.
- **Shorter answers of the tools besides.** The list of the parts names a plate once and leaves
  out what a part doesn't have, the zone on the bed comes straight within half a millimetre
  instead of in the steps of the pixels of its photo (half the size), the check lists the first
  30 objects of a finding and counts the rest, and switching a plate answers in a line rather
  than with the ids of all its objects.
