### Performance

- **The check of a large drawing and of each turn of the agent is much quicker.** The check
  keeps what it worked out for each object and each part and finds it again for those that
  stayed as they were, and its searches for lines that meet, double or run too close go
  faster. In a large project, the list of the check comes in about 0.15 s instead of about
  1.7 s after a change elsewhere, and the problems that the agent hears of after its turn in
  about 0.5 s instead of about 3 s. It finds exactly the same as before.
