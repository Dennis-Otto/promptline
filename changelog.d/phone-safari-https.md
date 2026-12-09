### Fixed

- **Open in Safari opens Safari.** On the iPhone, the button in the app on the home screen said *Safari cannot open the page, because the address is invalid*: iOS opens Safari from an app only for an address with HTTPS. Promptline now also listens with HTTPS on the port after its own, with a certificate that it makes itself, and sends Safari on to the page from there. The first time, Safari warns about that certificate: tap *Show Details*, then *visit this website*. Where there is no HTTPS port, the button offers the link to copy at once.
