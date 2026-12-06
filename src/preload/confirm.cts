// The preload script of the window that asks before the X1 moves its head: it gives
// its page the question, a way to say how high it is, and the answer, nothing else. A
// sandboxed preload can require nothing but electron, so it stays one file; the E2E
// test covers it.
const { contextBridge, ipcRenderer } =
    require("electron") as typeof import("electron");

contextBridge.exposeInMainWorld("confirmation", {
    // The question that the main process asks in this window.
    request: (): Promise<unknown> => ipcRenderer.invoke("confirm-request"),
    // How high the page is, whereupon the window shows at that height.
    fit: (height: number): void => ipcRenderer.send("confirm-fit", height),
    // The number of the button pressed.
    answer: (response: number): void =>
        ipcRenderer.send("confirm-answer", response),
});
