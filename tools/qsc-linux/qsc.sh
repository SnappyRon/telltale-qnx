#!/usr/bin/env bash
# Run the Linux build of QNX Software Center (QSC) on a Mac, inside Docker.
#
# Why: QSC 2.x is only published for Linux and Windows hosts, and the QNX
# compiler only exists for Linux. Docker Desktop (with Rosetta) runs both.
# The SDP is installed into ~/qnx800 on the Mac, the same place the official
# QNX macOS guide uses, so the Docker build container can find it.
#
# Usage:
#   tools/qsc-linux/qsc.sh install   # unpack QSC into ~/qnx-qsc-linux (you accept the EULA)
#   tools/qsc-linux/qsc.sh sdp       # log in, sync license, install SDP 8.0 + QEMU packages
#   tools/qsc-linux/qsc.sh clt ARGS  # run qnxsoftwarecenter_clt with any other arguments
set -euo pipefail

IMAGE=qsc-linux
HERE="$(cd "$(dirname "$0")" && pwd)"
QSC_DIR="$HOME/qnx-qsc-linux"
CLT="$QSC_DIR/qnxsoftwarecenter/qnxsoftwarecenter_clt"
SDP="$HOME/qnx800"
EXTRA_PACKAGES="com.qnx.qnx800.target.qemuvirt,com.qnx.qnx800.target.driver.virtio.devb"

docker image inspect "$IMAGE" >/dev/null 2>&1 || docker build --platform linux/amd64 -t "$IMAGE" "$HERE"

run() {
  # Fixed hostname and MAC address: the QNX license activation is tied to the
  # machine identity, and a fresh container would otherwise get a new one each run.
  docker run --rm -it --platform linux/amd64 \
    --hostname qsc-linux --mac-address 02:42:ac:11:00:42 \
    -v "$HOME:$HOME" -e HOME="$HOME" -w "$HOME" \
    -e MYQNX_USER -e MYQNX_PASSWORD -e QNX_LICENSE_KEY -e LESS=-FX -e JAVA_TOOL_OPTIONS="-Duser.home=$HOME" \
    "$IMAGE" "$@"
}

clt() { run "$CLT" "$@"; }

# Credentials go to the container through environment variables, never on the
# host command line. Inside the container, the CLI only accepts them as arguments.
clt_auth() {
  run sh -c '"$0" -myqnx.user "$MYQNX_USER" -myqnx.password "$MYQNX_PASSWORD" "$@"' "$CLT" "$@"
}

ask_credentials() {
  if [[ -z "${MYQNX_USER:-}" ]]; then read -r -p "myQNX email: " MYQNX_USER; fi
  if [[ -z "${MYQNX_PASSWORD:-}" ]]; then read -r -s -p "myQNX password (hidden): " MYQNX_PASSWORD; echo; fi
  export MYQNX_USER MYQNX_PASSWORD
}

case "${1:-}" in
  install)
    INSTALLER="${QSC_INSTALLER:-$(ls -t "$HOME"/Downloads/qnx-setup-*-linux.run 2>/dev/null | head -1)}"
    [[ -f "$INSTALLER" ]] || { echo "No qnx-setup-*-linux.run found in ~/Downloads"; exit 1; }
    echo "Installer: $INSTALLER"
    echo "The QNX license text is printed below. Read it, then type y and press Return to accept."
    run sh "$INSTALLER" -- disable-auto-start "$QSC_DIR"
    ;;
  sdp)
    [[ -x "$CLT" ]] || { echo "Run '$0 install' first."; exit 1; }
    ask_credentials
    echo "== 1/4 Syncing and activating your license from myQNX"
    clt_auth -syncLicenseKeys
    # Sync alone does not register a named-user key on this machine, so add and activate it.
    if [[ -z "${QNX_LICENSE_KEY:-}" ]]; then
      read -r -p "QNX license key (myQNX account page, XXXX-XXXX-XXXX-XXXX-XXXX): " QNX_LICENSE_KEY
    fi
    export QNX_LICENSE_KEY
    run sh -c '"$0" -myqnx.user "$MYQNX_USER" -myqnx.password "$MYQNX_PASSWORD" -addLicenseKey "$QNX_LICENSE_KEY"' "$CLT"
    clt -listLicenseKeys
    echo "== 2/4 Downloading the package catalogue"
    clt_auth -mirrorBaseline qnx800
    echo "== 3/4 Installing QNX SDP 8.0 into $SDP (several GB, can take 15-45 min)"
    clt_auth -installBaseline com.qnx.qnx800 -destination "$SDP"
    echo "== 4/4 Installing QEMU target packages"
    clt_auth -installPackage "$EXTRA_PACKAGES" -destination "$SDP"
    echo "Done. Installed root packages:"
    clt -offline -destination "$SDP" -listInstalledRoots
    ;;
  clt)
    shift
    if [[ " $* " == *" -myqnx"* ]]; then echo "Don't pass credentials as arguments; they are prompted for."; exit 1; fi
    if [[ -n "${MYQNX_PASSWORD:-}" ]]; then clt_auth "$@"; else clt "$@"; fi
    ;;
  *)
    sed -n '2,13p' "$0"; exit 1 ;;
esac
