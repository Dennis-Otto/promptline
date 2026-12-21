# Pictures of a key show what they cost, and a budget limits them

- Status: accepted
- Date: 2026-12-20

## Context

[Decision 0009](0009-images-come-from-a-tool-of-any-provider.md) let providers with an API key follow ChatGPT through Codex as makers of pictures, and the OpenAI API was the first. Users asked for Nano Banana of Google, the models of pictures of the Gemini API, which cost from $0.034 a picture. A picture of a key costs the user's own money, in US dollars, for each request, and a job of four drafts makes four requests; the app showed nothing of it. Neither OpenAI nor Google lets a key read what is left of its credit, and Google signs a desktop app in only through a project of Google Cloud of its own, so a key from Google AI Studio is the way in. Besides, OpenAI shut down `gpt-image-1`, which the OpenAI API of Promptline asked for, on 23 October 2026.

## Options

1. Add Nano Banana beside the OpenAI API and leave what pictures cost to the pages of the providers.
2. Add Nano Banana, and have the app say what pictures of a key cost, from the prices of the providers and the tokens of each answer, and keep what each month cost against a budget that the user sets.
3. Make pictures of every provider through OpenRouter alone, whose key can read its credit and whose answers say what they cost, in place of the keys of OpenAI and Google.

## Decision

Option 2. `src/shared/picture-models.ts` names each picture model with its provider, its model and the rates of its tokens, as the pages of the providers gave them on a day it names, and the price of a picture where the provider gives one:

- **Before:** the list of picture models under the chat names the price of a picture, the row of a job that runs what the job will cost, and `generate_pictures` gives the agent the same estimate.
- **After:** once a job is done, the chat says what it cost, from the tokens that the answer counted, and what this month cost so far. Each picture keeps the cost of its own request with its prompt, which the inspector names.
- **The budget:** the settings take a budget of the pictures of a month, empty for none. The app keeps what each month cost in `picture-spend.json`, and refuses a new job once this month and the estimate of the job go beyond the budget, or, where the provider prices no picture, once this month reached it.
- **The key:** the settings open the page where a provider makes a key, and ask the provider once, by a request that costs nothing, whether it takes a key before they save it.

Nano Banana 3 and Nano Banana Pro come by `generateContent` of the Gemini API, which Google keeps beside its newer Interactions API, at 1K, a request for each draft as the drafts of the OpenAI API come. The OpenAI API asks for `gpt-image-2.6-sunburst`, which OpenAI names in place of `gpt-image-1`. Option 3 follows as a provider of its own, beside the keys of OpenAI and Google, for those who would rather sign in than make a key; it doesn't replace them, as it adds 5.5 % to each credit bought.

## Consequences

- The user sees what a picture of a key costs before asking for it and after, and a budget stops a chat that would make more than the user wants to pay.
- The prices are those of a day: when a provider changes them, `src/shared/picture-models.ts` changes with them, and the settings say from which day they are.
- The app counts only what it asked for itself: pictures made with the same key elsewhere don't count towards its budget, and the pages of the providers stay what they bill.
- OpenAI prices no picture before, so a job of the OpenAI API shows what it cost only once it is done, and its budget stops a job only once the month reached it.
- No test calls the APIs: their tests answer as the references of the APIs say, so a change of an API shows only in use.
