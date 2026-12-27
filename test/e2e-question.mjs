// The question before a device moves or an agent deletes for good, in the app's own window, as the end-to-end tests
// answer it: a yes counts only once the question has shown for a moment, so that a key
// meant for the chat moves nothing (src/main/confirm.ts).

/** Presses the default button of a question, or the one given, until it goes, for 15 seconds at most. */
export async function sayYes(question, button = "#confirm button.default") {
  const until = Date.now() + 15_000;
  while (!question.isClosed()) {
    if (Date.now() > until) {
      throw new Error("The question took no yes within 15 seconds.");
    }
    // The answer closes the window, which may come before the click ends.
    await question.click(button, { timeout: 5_000 }).catch((error) => {
      if (!question.isClosed()) {
        throw error;
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}
