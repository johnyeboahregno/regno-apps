#!/usr/bin/env bash
# Playwright's Chromium needs a few system libraries and a font. On a server where you can't install packages
# (no root), this downloads them with `apt-get download` into ~/.cache/regno-e2e-libs, unpacks them there,
# and prints the environment to use. Nothing is installed system-wide.
#   eval "$(bash scripts/e2e-browser-libs.sh)" && npm run test:e2e
set -euo pipefail
D="${HOME}/.cache/regno-e2e-libs"
mkdir -p "$D/debs" "$D/root" "$D/fontcache"
cd "$D/debs"
for p in libatk1.0-0t64 libatk-bridge2.0-0t64 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 \
         libasound2t64 libatspi2.0-0t64 libxrender1 libxi6 libxres1 fonts-dejavu-core; do
  ls "${p}"_*.deb >/dev/null 2>&1 || apt-get download "$p" >/dev/null
done
for f in *.deb; do dpkg-deb -x "$f" "$D/root"; done
cat > "$D/fonts.conf" <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>$D/root/usr/share/fonts</dir>
  <cachedir>$D/fontcache</cachedir>
  <alias><family>sans-serif</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>serif</family><prefer><family>DejaVu Serif</family></prefer></alias>
  <alias><family>monospace</family><prefer><family>DejaVu Sans Mono</family></prefer></alias>
  <alias><family>Times New Roman</family><prefer><family>DejaVu Serif</family></prefer></alias>
</fontconfig>
EOF
LIBS=$(find "$D/root" -name '*.so*' -printf '%h\n' | sort -u | tr '\n' ':')
echo "export LD_LIBRARY_PATH='${LIBS}' FONTCONFIG_FILE='$D/fonts.conf'"
