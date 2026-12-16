#!/usr/bin/env bash
# Installs House Lights as a service on a Raspberry Pi or other Debian/Ubuntu Linux machine.
# Run from inside this folder:  sudo ./install.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo: sudo ./install.sh"; exit 1; }

DEST=/opt/house-lights
SRC="$(cd "$(dirname "$0")/../house_lights" && pwd)"
HERE="$(cd "$(dirname "$0")" && pwd)"

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  echo "Installing Node.js 20..."
  apt-get update -y && apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

timedatectl set-timezone America/Denver || true

id houselights >/dev/null 2>&1 || useradd --system --home "$DEST" --shell /usr/sbin/nologin houselights
mkdir -p "$DEST"
cp -r "$SRC/package.json" "$SRC/server.js" "$SRC/lib" "$SRC/public" "$DEST/"
chown -R houselights:houselights "$DEST"
cp "$HERE/house-lights.service" /etc/systemd/system/house-lights.service
systemctl daemon-reload
systemctl enable --now house-lights
sleep 2
systemctl --no-pager status house-lights | head -5
echo
echo "Done. On your home Wi-Fi, open:  http://$(hostname -I | awk '{print $1}'):8080"
