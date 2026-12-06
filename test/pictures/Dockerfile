# The computer on which scripts/screenshots.sh photographs the app: Node for its build,
# the libraries that Electron needs on Linux, a virtual screen, the font Inter for the
# font of the system, and ffmpeg, which makes the GIFs. Renovate keeps the image current.
FROM node:24-trixie-slim@sha256:83079001d4ca6bf276035aa1c7b819b9542fc87a858a4fdc52ccc014bbf92143

RUN apt-get update \
  && apt-get install --yes --no-install-recommends \
    ca-certificates \
    ffmpeg \
    fontconfig \
    fonts-dejavu-core \
    fonts-inter \
    fonts-noto-color-emoji \
    libasound2t64 \
    libatk-bridge2.0-0t64 \
    libatspi2.0-0t64 \
    libcups2t64 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0t64 \
    libnss3 \
    libsecret-1-0 \
    libxcomposite1 \
    libxdamage1 \
    libxkbcommon0 \
    libxrandr2 \
    libxshmfence1 \
    libxss1 \
    libxtst6 \
    xauth \
    xvfb \
  && rm -rf /var/lib/apt/lists/*

# The font of the system is Inter, close to the fonts of macOS and Windows that the
# window asks for first; system-ui and sans-serif both find it.
COPY fonts.conf /etc/fonts/local.conf
RUN fc-cache --force
