# Minimal Linux (x86_64) environment for running the Linux build of
# QNX Software Center on a Mac (there is no current macOS build of QSC 2.x),
# and the build environment for qcc and mkqnximage.
FROM --platform=linux/amd64 ubuntu:22.04
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      libgtk-3-0 libxtst6 ca-certificates less procps \
      make openssh-client python3 file bc xxd \
 && rm -rf /var/lib/apt/lists/*
