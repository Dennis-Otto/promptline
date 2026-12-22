### Features

- **Which phone is which:** the list of paired phones in *File > Phone…* says when each phone was last used, or that its page is open now, so that you take the right one of two iPhones off the list.

### Bug fixes

- **Pictures that didn't come:** where only some of the pictures that you asked for come, as where the picture model refuses one, the chat says how many are missing and why. Before, there were just fewer of them. The agent learns it too.
- **Why the OpenAI API made no picture:** a key that it doesn't take, credit used up and too many requests each say what to do. The chat blamed the rules of the picture model for them, and for a computer without a connection as well. It no longer keeps the first and last characters of a key that OpenAI refused.
- **What a picture cost counts** towards the month also where the picture came but couldn't be saved, as on a full disk, and a refusal that OpenRouter sends late says its reason.
- **The phone that you use stays paired:** an eleventh phone takes the place of the one longest unused, no longer of the one paired first. A crash or a power cut can't empty the list of paired phones any more.
- **The page of the phone:** Promptline takes only requests in the form in which its own page sends them.
- **Papercraft on a full drawing:** where a drawing has no plates left for all the sheets of a paper model, Promptline says so and changes nothing. Before, it laid the pieces across the other plates and said that all was well.
- **The push through Home Assistant** says why it didn't go through, such as a name that isn't found, not only *fetch failed*.
