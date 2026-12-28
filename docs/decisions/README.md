# Decisions

The decisions that shape this project, each with its reasons, so that a later change can see why things are as they are. A decision that changes an earlier one gets a new record, and the earlier one says which record replaces it.

Copy [the template](0000-template.md) to a file named after the number of your pull request, or of the issue that the pull request fixes, such as `0312-the-new-way.md`, and describe the decision in the pull request that makes it.

- **The index:** leave the rows below alone. The release writes the row of each new record and the status of each record from its own, so the newest records wait here for the next release; the website lists them at once.
- **The check:** The step *Records of decisions* of `scripts/check.sh` fails when two records share a number, when a file is no record, or when this index lists a record twice, names a file that doesn't exist, names a record by another number or lists the records out of order, and in the CI of a pull request when a new record carries neither number, with the number to take.
- **The fix:** `python3 .github/blueprint.py decisions --fix` fixes what only this index gets wrong, such as the order of the rows.
- **The numbers** have gaps, since each record takes the number of its pull request or issue.

| Record | Decision | Status |
| --- | --- | --- |
| [0001](0001-record-decisions.md) | Record the decisions that shape the project | accepted |
| [0003](0003-promptline-is-an-electron-app.md) | Promptline is an Electron app | accepted |
| [0004](0004-the-agents-are-the-command-line-tools-of-the-user.md) | The agents are the command-line tools of the user | accepted; that Promptline holds no key changed for pictures and 3D models by [0009](0009-images-come-from-a-tool-of-any-provider.md), [0633](0633-a-picture-becomes-a-model-of-3d-by-triposr-here-or-by-fal-ai-where-the-user-asks.md) and [0663](0663-pictures-of-openrouter-come-by-a-sign-in-in-the-browser.md) |
| [0005](0005-one-mcp-server-is-the-only-way-to-change-a-document.md) | One MCP server is the only way an agent changes a document | accepted |
| [0006](0006-every-change-is-an-operation.md) | Every change of a document is an operation | accepted |
| [0007](0007-the-document-measures-in-millimetres-and-knows-its-machine.md) | The document measures in millimetres and knows its machine | accepted; its material presets replaced by [0031](0031-promptline-complements-xtool-studio.md) |
| [0008](0008-canvaskit-draws-the-canvas-on-webgl.md) | CanvasKit draws the canvas on WebGL | accepted |
| [0009](0009-images-come-from-a-tool-of-any-provider.md) | Images come from a tool of any provider | accepted |
| [0010](0010-a-project-is-one-file-with-its-chats.md) | A project is one file with its chats | accepted |
| [0028](0028-the-window-follows-apples-human-interface-guidelines.md) | The window follows Apple's Human Interface Guidelines, with the same icons on every system | accepted |
| [0031](0031-promptline-complements-xtool-studio.md) | Promptline complements xTool Studio instead of replacing it | accepted; that Promptline needs no settings of power and speed changed by [0342](0342-long-work-runs-beside-the-window-and-the-user-watches-it-happen.md), which gives the user a library of materials |
| [0040](0040-everything-is-parametric.md) | Everything in Promptline is parametric | accepted |
| [0217](0217-promptline-links-to-the-x1-for-its-camera-only.md) | Promptline links to the X1 for its camera, never for its jobs | accepted; its "nothing that moves the head" changed by [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) and [0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md) |
| [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) | Promptline moves an xTool device only after the user confirms, and reads the last scans of the O1 and the C1 | accepted; the certificate of the C1 settled by [0243](0243-promptline-trusts-the-c1-by-the-name-in-its-certificate.md), the red dot by [0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md), how it asks by [0306](0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md), its "start no scan" replaced by [0496](0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md) |
| [0240](0240-pictures-are-made-in-the-background.md) | Pictures are made in the background, and the agent holds their place | accepted |
| [0243](0243-promptline-trusts-the-c1-by-the-name-in-its-certificate.md) | Promptline trusts the C1 by the name in its certificate | accepted |
| [0247](0247-the-device-chosen-in-the-sheet-sets-the-artboard.md) | The device chosen in the sheet sets the artboard | accepted |
| [0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md) | Promptline moves the X1 to measure where the user clicks | accepted; it settles the red dot of [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md); what it measures changed by [0306](0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md) |
| [0306](0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md) | The red dot gives the height as xTool Studio shows it, and Promptline asks before the head moves in a window of its own | accepted; it changes what [0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md) measures and how [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) asks |
| [0339](0339-plates-lie-side-by-side-and-the-file-keeps-only-how-many-there-are.md) | Plates lie side by side beside the artboard, and the file keeps only how many there are | accepted; where the plates lie changed by [0384](0384-promptline-builds-the-plates-in-3d-in-solidcraft.md), what the file keeps by [0366](0366-plates-have-names-the-phone-numbers-them-and-a-sketch-takes-any-plate.md) and [0476](0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md), the photo of the bed by [0373](0373-the-photo-of-the-bed-lies-under-any-plate.md) |
| [0342](0342-long-work-runs-beside-the-window-and-the-user-watches-it-happen.md) | Long work runs beside the window, and the user watches it happen | accepted |
| [0345](0345-large-drawings-stay-smooth-every-command-is-one-search-away-and-the-x1-shows-its-live-video.md) | Large drawings stay smooth, every command is one search away, and the X1 shows its live video | accepted |
| [0348](0348-the-phone-shows-the-x1s-live-video-made-once-for-every-phone.md) | The phone shows the X1's live video, made once for every phone | accepted; what the app on the home screen of an iPhone does changed by [0350](0350-the-home-screen-app-hands-the-live-video-to-safari-by-a-link-that-holds-once.md) |
| [0350](0350-the-home-screen-app-hands-the-live-video-to-safari-by-a-link-that-holds-once.md) | The home-screen app hands the live video to Safari by a link that holds once | accepted; how it opens Safari changed by [0357](0357-the-home-screen-app-opens-safari-by-https-which-promptline-answers-with-a-certificate-of-its-own.md) |
| [0354](0354-specks-under-2-mm2-are-the-materials-own-and-a-photo-keeps-no-more-than-a-bed-does.md) | Specks under 2 mm² are the material's own, and a photo keeps no more than a bed does | accepted |
| [0357](0357-the-home-screen-app-opens-safari-by-https-which-promptline-answers-with-a-certificate-of-its-own.md) | The home-screen app opens Safari by HTTPS, which Promptline answers with a certificate of its own | accepted |
| [0359](0359-the-agent-reads-svg-files-a-message-takes-50-files-and-the-user-decides-on-motifs.md) | The agent reads SVG files, a message takes 50 files, and the user decides on motifs | accepted |
| [0360](0360-assembly-guides-and-downloads-in-the-chat.md) | Assembly guides as a PDF, and downloads in the chat | accepted |
| [0364](0364-fuller-plates-waiting-messages-and-chat-search.md) | Each plate takes the most material, the phone shows messages written meanwhile, and the chat has a search and a sheet of its pictures and PDFs | accepted |
| [0366](0366-plates-have-names-the-phone-numbers-them-and-a-sketch-takes-any-plate.md) | Plates have names, the phone numbers them, and a sketch takes any plate | accepted |
| [0370](0370-the-x1-runs-each-layer-on-a-module-and-objects-of-no-process-stay-out-of-the-job.md) | The X1 runs each layer on a module, and objects of no process stay out of the job | accepted |
| [0373](0373-the-photo-of-the-bed-lies-under-any-plate.md) | The photo of the bed lies under any plate | accepted |
| [0378](0378-a-double-click-opens-a-project-and-files-go-with-a-message-written-in-between.md) | A double click opens a project, and files go with a message written in between | accepted |
| [0381](0381-the-o1-is-read-and-its-board-comes-from-xtool-studio.md) | The O1 is only read, and its board comes from xTool Studio | accepted; its "never calls a scan" replaced by [0496](0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md) |
| [0384](0384-promptline-builds-the-plates-in-3d-in-solidcraft.md) | Promptline builds the plates in 3D in SolidCraft, checks the model against them, and reads changes back | accepted |
| [0440](0440-the-photo-and-the-material-found-show-by-two-toggles-and-a-removal-takes-them-out.md) | The photo and the material found on it show by two toggles of the window, and a removal takes them out | accepted |
| [0447](0447-every-action-of-the-window-has-a-tool-of-the-agent-or-a-reason.md) | Every action of the window has a tool of the agent, or a reason why it needs none, and a test keeps it so | accepted |
| [0449](0449-promptline-turns-the-model-in-3d-itself-with-three-js.md) | Promptline turns the model in 3D itself, with three.js, beside SolidCraft | accepted |
| [0452](0452-a-guide-keeps-its-steps-beside-its-pdf-for-the-phone-and-for-edits.md) | A guide keeps its steps beside its PDF, for the phone and for edits | accepted |
| [0453](0453-an-answer-of-the-agent-goes-back-as-one-step-with-what-came-after-it.md) | An answer of the agent goes back as one step, with what came after it | accepted |
| [0455](0455-a-pdf-comes-in-as-vectors-read-by-pdfjs-in-the-main-process-each-page-on-a-plate.md) | A PDF comes in as vectors, read by pdf.js in the main process, each page on a plate | accepted |
| [0457](0457-drafts-come-side-by-side-one-spot-changes-alone-and-a-project-keeps-one-style.md) | Drafts come side by side, one spot changes alone, a project keeps one style, and a picture is cut to its part | accepted |
| [0473](0473-generated-pictures-keep-500-ppi-made-again-from-the-picture-as-it-came.md) | Generated pictures keep 500 PPI of their size, made again from the picture as it came | accepted |
| [0476](0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md) | Each plate is made on a machine of its own, and turns over for its back in two jobs | accepted |
| [0481](0481-hinges-and-locks-are-kits-and-the-parts-assemble-by-their-joints.md) | Hinges and locks are kits sized by the material, and the parts assemble by their joints | accepted |
| [0483](0483-print-is-cut-around-where-it-lies-on-the-x1s-photo-and-the-o1s-scan.md) | Print is cut around where it lies, on the X1's photo and on the O1's scan, by the rules of the C1's scan | accepted |
| [0495](0495-the-detail-photo-matches-its-photos-where-they-overlap-and-blends-their-light-and-their-detail-apart.md) | The detail photo matches its photos where they overlap and blends their light and their detail apart | accepted |
| [0496](0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md) | Promptline starts a scan of the O1 and the C1 after the user confirms, as xTool Studio runs it | accepted; it replaces "start no scan" in [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) and [0381](0381-the-o1-is-read-and-its-board-comes-from-xtool-studio.md) |
| [0503](0503-a-project-on-several-devices-goes-step-by-step.md) | A project on several devices goes step by step, each step on its device, with the offset between them measured once | accepted |
| [0504](0504-alignment-marks-lay-the-cut-of-the-x1-or-the-c1-onto-the-print-of-the-o1.md) | Alignment marks lay the cut of the X1 or the C1 onto the print of the O1, as xTool Studio's multi-device mode does | accepted |
| [0506](0506-papercraft-unfolds-models-in-promptline-itself.md) | Papercraft unfolds models in Promptline itself | accepted |
| [0507](0507-an-iron-on-template-holds-each-piece-by-its-own-outline.md) | An iron-on template holds each piece by its own outline | accepted |
| [0509](0509-series-on-the-o1s-board-are-placed-by-the-shapes-that-its-scan-finds.md) | Series on the O1's board are placed by the shapes that its scan finds | accepted |
| [0510](0510-prints-on-the-o1-are-passes-of-one-picture-each-a-project-of-its-own.md) | Prints on top of each other on the O1 are passes of one picture, each a project of xTool Studio of its own | accepted |
| [0522](0522-blanks-on-a-scan-are-traced-exactly-along-their-rim.md) | Blanks on a scan are traced exactly along their rim | accepted |
| [0532](0532-pictures-at-the-size-the-view-shows.md) | The canvas decodes each picture at the size that it shows it | accepted |
| [0548](0548-the-project-file-keeps-each-picture-as-an-entry-of-its-own.md) | The project file keeps each picture as an entry of its own, and the document keeps its pictures in memory as data URLs | accepted |
| [0554](0554-promptline-lite-gets-only-what-changed-and-the-main-process-starts-from-one-file.md) | Promptline Lite gets only what changed, and the main process starts from one file | accepted |
| [0577](0577-the-work-on-pictures-runs-in-a-worker-of-its-own.md) | The work on pictures runs in a worker of its own, and the model on several tiles at once | accepted |
| [0587](0587-promptline-reads-atomm-by-its-api-and-downloads-only-with-the-users-own-sign-in.md) | Promptline reads Atomm by its API, and downloads only with the user's own sign-in | accepted |
| [0630](0630-a-crystal-is-the-front-of-its-block-and-promptline-makes-its-points.md) | A crystal is the front of its block, and Promptline makes its points | accepted |
| [0633](0633-a-picture-becomes-a-model-of-3d-by-triposr-here-or-by-fal-ai-where-the-user-asks.md) | A picture becomes a model of 3D by TripoSR here, or by fal.ai where the user asks | accepted |
| [0638](0638-isnet-cuts-the-subject-of-a-photo-out-before-triposr-sees-it.md) | ISNet cuts the subject of a photo out before TripoSR sees it | accepted |
| [0640](0640-what-runs-here-comes-before-a-model-that-the-user-pays-for.md) | What runs here comes before a model that the user pays for | accepted |
| [0659](0659-pictures-of-a-key-show-what-they-cost-and-a-budget-limits-them.md) | Pictures of a key show what they cost, and a budget limits them | accepted |
| [0663](0663-pictures-of-openrouter-come-by-a-sign-in-in-the-browser.md) | Pictures of OpenRouter come by a sign-in in the browser | accepted |
| [0706](0706-models-of-3d-come-apart-into-boards-and-layers-by-their-own-faces.md) | Models of 3D come apart into boards and layers by their own faces | accepted |
| [0707](0707-a-chat-has-the-common-tools-at-once-and-looks-up-the-rest.md) | A chat has the common tools at once and looks up the rest | accepted |
| [0709](0709-a-cup-stands-upright-for-the-x1-too.md) | A cup stands upright for the X1 too | accepted |
| [0710](0710-a-model-takes-the-thickness-of-the-sheet-and-gets-its-joints-anew.md) | A model takes the thickness of the sheet and gets its joints anew | accepted |
| [0711](0711-the-user-tests-the-devices-with-a-guide-and-the-results-stay-here.md) | The user tests the devices with a guide, and the results stay on their computer | accepted |
| [0712](0712-a-large-project-opens-in-parts.md) | A large project opens in parts | accepted |
| [0713](0713-the-chat-searches-by-its-agent-and-promptline-reads-the-pages.md) | The chat searches by its agent, and Promptline reads the pages | accepted |
| [0716](0716-the-chat-describes-boards-in-space-and-promptline-makes-their-joints.md) | The chat describes boards in space, and Promptline makes their joints | accepted |
| [0717](0717-a-part-says-how-thick-it-is-where-its-sheet-is-another.md) | A part says how thick it is where its sheet is another | accepted |
| [0751](0751-the-setup-installs-claude-code-in-a-terminal-that-the-user-sees.md) | The setup installs Claude Code in a terminal that the user sees | accepted |
| [0769](0769-an-import-is-cut-scored-and-engraved-as-its-file-says-it.md) | An import is cut, scored and engraved as its file says it | accepted |
| [0794](0794-a-finished-design-is-traced-and-kept.md) | A finished design is traced as it is, and only its circles and lines are made exact | accepted |
| [0795](0795-an-agent-sums-its-chat-up-at-200000-tokens.md) | An agent sums its chat up at 200,000 tokens | accepted |
| [0798](0798-what-the-user-says-to-the-chat-is-written-here-by-whisper.md) | What the user says to the chat is written here, by Whisper | accepted |
| [0799](0799-another-name-in-a-design-is-drawn-not-set-in-a-font.md) | Another name in a design is drawn by the picture model, not set in a font | accepted |
| [0800](0800-a-picture-round-a-cup-is-joined-here-first-and-measured.md) | A picture round a cup is joined here first, and its join is measured | accepted |
| [0820](0820-computers-share-a-library-through-a-folder-of-files.md) | The computers of a user share a library through a folder of files | accepted |
| [0823](0823-names-of-a-list-are-kept-with-their-design-and-read-before-they-are-laid.md) | Names of a list are kept with their design, and read before they are laid out | accepted |
