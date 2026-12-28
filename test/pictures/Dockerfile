# The computer on which scripts/screenshots.sh photographs the app: Node for its build,
# the libraries that Electron needs on Linux, a virtual screen, the font Inter for the
# font of the system, ffmpeg, which makes the GIFs, and poppler, which draws the pages of
# a guide. Renovate keeps the image current.
FROM node:26-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e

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
    poppler-utils \
    xauth \
    xvfb \
  && rm -rf /var/lib/apt/lists/*

# The font of the system is Inter, close to the fonts of macOS and Windows that the
# window asks for first; system-ui and sans-serif both find it.
COPY fonts.conf /etc/fonts/local.conf
RUN fc-cache --force
