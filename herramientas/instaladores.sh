#!/usr/bin/env bash
# Prepara el IDE para repartir. Antes hay que compilar los motores con motores.sh.
# Uso: herramientas/instaladores.sh linux|windows
#   linux   -> salida/VisualCarf_<versión>_amd64.deb
#   windows -> salida/VisualCarf_<versión>_x64-setup.exe
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
for m in linux-x64/{sqlite,postgres,mariadb}/vcarf-motor windows-x64/{sqlite,postgres,mariadb}/{vcarf-motor.exe,WebView2Loader.dll} windows-x64/instalador.exe; do
  test -f "salida/motores/$m" || { echo "Falta salida/motores/$m: ejecuta herramientas/motores.sh" >&2; exit 1; }
done
# publicar.sh lo hace antes una sola vez, para preparar los dos sistemas a la vez.
if [ -z "${VCARF_PREPARADO:-}" ]; then
  herramientas/terceros.py
  (cd web && npx vite build --mode ide --logLevel error)
fi
conf="{\"version\":\"$version\"}"
case "${1:-}" in
  linux)
    export CARGO_TARGET_DIR=$PWD/target/ide-linux
    (cd ide && cargo tauri build --bundles deb --config "$conf")
    cp "target/ide-linux/release/bundle/deb/VisualCarf_${version}_amd64.deb" salida/ ;;
  windows)
    triple=x86_64-pc-windows-gnu
    # NSIS crea el instalador. Si no está en el sistema, se descarga en target/nsis.
    if ! command -v makensis >/dev/null; then
      if [ ! -x target/nsis/usr/bin/makensis ]; then
        mkdir -p target/nsis/paquetes
        (cd target/nsis/paquetes && apt-get download nsis nsis-common && for d in nsis*.deb; do dpkg-deb -x "$d" ..; done)
      fi
      # Tauri no deja pasar NSISDIR: la pone este guion.
      mkdir -p target/nsis/bin
      printf '#!/bin/sh\nexport NSISDIR="%s"\nexec "%s" "$@"\n' "$PWD/target/nsis/usr/share/nsis" "$PWD/target/nsis/usr/bin/makensis" > target/nsis/bin/makensis
      chmod +x target/nsis/bin/makensis
      export PATH=$PWD/target/nsis/bin:$PATH
    fi
    export CARGO_TARGET_DIR=$PWD/target/ide-windows XDG_CACHE_HOME=$PWD/target/cache
    # El programa no arranca sin esta biblioteca a su lado.
    conf="{\"version\":\"$version\",\"bundle\":{\"resources\":{\"../salida/motores/windows-x64/sqlite/WebView2Loader.dll\":\"WebView2Loader.dll\"}}}"
    (cd ide && cargo tauri build --target $triple --bundles nsis --config "$conf")
    cp "target/ide-windows/$triple/release/bundle/nsis/VisualCarf_${version}_x64-setup.exe" salida/ ;;
  *) echo "Uso: $0 linux|windows" >&2; exit 2 ;;
esac
ls -l salida | grep -F "_${version}_"
