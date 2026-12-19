// The lines that Codex writes into the file of each of its sessions, its rollout, of
// the tokens of the thread so far and the limits of the user's ChatGPT, for the tests
// that read them: what codex-cli 0.178 writes, cut to what Promptline reads.

/** A line of a rollout of Codex with the tokens of its thread so far and the limits, as Codex writes it. */
export function tokenCountLine(
  input: number,
  cached: number,
  output: number,
  hours: number | null = 20,
  week = 5,
  timestamp = "2026-12-19T09:00:00.000Z",
): string {
  return JSON.stringify({
    timestamp,
    type: "event_msg",
    payload: {
      type: "token_count",
      info: {
        total_token_usage: {
          input_tokens: input,
          cached_input_tokens: cached,
          output_tokens: output,
          reasoning_output_tokens: 0,
          total_tokens: input + output,
        },
      },
      rate_limits:
        hours === null
          ? null
          : {
              limit_id: "codex",
              primary: {
                used_percent: hours,
                window_minutes: 300,
                resets_at: 1_797_681_600,
              },
              secondary: {
                used_percent: week,
                window_minutes: 10_080,
                resets_at: 1_798_156_800,
              },
              plan_type: "plus",
            },
    },
  });
}
