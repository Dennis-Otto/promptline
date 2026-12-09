---
description: "Promptline Lite on your phone: the chat and the canvas in the browser of a phone in your home network, paired by a QR code, on its home screen as an app, with nothing to install from a store and nothing in the cloud."
---

# Promptline on your phone

Promptline Lite, the page of Promptline for your phone, shows the chat and the canvas in its browser and writes to the agent, so you can send the next step from the sofa or from beside the laser. Promptline on your computer serves it in your home network, and your phone opens it after it scans a QR code. There is nothing to install from a store, no account and nothing in the cloud. The phone reaches Promptline only while it is in the same Wi-Fi.

## Set it up

1. Choose **File > Phone…**, or the phone button in the title bar.
2. Turn on **Phones in the home network may reach Promptline**.
3. Scan the QR code with the camera of your phone. Its browser opens the page of Promptline.

The first time, Windows may ask whether Promptline may use the network. Allow it for private networks, which is your home network, and leave public networks unticked. macOS may ask whether Promptline may accept incoming connections: allow it.

The phone stays paired. The next time, open the same address on the phone, or put Promptline Lite on its home screen.

## On the home screen

Promptline Lite goes on the home screen of your phone as an app with its own icon. It opens without the bar of the browser, in the light or dark of your phone.

1. Open the page on the phone, as above. A tip at the top says how, until you close it.
2. On an iPhone or an iPad, tap *Share > Add to Home Screen* in Safari. On Android, tap *⋮ > Add to Home screen* in Chrome.
3. Open Promptline Lite from the home screen. On an iPhone it asks for the code once, as an app on the home screen keeps its own cookies: type the six digits that the sheet shows beside the QR code, such as *482 913*.

On Android, the icon may open the page with the bar of Chrome. Promptline Lite needs the computer: it works only while Promptline runs there with the switch on. The phone keeps the page itself, so the app on the home screen opens while Promptline is closed or the computer is off, says that Promptline can't be reached, and connects by itself once Promptline runs again. After an update of Promptline, the phone loads the new page by itself.

## What the phone does

| Tab | What it shows | What you do there |
| --- | --- | --- |
| Chat | the messages with their pictures, the new pictures that the agent made, what the agent does with each tool, and whether it is working | write to the agent, add photos from the camera or the gallery, draw a sketch with a finger, choose one of the new pictures, run a recipe or a template, tap an answer that the agent offers, stop the agent |
| Canvas | the artboard with the drawing and the photo of the bed, as the window has them, and the further plates beside it where the drawing takes several | move it with one finger, zoom it with two, fit it with a double tap; tap objects to point at them; see it as lasered; take a photo of the bed; undo and redo a step |

