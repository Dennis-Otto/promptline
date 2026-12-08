// A stand-in for Codex in the end-to-end test, which makes pictures as `codex exec`
// does for Promptline: it reads the prompt on stdin to its end, says that its thread
// started, and ends. The test lays the pictures of that thread into the folder
// generated_images of CODEX_HOME beforehand, where Promptline takes them from.

process.stdin.resume();
process.stdin.on("end", () => {
  process.stdout.write(
    `${JSON.stringify({ type: "thread.started", thread_id: "e2e-pictures" })}\n`,
  );
});
