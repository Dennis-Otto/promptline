# The phone shows the X1's live video, made once for every phone

- Status: accepted; what the app on the home screen of an iPhone does changed by [0350](0350-the-home-screen-app-hands-the-live-video-to-safari-by-a-link-that-holds-once.md)
- Date: 2026-12-09

## Context

Release 1.6 brought the X1's live video into the window. The user asked to see it on the phone too, in a small window over the home screen while they do other things. They also asked whether every connected phone can watch at once, since only Promptline fetches the video from the X1.

The phone page is served over plain HTTP on the local network, which limits it:

- WebCodecs, Document Picture-in-Picture and low-latency HLS need a secure context or HTTP/2.
- The iPhone offers picture in picture for native HLS in a Safari tab, but not in an app on the home screen.
- Android Chrome offers it for a video that Media Source Extensions (MSE) feed, also over plain HTTP.
- The X1 serves one camera at a time to one client, as H.264 without timestamps.

## Options

How the video reaches the phone:

1. Decode on the computer and send pictures to every phone.
2. Repackage the X1's H.264 once, without encoding it again, and send the same bytes to every phone: as one MP4 stream for MSE, as HLS for the iPhone, and still pictures where neither plays.
3. WebRTC.

## Decision

Option 2.

- **Repackaged once.** `src/shared/live-mp4.ts` turns the H.264 into fragmented MP4, one fragment per picture, with times taken from when the pictures came. `src/shared/live-hls.ts` lists segments of about one second for HLS. There is one of each, however many phones watch, and every phone gets the same bytes. A phone that joins late starts at the next key picture; one that falls more than 4 MB behind skips to the next one.
- **Three ways to play** (`src/renderer/phone/live/play.ts`): MSE where the browser has it, native HLS in Safari, and about ten still pictures a second from the window's live worker elsewhere. The main process decodes nothing.
- **One camera for everyone** (`src/main/x1/live-audience.ts`). Switching on one phone switches the window and the other phones, which say so.
- **Runs while someone watches.** The window, a visible phone page or a phone in picture in picture keeps the video running. A phone page beats every 4 s, and the video stops when the last viewer leaves. A visible page stops after 10 minutes untouched, picture in picture after 30.
- **A key per watch.** `POST /api/live` needs the phone's cookie and gives a random key. The media addresses carry it, because Safari's player fetches them without the page's cookie. Every request still passes the guard of the phone server.
- **The close camera stands upright** by the matrix of its MP4 track, with CSS as a fallback.
- **The chat** opens it on the phones with `live_view` and `phone: true`.
- **Tests** play H.264 that they make themselves through `PROMPTLINE_LIVE_STAND_IN`, never the real X1.

## Consequences

- **Several phones watch at once** at about the cost of one. Measured with three clients: the same bytes, about 650 to 790 kB/s each for the overview camera and 145 kB/s for the close camera, and the main process within the noise of one phone.
- **Delay.** MSE on Android plays less than a second behind, HLS on the iPhone about 4 s, which the page says.
- **Still pictures** come only while the window is open, because its worker makes them.
- **The iPhone's home-screen app** has no picture in picture. The page says to open the address in Safari.
- **Untried on a real phone and a real X1:** picture in picture over the home screen, the turned close camera in Safari, and the X1's real bit rate.
