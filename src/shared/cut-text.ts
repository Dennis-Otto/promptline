/**
 * The first characters of a text, at most `most` of them as JavaScript counts them, never
 * half of one that takes two, such as an emoji: the API of an agent refuses the whole
 * message for the half that is left.
 */
export function cutText(text: string, most: number): string {
  const last = text.charCodeAt(most - 1);
  const halved = text.length > most && last >= 0xd800 && last <= 0xdbff;
  return text.slice(0, halved ? most - 1 : most);
}
