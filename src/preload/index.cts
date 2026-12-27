// The preload script, which a sandboxed renderer runs before its page: it gives the
// page only the calls of window.app and nothing of Node. A sandboxed preload can
// require nothing but electron, so it stays one file; the E2E test covers it.
const { contextBridge, ipcRenderer, webUtils } =
    require("electron") as typeof import("electron");

contextBridge.exposeInMainWorld("app", {
    // The document as the main process has it, which the page draws.
    document: (): Promise<unknown> => ipcRenderer.invoke("document"),
    // The accent colour of the system and its name, for the look of the window.
    appearance: (): Promise<unknown> => ipcRenderer.invoke("appearance"),
    // The document again after each step, by hand or of an agent, which the page draws:
    // whole the first time, then what the step changed, which the page applies.
    onDocumentChanged: (listener: (message: unknown) => void): void => {
        ipcRenderer.on("document-changed", (_event, message) =>
            listener(message),
        );
    },
    // What the thread that read a project just opened worked out ahead of it.
    onOpenedAhead: (listener: (message: unknown) => void): void => {
        ipcRenderer.on("opened-ahead", (_event, message) => listener(message));
    },
    // The document whole, for a page that got a change of one it doesn't have.
    documentWhole: (): Promise<unknown> => ipcRenderer.invoke("document-whole"),
    // What a nesting tries while it searches, then null, which the page shows.
    onNestProgress: (listener: (look: unknown) => void): void => {
        ipcRenderer.on("nest-progress", (_event, look) => listener(look));
    },
    // Nests objects beside the main process, and ends the nesting that searches.
    nest: (
        ids: readonly string[],
        turn: boolean,
        sheet = false,
        space: unknown = {},
    ): Promise<unknown> =>
        ipcRenderer.invoke("nest", {
            ...(space as object),
            ids,
            turn,
            sheet,
        }),
    nestCancel: (): Promise<unknown> => ipcRenderer.invoke("nest-cancel"),
    // Puts the parts of the drawing together in 3D by their joints, beside the main process.
    assemble: (): Promise<unknown> => ipcRenderer.invoke("assemble"),
    // How a depth map comes along, which the page shows above the canvas.
    onDepthProgress: (listener: (look: unknown) => void): void => {
        ipcRenderer.on("depth-progress", (_event, look) => listener(look));
    },
    // A depth map of a picture, made one way, and the model for the page's worker.
    depthMap: (
        id: string,
        method: string,
        invert?: boolean,
    ): Promise<unknown> =>
        ipcRenderer.invoke("depth-map", { id, method, invert }),
    printPass: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("print-pass", ask),
    depthModel: (): Promise<unknown> => ipcRenderer.invoke("depth-model"),
    // A model of 3D of a picture, which the page's worker makes for the main process,
    // TripoSR's files for it, and the model that the button of the inspector asks for.
    onImage3d: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("image3d", (_event, asked) => listener(asked));
    },
    answerImage3d: (id: number, answer: unknown): void =>
        ipcRenderer.send("image3d-answer", id, answer),
    image3dProgress: (id: number, stage: unknown): void =>
        ipcRenderer.send("image3d-progress", id, stage),
    image3dModel: (): Promise<unknown> => ipcRenderer.invoke("image3d-model"),
    image3dCutter: (): Promise<unknown> => ipcRenderer.invoke("image3d-cutter"),
    linesModel: (): Promise<unknown> => ipcRenderer.invoke("lines-model"),
    samModel: (): Promise<unknown> => ipcRenderer.invoke("sam-model"),
    // The text of a picture, which Tesseract reads in the page for the main process, its
    // language data, and the texts that the menu asks for in a picture's place.
    onText: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("text", (_event, asked) => listener(asked));
    },
    answerText: (id: number, answer: unknown): void =>
        ipcRenderer.send("text-answer", id, answer),
    textProgress: (id: number): void => ipcRenderer.send("text-progress", id),
    textModel: (): Promise<unknown> => ipcRenderer.invoke("text-model"),
    // What the user says to the chat: whether Whisper is there or comes, and its files.
    speechOffer: (kind: string): Promise<unknown> =>
        ipcRenderer.invoke("speech-offer", kind),
    speechModel: (kind: string): Promise<unknown> =>
        ipcRenderer.invoke("speech-model", kind),
    readTextHere: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("read-text", id),
    pictureModel3d: (id: string, method: string): Promise<unknown> =>
        ipcRenderer.invoke("picture-model3d", { id, method }),
    upscaleModel: (): Promise<unknown> => ipcRenderer.invoke("upscale-model"),
    picturePpi: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("picture-ppi", id),
    // An inlay that the page made, its inserts nested beside the main process.
    inlay: (label: string, operations: readonly unknown[]): Promise<unknown> =>
        ipcRenderer.invoke("inlay", { label, operations }),
    // A series of names: what becomes of each name before it is made, and the series,
    // made and nested beside the main process.
    personalizePlan: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("personalize-plan", ask),
    personalize: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("personalize", ask),
    // Papercraft: a file of a model chosen in the main process, and a model unfolded
    // into paper beside it.
    papercraftFile: (): Promise<unknown> =>
        ipcRenderer.invoke("papercraft-file"),
    papercraft: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("papercraft", ask),
    // A model of 3D taken apart into flat parts: its file chosen in the main process,
    // how thick the material of the drawing is, and the parts made of it.
    flatFile: (): Promise<unknown> => ipcRenderer.invoke("flat-file"),
    flatThickness: (): Promise<unknown> => ipcRenderer.invoke("flat-thickness"),
    flatParts: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("flat-parts", ask),
    // A picture all the way round a cup: started in the background, what comes of it,
    // and the picture laid round the cup.
    wrapPicture: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("wrap-picture", ask),
    placeWrap: (file: string): Promise<unknown> =>
        ipcRenderer.invoke("wrap-place", file),
    onWrapLook: (listener: (look: unknown) => void): void => {
        ipcRenderer.on("wrap-look", (_event, look) => listener(look));
    },
    // A message to the agent of the chat, whose events come back one by one, with a
    // picture of a slideshow that the user chose.
    chat: (
        prompt: string,
        files: readonly { name: string; data: Uint8Array }[] = [],
        references: readonly unknown[] = [],
        choice: unknown = null,
    ): Promise<readonly string[] | undefined> =>
        ipcRenderer.invoke("chat", prompt, files, references, choice),
    onChatEvent: (listener: (event: unknown) => void): void => {
        ipcRenderer.on("chat-event", (_event, chat) => listener(chat));
    },
    // The drawing before the steps of an answer of the agent, for a look at it.
    turnBefore: (turn: string): Promise<unknown> =>
        ipcRenderer.invoke("turn-before", turn),
    // Takes back the steps of an answer as one step, with those after it where asked.
    undoTurn: (turn: string, all: boolean): Promise<unknown> =>
        ipcRenderer.invoke("undo-turn", turn, all),
    // Brings back the steps of an answer taken back.
    redoTurn: (turn: string): Promise<unknown> =>
        ipcRenderer.invoke("redo-turn", turn),
    // Where the steps of each answer stand in the history, as they change.
    onTurnsChanged: (listener: (turns: unknown) => void): void => {
        ipcRenderer.on("turns-changed", (_event, turns) => listener(turns));
    },
    // The limits of the user's plans as the agents told them last, and as they tell them anew.
    agentLimits: (): Promise<unknown> => ipcRenderer.invoke("agent-limits"),
    onAgentLimits: (listener: (limits: unknown) => void): void => {
        ipcRenderer.on("agent-limits", (_event, limits) => listener(limits));
    },
    // Ends the turn of the agent that runs.
    stopChat: (): Promise<void> => ipcRenderer.invoke("chat-stop"),
    // Starts the agent for the message that the user starts to write, with files or not.
    warmChat: (files: boolean): void => ipcRenderer.send("chat-warm", files),
    // Ends the try of the turn that hangs, which then sends its message once more.
    retryChat: (): Promise<void> => ipcRenderer.invoke("chat-retry"),
    // The task that a limit stopped no longer goes on by itself once the limit starts anew.
    cancelChatResume: (): Promise<void> =>
        ipcRenderer.invoke("chat-limit-cancel"),
    // A message for the turn that runs, with its files, which its agent reads at its next step.
    steerChat: (
        id: string,
        prompt: string,
        references: readonly unknown[] = [],
        choice: unknown = null,
        files: readonly unknown[] = [],
    ): Promise<boolean> =>
        ipcRenderer.invoke("chat-steer", id, prompt, references, choice, files),
    // The chat of the project, which its file keeps, and the chat of one opened or new.
    chatLog: (): Promise<unknown> => ipcRenderer.invoke("chat-log"),
    onChatReplaced: (listener: (message: unknown) => void): void => {
        ipcRenderer.on("chat-replaced", (_event, message) => listener(message));
    },
    // A step by hand, which the main process checks and commits to the history.
    edit: (
        label: string,
        operations: unknown,
        joins?: string,
        tab?: number,
    ): Promise<string | null> =>
        ipcRenderer.invoke("edit", { label, operations, joins, tab }),
    undo: (): Promise<string | null> => ipcRenderer.invoke("undo"),
    redo: (): Promise<string | null> => ipcRenderer.invoke("redo"),
    history: (): Promise<unknown> => ipcRenderer.invoke("history"),
    goToStep: (position: number): Promise<unknown> =>
        ipcRenderer.invoke("history-go", position),
    // A checkpoint kept under a name, or brought back as one step.
    checkpoint: (
        request: { keep: string } | { restore: string },
    ): Promise<unknown> => ipcRenderer.invoke("history-checkpoint", request),
    // The project: its title, a command of the menu File, and that menu itself.
    project: (command?: string): Promise<string> =>
        ipcRenderer.invoke("project", command),
    exportSelection: (ids: readonly string[]): Promise<boolean> =>
        ipcRenderer.invoke("export-selection", ids),
    onProjectChanged: (listener: (title: string) => void): void => {
        ipcRenderer.on("project-changed", (_event, title) => listener(title));
    },
    // The tabs of the documents: the list, a tab chosen or closed, and each change.
    tabs: (): Promise<unknown> => ipcRenderer.invoke("tabs"),
    // A picture chosen in the slideshow of the chat: kept, and placed where wanted.
    pickPicture: (file: string, place: boolean): Promise<boolean> =>
        ipcRenderer.invoke("picture-pick", file, place),
    cancelPictures: (job: string): Promise<boolean> =>
        ipcRenderer.invoke("picture-cancel", job),
    regionEdit: (ask: {
        file: string;
        mask: Uint8Array;
        prompt: string;
    }): Promise<{ job: string } | { problem: string }> =>
        ipcRenderer.invoke("region-edit", ask),
    changeName: (
        id: string,
        text: string,
    ): Promise<{ job: string } | { refused: string }> =>
        ipcRenderer.invoke("change-name", { id, text }),
    // A list of names for a design: how it stands, the names drawn, one of them drawn
    // again, taken in another draft or left out, and the pieces laid onto the plates.
    namesLook: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("names-look", ask),
    namesDraw: (ask: unknown, again?: string): Promise<unknown> =>
        ipcRenderer.invoke("names-draw", ask, again),
    namesChange: (ask: unknown, name: string, act: string): Promise<unknown> =>
        ipcRenderer.invoke("names-change", ask, name, act),
    namesDrawn: (ids: readonly string[]): Promise<unknown> =>
        ipcRenderer.invoke("names-drawn", ids),
    namesLay: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("names-lay", ask),
    onNamesChanged: (listener: () => void): void => {
        ipcRenderer.on("names-changed", () => listener());
    },
    styleReference: (change: unknown): Promise<boolean> =>
        ipcRenderer.invoke("style-reference", change),
    // A project made on several devices: a step, or a part of the offset test, opened
    // in xTool Studio.
    workflow: (ask: unknown): Promise<unknown> =>
        ipcRenderer.invoke("workflow", ask),
    // A file of the chat, such as a guide or a picture, saved where the user chooses.
    downloadFile: (asked: {
        file?: string;
        url?: string;
        name?: string;
    }): Promise<string> => ipcRenderer.invoke("chat-download", asked),
    // A PDF of the chat opened in the program of the system.
    openFile: (file: string): Promise<boolean> =>
        ipcRenderer.invoke("chat-open", file),
    // A picture of the chat whole, as a data URL; null for one that it doesn't hold.
    chatPicture: (file: string): Promise<string | null> =>
        ipcRenderer.invoke("chat-picture", file),
    // An assembly guide of the chat for its editor, the pictures of the chat that it
    // offers, and the guide edited, saved as a new version.
    guideRead: (file: string): Promise<unknown> =>
        ipcRenderer.invoke("guide-read", file),
    guidePictures: (): Promise<unknown> => ipcRenderer.invoke("guide-pictures"),
    guideUpdate: (draft: unknown): Promise<unknown> =>
        ipcRenderer.invoke("guide-update", draft),
    guideSave: (draft: unknown): Promise<unknown> =>
        ipcRenderer.invoke("guide-save", draft),
    selectTab: (id: number): Promise<boolean> =>
        ipcRenderer.invoke("tab-select", id),
    closeTab: (id: number): Promise<boolean> =>
        ipcRenderer.invoke("tab-close", id),
    tabAction: (action: string, id: number, index?: number): Promise<boolean> =>
        ipcRenderer.invoke("tab-action", action, id, index),
    onTabsChanged: (listener: (tabs: unknown) => void): void => {
        ipcRenderer.on("tabs-changed", (_event, tabs) => listener(tabs));
    },
    fileMenu: (x: number, y: number): Promise<void> =>
        ipcRenderer.invoke("file-menu", x, y),
    // The context menu of the canvas, and the command that the user chose in it.
    contextMenu: (items: unknown): Promise<void> =>
        ipcRenderer.invoke("context-menu", items),
    onMenuCommand: (listener: (command: string) => void): void => {
        ipcRenderer.on("menu-command", (_event, command) => listener(command));
    },
    // The settings of the app: read, changed, and opened from the menu of macOS.
    settings: (): Promise<unknown> => ipcRenderer.invoke("settings"),
    // The projects opened last, for the start page, and one of them opened.
    recentFiles: (): Promise<unknown> => ipcRenderer.invoke("recent-files"),
    openRecent: (file: string): Promise<void> =>
        ipcRenderer.invoke("open-recent", file),
    // A file dropped onto the window, by its path, which only the preload knows: a
    // project opens, a drawing or a picture comes into the document.
    dropFile: (file: File): Promise<unknown> =>
        ipcRenderer.invoke("drop-file", webUtils.getPathForFile(file)),
    // The recipes of the chat: listed, saved and deleted.
    recipes: (): Promise<unknown> => ipcRenderer.invoke("recipes"),
    saveRecipe: (recipe: unknown): Promise<unknown> =>
        ipcRenderer.invoke("recipe-save", recipe),
    deleteRecipe: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("recipe-delete", id),
    // The user's library of materials: listed, a material saved, added, deleted,
    // Promptline's brought back, an example photo kept, and each change heard of.
    startMaterial: (id: string): Promise<boolean> =>
        ipcRenderer.invoke("start-material", id),
    materials: (): Promise<unknown> => ipcRenderer.invoke("materials"),
    // The design of the tab that shows, built in 3D in SolidCraft's window.
    solidcraft: (): Promise<unknown> => ipcRenderer.invoke("solidcraft-build"),
    model3d: (held: unknown): Promise<unknown> =>
        ipcRenderer.invoke("model3d", held),
    // The crystal of the plate that shows, in 3D, and saved for xTool Studio; the chat
    // that opens its view.
    crystalScene: (): Promise<unknown> => ipcRenderer.invoke("crystal-scene"),
    exportCrystal: (): Promise<unknown> => ipcRenderer.invoke("crystal-export"),
    onCrystalShown: (listener: (view: unknown) => void): void => {
        ipcRenderer.on("crystal-shown", (_event, view) => listener(view));
    },
    saveMaterial: (material: unknown): Promise<unknown> =>
        ipcRenderer.invoke("material-save", material),
    addMaterial: (name: string, from: string): Promise<unknown> =>
        ipcRenderer.invoke("material-add", name, from),
    deleteMaterial: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("material-delete", id),
    restoreMaterials: (id?: string): Promise<unknown> =>
        ipcRenderer.invoke("materials-restore", id),
    addMaterialSample: (id: string, request: unknown): Promise<unknown> =>
        ipcRenderer.invoke("material-sample", id, request),
    onMaterials: (listener: (view: unknown) => void): void => {
        ipcRenderer.on("materials", (_event, view) => listener(view));
    },
    // The user's blanks: listed, kept, deleted, and one taken for this drawing or a new one.
    blanks: (): Promise<unknown> => ipcRenderer.invoke("blanks"),
    saveBlank: (blank: unknown): Promise<unknown> =>
        ipcRenderer.invoke("blank-save", blank),
    deleteBlank: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("blank-delete", id),
    takeBlank: (id: string, fresh: boolean): Promise<unknown> =>
        ipcRenderer.invoke("blank-take", id, fresh),
    onBlanksChanged: (listener: (blanks: unknown) => void): void => {
        ipcRenderer.on("blanks-changed", (_event, blanks) => listener(blanks));
    },
    // The user's stock: listed, kept, counted by hand, deleted, an offcut found that takes
    // the drawing, the drawing laid onto one, and a job booked out as the user chose.
    stock: (): Promise<unknown> => ipcRenderer.invoke("stock"),
    saveStock: (record: unknown, from?: number): Promise<unknown> =>
        ipcRenderer.invoke("stock-save", record, from),
    countStock: (id: string, count: number): Promise<unknown> =>
        ipcRenderer.invoke("stock-count", id, count),
    deleteStock: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("stock-delete", id),
    fitStock: (): Promise<unknown> => ipcRenderer.invoke("stock-fit"),
    takeStock: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("stock-take", id),
    bookStock: (choice: unknown, order?: string): Promise<unknown> =>
        ipcRenderer.invoke("stock-book", choice, order),
    onStockChanged: (listener: (stock: unknown) => void): void => {
        ipcRenderer.on("stock-changed", (_event, stock) => listener(stock));
    },
    onStockFitting: (listener: (told: unknown) => void): void => {
        ipcRenderer.on("stock-fitting", (_event, told) => listener(told));
    },
    // The user's templates: listed, the selection or the drawing saved as one,
    // renamed and deleted.
    templates: (): Promise<unknown> => ipcRenderer.invoke("templates"),
    saveTemplate: (name: string, ids: readonly string[]): Promise<unknown> =>
        ipcRenderer.invoke("template-save", name, ids),
    renameTemplate: (id: string, name: string): Promise<unknown> =>
        ipcRenderer.invoke("template-rename", id, name),
    deleteTemplate: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("template-delete", id),
    onTemplatesChanged: (listener: () => void): void => {
        ipcRenderer.on("templates-changed", () => listener());
    },
    onRecipes: (listener: (recipes: unknown) => void): void => {
        ipcRenderer.on("recipes-changed", (_event, recipes) =>
            listener(recipes),
        );
    },
    // The library that the computers of the user share through a folder: how it stands,
    // the folder chosen, looked at or left, and a version kept aside taken back or
    // thrown away.
    librarySharing: (): Promise<unknown> =>
        ipcRenderer.invoke("library-sharing"),
    chooseSharedLibrary: (): Promise<unknown> =>
        ipcRenderer.invoke("library-sharing-choose"),
    shareLibraryNow: (): Promise<unknown> =>
        ipcRenderer.invoke("library-sharing-now"),
    leaveSharedLibrary: (): Promise<unknown> =>
        ipcRenderer.invoke("library-sharing-leave"),
    showSharedLibrary: (): Promise<unknown> =>
        ipcRenderer.invoke("library-sharing-show"),
    takeSharedBack: (file: string): Promise<unknown> =>
        ipcRenderer.invoke("library-sharing-back", file),
    forgetShared: (file: string): Promise<unknown> =>
        ipcRenderer.invoke("library-sharing-forget", file),
    onLibrarySharing: (listener: (state: unknown) => void): void => {
        ipcRenderer.on("library-sharing", (_event, state) => listener(state));
    },
    // How the user's jobs came out: listed by material, said, deleted, and a photo made small.
    results: {
        list: (material?: string): Promise<unknown> =>
            ipcRenderer.invoke("results", material),
        add: (answers: unknown): Promise<unknown> =>
            ipcRenderer.invoke("results-add", answers),
        remove: (id: string): Promise<unknown> =>
            ipcRenderer.invoke("result-delete", id),
        photo: (bytes: Uint8Array): Promise<unknown> =>
            ipcRenderer.invoke("result-photo", bytes),
        onChanged: (listener: () => void): void => {
            ipcRenderer.on("results-changed", () => listener());
        },
    },
    // The orders of the user: listed, opened, made, changed and deleted, with the project
    // and the files for xTool Studio of each, of which the user says which one ran.
    orders: {
        list: (): Promise<unknown> => ipcRenderer.invoke("orders"),
        here: (): Promise<unknown> => ipcRenderer.invoke("order-here"),
        open: (id: string): Promise<unknown> =>
            ipcRenderer.invoke("order-open", id),
        draft: (): Promise<unknown> => ipcRenderer.invoke("order-draft"),
        add: (fields: unknown): Promise<unknown> =>
            ipcRenderer.invoke("order-add", fields),
        save: (id: string, fields: unknown): Promise<unknown> =>
            ipcRenderer.invoke("order-save", id, fields),
        remove: (id: string): Promise<unknown> =>
            ipcRenderer.invoke("order-delete", id),
        picture: (id: string): Promise<unknown> =>
            ipcRenderer.invoke("order-picture", id),
        project: (id: string, from: string): Promise<unknown> =>
            ipcRenderer.invoke("order-project", id, from),
        show: (id: string): Promise<unknown> =>
            ipcRenderer.invoke("order-show", id),
        price: (count: number): Promise<unknown> =>
            ipcRenderer.invoke("order-price", count),
        ran: (id: string, run: string, ran: boolean): Promise<unknown> =>
            ipcRenderer.invoke("order-ran", id, run, ran),
        again: (
            id: string,
            run: string | undefined,
            anyway: boolean,
        ): Promise<unknown> =>
            ipcRenderer.invoke("order-again", id, run, anyway),
        csv: (): Promise<unknown> => ipcRenderer.invoke("orders-csv"),
        onChanged: (listener: () => void): void => {
            ipcRenderer.on("orders-changed", () => listener());
        },
        onHere: (listener: (order: unknown) => void): void => {
            ipcRenderer.on("order-here", (_event, order) => listener(order));
        },
    },
    // The updates of an installed app: what is known, looked for, downloaded, installed.
    updateState: (): Promise<unknown> => ipcRenderer.invoke("update-state"),
    checkUpdates: (): Promise<unknown> => ipcRenderer.invoke("update-check"),
    downloadUpdate: (): Promise<unknown> =>
        ipcRenderer.invoke("update-download"),
    installUpdate: (): Promise<unknown> => ipcRenderer.invoke("update-install"),
    openUpdatePage: (): Promise<unknown> => ipcRenderer.invoke("update-page"),
    onUpdate: (listener: (state: unknown) => void): void => {
        ipcRenderer.on("update-changed", (_event, state) => listener(state));
    },
    onUpdateOpen: (listener: () => void): void => {
        ipcRenderer.on("update-open", () => listener());
    },
    // The models of Codex that the chat offers, or null without Codex.
    chatModels: (): Promise<unknown> => ipcRenderer.invoke("chat-models"),
    agentReadiness: (): Promise<unknown> =>
        ipcRenderer.invoke("agent-readiness"),
    agentSetup: (agent: string, step: string): Promise<unknown> =>
        ipcRenderer.invoke("agent-setup", agent, step),
    // The errors of the page, kept with those of the app, and the report of them.
    reportProblem: (problem: unknown): Promise<unknown> =>
        ipcRenderer.invoke("report-problem", problem),
    problemReport: (): Promise<unknown> => ipcRenderer.invoke("problem-report"),
    openIssue: (): Promise<unknown> => ipcRenderer.invoke("open-issue"),
    // An address that an answer of the agent leads to, once the user said so.
    openLink: (address: string): Promise<unknown> =>
        ipcRenderer.invoke("open-link", address),
    orderFiles: (plates: unknown[]): Promise<unknown> =>
        ipcRenderer.invoke("order-files", plates),
    // The quote of the open document, and its PDF saved where the user chooses.
    quote: (asked: unknown): Promise<unknown> =>
        ipcRenderer.invoke("quote", asked),
    quotePdf: (asked: unknown): Promise<unknown> =>
        ipcRenderer.invoke("quote-pdf", asked),
    // The plate that the window shows, which xTool Studio opens.
    plate: (at?: number): Promise<unknown> => ipcRenderer.invoke("plate", at),
    // A plate that the agent shows, as a click on it does, which the window glides to.
    onPlateShown: (listener: (at: unknown) => void): void => {
        ipcRenderer.on("plate-shown", (_event, at) => listener(at));
    },
    // A file that came in, with the layers that it added.
    onImported: (listener: (file: unknown) => void): void => {
        ipcRenderer.on("imported", (_event, file) => listener(file));
    },
    // The phone in the home network: on or off, its QR code, the phones paired, and
    // each message of a phone, which the page sends as its own.
    phone: {
        status: (pairs = true): Promise<unknown> =>
            ipcRenderer.invoke("phone-status", pairs),
        set: (on: boolean): Promise<unknown> =>
            ipcRenderer.invoke("phone-set", on),
        remove: (id: string): Promise<unknown> =>
            ipcRenderer.invoke("phone-remove", id),
        // The push of Home Assistant: where it goes, a change of it, and a try.
        notify: (): Promise<unknown> => ipcRenderer.invoke("phone-notify"),
        setNotify: (raw: unknown): Promise<unknown> =>
            ipcRenderer.invoke("phone-notify-set", raw),
        testNotify: (): Promise<unknown> =>
            ipcRenderer.invoke("phone-notify-test"),
        onChanged: (listener: () => void): void => {
            ipcRenderer.on("phone-changed", () => listener());
        },
        onPrompt: (listener: (message: unknown) => void): void => {
            ipcRenderer.on("phone-prompt", (_event, message) =>
                listener(message),
            );
        },
        // A recipe or a template that a phone runs, and whether the window ran it.
        onRun: (listener: (asked: unknown) => void): void => {
            ipcRenderer.on("phone-run", (_event, asked) => listener(asked));
        },
        answerRun: (id: number, answer: unknown): void =>
            ipcRenderer.send("phone-run-answer", id, answer),
    },
    setSettings: (changes: unknown): Promise<unknown> =>
        ipcRenderer.invoke("set-settings", changes),
    onSettingsChanged: (listener: (settings: unknown) => void): void => {
        ipcRenderer.on("settings-changed", (_event, settings) =>
            listener(settings),
        );
    },
    onOpenSettings: (listener: () => void): void => {
        ipcRenderer.on("open-settings", () => listener());
    },
    // The MCP clients that the user allows: listed, allowed by a name, and taken back.
    mcpClients: (): Promise<unknown> => ipcRenderer.invoke("mcp-clients"),
    allowMcpClient: (name: string): Promise<unknown> =>
        ipcRenderer.invoke("mcp-client-allow", name),
    revokeMcpClient: (id: string): Promise<unknown> =>
        ipcRenderer.invoke("mcp-client-revoke", id),
    // The keys of other providers of pictures: saved and removed, never read back.
    providerKeys: (): Promise<unknown> => ipcRenderer.invoke("provider-keys"),
    setProviderKey: (provider: string, key: string): Promise<unknown> =>
        ipcRenderer.invoke("provider-key-set", provider, key),
    removeProviderKey: (provider: string): Promise<unknown> =>
        ipcRenderer.invoke("provider-key-remove", provider),
    // The page of a provider where a key is made, and what the pictures of the keys
    // cost this month against the budget.
    openKeyPage: (provider: string): Promise<unknown> =>
        ipcRenderer.invoke("provider-key-page", provider),
    pictureSpend: (): Promise<unknown> => ipcRenderer.invoke("picture-spend"),
    // The sign-in at OpenRouter in the browser, what is left of its credit, and its
    // page where credit is added.
    signInOpenRouter: (): Promise<unknown> =>
        ipcRenderer.invoke("openrouter-sign-in"),
    openRouterCredit: (): Promise<unknown> =>
        ipcRenderer.invoke("openrouter-credit"),
    openRouterCreditPage: (): Promise<unknown> =>
        ipcRenderer.invoke("openrouter-credit-page"),
    // The alerts of the main process, which the page shows and answers; that it listens
    // from now on brings it the one that came before, as the app started.
    onAlert: (listener: (alert: unknown) => void): void => {
        ipcRenderer.on("alert", (_event, alert) => listener(alert));
        ipcRenderer.send("alert-listens");
    },
    answerAlert: (id: number, response: number): void =>
        ipcRenderer.send("alert-answer", id, response),
    // The clipboard of the system, which other drawing programs share.
    readClipboard: (): Promise<unknown> => ipcRenderer.invoke("read-clipboard"),
    pasteFile: (at: number): Promise<unknown> =>
        ipcRenderer.invoke("paste-file", at),
    pastePdf: (): Promise<unknown> => ipcRenderer.invoke("paste-pdf"),
    copyText: (text: string): Promise<unknown> =>
        ipcRenderer.invoke("copy-text", text),
    writeClipboard: (svg: string): Promise<unknown> =>
        ipcRenderer.invoke("write-clipboard", svg),
    // The fonts of the system, and a font file that the user loads.
    fonts: (): Promise<unknown> => ipcRenderer.invoke("fonts"),
    fontBytes: (family: string, listed?: boolean): Promise<unknown> =>
        ipcRenderer.invoke("font-bytes", family, listed),
    loadFont: (): Promise<unknown> => ipcRenderer.invoke("load-font"),
    // The geometry that the chat asks for, which the page computes with CanvasKit.
    onGeometry: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("geometry", (_event, asked) => listener(asked));
    },
    answerGeometry: (id: number, answer: unknown): void =>
        ipcRenderer.send("geometry-answer", id, answer),
    // That the page is still at work on it, so that the main process waits on.
    geometryProgress: (id: number): void =>
        ipcRenderer.send("geometry-progress", id),
    // The view of the window that the agent reads and sets, as the user's clicks do.
    onAgentView: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("agent-view", (_event, asked) => listener(asked));
    },
    answerAgentView: (id: number, answer: unknown): void =>
        ipcRenderer.send("agent-view-answer", id, answer),
    // The picture of the artboard that the export asks for, which the page draws.
    onPicture: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("picture", (_event, asked) => listener(asked));
    },
    answerPicture: (id: number, answer: unknown): void =>
        ipcRenderer.send("picture-answer", id, answer),
    // A WebP that came in, which the page writes again as a PNG or a JPEG.
    onWebp: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("webp", (_event, asked) => listener(asked));
    },
    answerWebp: (id: number, answer: unknown): void =>
        ipcRenderer.send("webp-answer", id, answer),
    // The 3D pictures of render_3d, which the page draws with three.js and shadows.
    onModelStills: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("model-stills", (_event, asked) => listener(asked));
    },
    answerModelStills: (id: number, answer: unknown): void =>
        ipcRenderer.send("model-stills-answer", id, answer),
    // That the page drew one more of them, so that the main process waits on.
    modelStillsProgress: (id: number): void =>
        ipcRenderer.send("model-stills-progress", id),
    // The product pictures and animations of render_product, which the page draws.
    onModelProduct: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("model-product", (_event, asked) => listener(asked));
    },
    answerModelProduct: (id: number, answer: unknown): void =>
        ipcRenderer.send("model-product-answer", id, answer),
    modelProductProgress: (id: number): void =>
        ipcRenderer.send("model-product-progress", id),
    // The pixels of a frame of a GIF, as the page draws it, for the thread that makes it.
    modelProductFrame: (ticket: number, at: number, pixels: Uint8Array): void =>
        ipcRenderer.send("model-product-frame", ticket, at, pixels),
    // A product picture from the command of the 3D view, on a card of the chat.
    productPicture: (asked: unknown): Promise<unknown> =>
        ipcRenderer.invoke("product-picture", asked),
    // A small one for the sheet of the window, on no card.
    productPreview: (asked: unknown): Promise<unknown> =>
        ipcRenderer.invoke("product-preview", asked),
    // The sheet that a customer approves: what its page says, and its file saved.
    approval: (asked: unknown): Promise<unknown> =>
        ipcRenderer.invoke("approval", asked),
    approvalSave: (asked: unknown, format: string): Promise<unknown> =>
        ipcRenderer.invoke("approval-save", asked, format),
    // The raster methods of a picture side by side, which the chat asks for.
    onCompare: (listener: (asked: unknown) => void): void => {
        ipcRenderer.on("compare", (_event, asked) => listener(asked));
    },
    answerCompare: (id: number, answer: unknown): void =>
        ipcRenderer.send("compare-answer", id, answer),
    // The user's X1: found, paired by its button, and its photos of the bed.
    laser: {
        status: (): Promise<unknown> => ipcRenderer.invoke("laser-status"),
        discover: (addresses: readonly string[]): Promise<unknown> =>
            ipcRenderer.invoke("laser-discover", addresses),
        pair: (laser: unknown): Promise<unknown> =>
            ipcRenderer.invoke("laser-pair", laser),
        forget: (): Promise<unknown> => ipcRenderer.invoke("laser-forget"),
        capture: (camera: string, thickness: number): Promise<unknown> =>
            ipcRenderer.invoke("laser-capture", camera, thickness),
        // The main process asks the user first, as the head moves to measure.
        captureMeasured: (
            thickness: number,
            aim?: [number, number] | null,
        ): Promise<unknown> =>
            ipcRenderer.invoke(
                "laser-capture-measured",
                thickness,
                aim ?? null,
            ),
        // The main process asks the user first, as the head moves over the bed.
        captureMosaic: (thickness: number, area: unknown): Promise<unknown> =>
            ipcRenderer.invoke("laser-capture-mosaic", thickness, area),
        cancelMosaic: (): Promise<unknown> =>
            ipcRenderer.invoke("laser-cancel-mosaic"),
        align: (thickness: number): Promise<unknown> =>
            ipcRenderer.invoke("laser-align", thickness),
        // The cut lines onto a print of the O1 by its marks, on the X1 or the C1 of the
        // plate shown; the main process asks before the head moves.
        alignMarks: (
            thickness: number,
            selected?: readonly string[],
        ): Promise<unknown> =>
            ipcRenderer.invoke("laser-align-marks", thickness, selected ?? []),
        cutPrint: (kinds?: {
            light?: boolean;
            burns?: boolean;
        }): Promise<unknown> => ipcRenderer.invoke("laser-cut-print", kinds),
        // The main process asks the user first, as the head may move.
        measure: (points: unknown): Promise<unknown> =>
            ipcRenderer.invoke("laser-measure", points),
        // The live video of a camera, or null for none; its pictures come on a port.
        live: (
            camera: string | null,
            thickness: number,
            options: unknown = {},
        ): Promise<unknown> =>
            ipcRenderer.invoke("laser-live", camera, thickness, options),
    },
    // How the live video of the X1 stands, each time that changes.
    onLiveState: (listener: (status: unknown) => void): void => {
        ipcRenderer.on("laser-live-state", (_event, status) =>
            listener(status),
        );
    },
    // The chat switches the live view of the canvas on or off.
    onLiveView: (listener: (request: unknown) => void): void => {
        ipcRenderer.on("live-view", (_event, request) => listener(request));
    },
    // A phone that plays no video wants still pictures of the live video, or no more.
    onLiveFrames: (listener: (on: boolean) => void): void => {
        ipcRenderer.on("live-frames", (_event, on) => listener(on === true));
    },
    // The window minimised or hidden, and shown again, which the page itself doesn't hear.
    onWindowShown: (listener: (shown: boolean) => void): void => {
        ipcRenderer.on("window-shown", (_event, shown) =>
            listener(shown === true),
        );
    },
    onLaserButton: (listener: () => void): void => {
        ipcRenderer.on("laser-button", () => listener());
    },
    onMosaicProgress: (listener: (done: number, of: number) => void): void => {
        ipcRenderer.on("laser-mosaic-progress", (_event, done, of) =>
            listener(done, of),
        );
    },
    // The user's C1: found, paired by its button, and its last scan of the mat.
    cutter: {
        status: (): Promise<unknown> => ipcRenderer.invoke("cutter-status"),
        discover: (addresses: readonly string[]): Promise<unknown> =>
            ipcRenderer.invoke("cutter-discover", addresses),
        pair: (c1: unknown): Promise<unknown> =>
            ipcRenderer.invoke("cutter-pair", c1),
        forget: (): Promise<unknown> => ipcRenderer.invoke("cutter-forget"),
        startScan: (): Promise<unknown> =>
            ipcRenderer.invoke("cutter-start-scan"),
        scan: (): Promise<unknown> => ipcRenderer.invoke("cutter-scan"),
        free: (): Promise<unknown> => ipcRenderer.invoke("cutter-free"),
        cut: (): Promise<unknown> => ipcRenderer.invoke("cutter-cut"),
    },
    onCutterButton: (listener: () => void): void => {
        ipcRenderer.on("cutter-button", () => listener());
    },
    // The user's O1: found, paired by its button, the board in it, a new scan of its
    // board, which the user agrees to first, and its last scan. Nothing prints.
    printer: {
        status: (): Promise<unknown> => ipcRenderer.invoke("printer-status"),
        discover: (addresses: readonly string[]): Promise<unknown> =>
            ipcRenderer.invoke("printer-discover", addresses),
        pair: (o1: unknown): Promise<unknown> =>
            ipcRenderer.invoke("printer-pair", o1),
        forget: (): Promise<unknown> => ipcRenderer.invoke("printer-forget"),
        board: (): Promise<unknown> => ipcRenderer.invoke("printer-board"),
        startScan: (): Promise<unknown> =>
            ipcRenderer.invoke("printer-start-scan"),
        scan: (): Promise<unknown> => ipcRenderer.invoke("printer-scan"),
        cut: (): Promise<unknown> => ipcRenderer.invoke("printer-cut"),
        // The series on its board: blanks, parts that the X1 cut, and jigs.
        blanks: (ids: readonly string[]): Promise<unknown> =>
            ipcRenderer.invoke("printer-blanks", ids),
        parts: (): Promise<unknown> => ipcRenderer.invoke("printer-parts"),
        jig: (ids: readonly string[]): Promise<unknown> =>
            ipcRenderer.invoke("printer-jig", ids),
        jigFill: (ids: readonly string[]): Promise<unknown> =>
            ipcRenderer.invoke("printer-jig-fill", ids),
        // A blank on the scan under the drawing traced exactly, by a click on it.
        trace: (point: readonly [number, number]): Promise<unknown> =>
            ipcRenderer.invoke("printer-trace", point),
    },
    onPrinterButton: (listener: () => void): void => {
        ipcRenderer.on("printer-button", () => listener());
    },
    // The guided test of the devices: where it stands, what the user does in it, its
    // drawing in a tab, and its report, copied or saved.
    deviceTests: {
        state: (): Promise<unknown> => ipcRenderer.invoke("device-tests"),
        act: (action: unknown): Promise<unknown> =>
            ipcRenderer.invoke("device-tests-act", action),
        open: (): Promise<unknown> => ipcRenderer.invoke("device-tests-open"),
        report: (how: string): Promise<unknown> =>
            ipcRenderer.invoke("device-tests-report", how),
    },
    onDeviceTests: (listener: (state: unknown) => void): void => {
        ipcRenderer.on("device-tests-changed", (_event, state) =>
            listener(state),
        );
    },
    // Each step of a scan that the O1 or the C1 runs, for the window or the chat.
    onScanProgress: (
        listener: (device: unknown, progress: unknown) => void,
    ): void => {
        ipcRenderer.on("scan-progress", (_event, device, progress) =>
            listener(device, progress),
        );
    },
});

// The port of the units of the live video, which no bridge passes: it goes to the page
// as a message of its own window, which the page hands to the worker that decodes it.
ipcRenderer.on("laser-live-port", (event) => {
    window.postMessage({ promptline: "laser-live-port" }, "*", [
        ...event.ports,
    ]);
});