A message from the phone goes into the chat of the window as if you typed it there. While the agent works, it steers the agent, as a message typed in the window does. The photos go with the message, at most 2048 pixels on their longer side, and the agent sees them as it sees files you add in the window. The pencil beside the camera opens a pad for a sketch by finger over the whole page, with the drawing faint behind it as it looks lasered or on blank paper; **Add to Chat** adds it to the photos of the message, and the agent learns where on the artboard it lies, as for a sketch of the window ([A sketch for the chat](mcp.md#a-sketch-for-the-chat)). Everything changes on the phone as it changes on the computer, within half a second.

The chat of the phone shows the pictures that the window shows: the photos and pictures sent with a message, the new pictures that the agent made, numbered, two a row, and a picture kept in the chat. Each comes small, a few hundred pixels on its longer side, so the chat stays quick in the Wi-Fi; a tap shows it whole, over the page, with the others of its set an arrow or a swipe away. The new pictures ask you to choose, as in the window: a tap shows one whole, and **Use This One** under it sends the choice to the agent, which goes on with that picture; the chat then names the picture chosen and shows the others paler. A picture comes whole while Promptline still has its file; in a project opened again, the new pictures of before show as the small preview that the project keeps.

A tap on an object of the canvas frames it and points at it, as a selection in the window does; a second tap lets it go. **Write about them** goes on to the chat, where the objects wait as chips over the field and go with your next message, so the agent knows what *this* and *these* mean.

After a turn in which the agent changed the drawing, a bar at the top says how many steps it made, as the chat of the window does. **Keep** keeps them, **Discard** takes them back at once, and on the canvas, **Before** shows the drawing as it was before them while you hold it. The window does the same as you tap, and a choice in the window closes the bar on the phone.

Where an X1 is paired, the camera button of the canvas asks it for a photo of the bed, as **Photograph the bed** in the window does with the overview camera. The photo lies under the drawing a few seconds later, so you can see from the sofa what lies in the laser. It takes the thickness of the material that the layers say, else that of your last photo, else 3 mm.

The drop button of the canvas shows the drawing as it will look lasered, in the material that its layers say, as **Material Preview** does in the window. The window draws it, so it comes a moment after each change; a second tap shows the plain drawing again, where you can tap objects.

With more than one project open in tabs, a list at the top of the phone chooses the one you work on, as its tab in the window does; a dot marks one with unsaved changes. While an agent works, the project stays as it is.

The book button beside the field of the chat lists your recipes and your own templates. A tap runs one: a recipe sends its messages one after another, as in the window, and a template lies on the canvas where it was saved. One that asks for something, such as the {Name} of a recipe or the width of a template, shows its fields first, with the values that the template has.

Each answer of the agent ends with up to four buttons of what you'll likely say next, as in the window: the choices of a question it asks, or the next steps. A tap sends one.

## When the agent is done

As the agent ends its turn, the page of the phone tells you, so you can put the phone down while it works:

- **The page in front:** a short sound and a buzz. The bell at the top turns both off and on. A phone plays the sound only after you have tapped the page once.
- **The page behind another app or tab:** a dot and *Promptline is done* or *Promptline asks you* in the title of the page, until you go back to it.

A phone whose page is closed or asleep hears nothing from it. Where you use [Home Assistant](https://www.home-assistant.io/) and its app on your phone, Promptline can send a push through it instead:

1. In Home Assistant, open your profile, then *Security*, and make a long-lived access token.
2. In Promptline, open **File > Phone…** and fill in *Push through Home Assistant*: the address of Home Assistant, such as `http://homeassistant.local:8123`, the notify service of your phone, such as `mobile_app_pixel_8`, and the token.
3. **Save**, then **Try**: your phone shows a push.

From then on, Promptline sends the push as the agent is done, asks you something, or can't go on, but only while no window of Promptline and no page of a phone is in front. The push holds the last words of the agent, and a tap on it opens the page. Promptline keeps the token in the keychain of your system, as it keeps the keys of other providers; **Remove** forgets it.

## Safety

- **Off until you turn it on.** Promptline serves the page only while the switch is on, and remembers the switch for its next start.
- **Your home network only.** The server answers only devices with a private address (192.168.x.x, 10.x.x.x, 172.16–31.x.x and those of IPv6), and only when the phone asks for an address and not a name. A page on the internet can't reach it through your browser.
- **Paired phones only.** The code in the QR code, or the six digits beside it, pairs one phone and works for 10 minutes; five wrong codes end it, and the sheet shows a new one. The phone gets a key of its own, which only its browser keeps, in a cookie that no page of another site can send. Promptline keeps only a hash of the key.
- **Taken back at any time.** *Remove* in the list of phones ends the access of that phone at once. Turning the switch off ends all of them.
- **No secrets travel.** The phone sees the chat and the drawing of the project you work on, and the names of the other tabs, not your settings, keys or files. It loads the pictures of the chat by keys that the chat gives it, never by their paths, and only while it is paired. It talks to Promptline over plain HTTP in your home network, as a printer or a TV does, so use it in a network you trust.
- **The laser stays off.** The phone moves nothing on the X1 and never starts a job: it only asks the overview camera for a photo, which leaves the head where it is.
- **The push goes where you say.** Promptline sends nothing anywhere until you set up the push of Home Assistant. Then it sends the last words of the agent to the address you typed, which may be outside your home network where you typed the address of Home Assistant Cloud.

## When it doesn't connect

| What you see | What helps |
| --- | --- |
| The phone can't open the page | Put the phone in the same Wi-Fi as the computer, not in a guest network. Some routers keep devices of a Wi-Fi apart (client isolation): turn that off, or use the main network. |
| Windows didn't ask, and the page doesn't open | Allow Promptline for private networks in *Windows Security > Firewall & network protection > Allow an app through firewall*, and make sure the network of the computer is a private one. |
| The sheet shows other addresses | The computer is in more than one network, such as through a VPN or WSL. Type the address of the network your phone is in. |
| The page asks to scan the QR code | The phone was removed, or its browser forgot its cookie. Scan a new code in the sheet, or type its six digits. |
| The app on the home screen says the code is wrong | Type the six digits that the sheet shows now: each code pairs one phone, for 10 minutes. |
| The page says that Promptline can't be reached | Start Promptline on the computer, with the switch in **File > Phone…** on, as it stays from the last time. The page connects by itself; *Try Again* tries at once. |
| The sheet says the port is taken | Another program uses port 47323 and the nine after it. Close it, or restart Promptline. |
