#!/usr/bin/env bash
# Compila los motores que el IDE usa para probar y generar aplicaciones.
# Uso: herramientas/motores.sh [linux|windows]   (sin argumento, los dos)
set -euo pipefail
cd "$(dirname "$0")/.."

compilar() {
  local plataforma=$1 destino=$2 triple=$3 programa=$4 variante salida
  for variante in sqlite postgres mariadb; do
    CARGO_TARGET_DIR="target/motor-$plataforma" cargo build -q --release -p vcarf-motor --target "$triple" \
      --no-default-features --features "$variante,custom-protocol" -j "${TAREAS:-4}"
    salida="salida/motores/$destino/$variante"
    mkdir -p "$salida"
    cp "target/motor-$plataforma/$triple/release/$programa" "$salida/$programa.nuevo"
    mv "$salida/$programa.nuevo" "$salida/$programa"
    if [ "$plataforma" = windows ]; then
      find "target/motor-windows/$triple/release" -name WebView2Loader.dll -path '*x64*' -print -quit \
        | xargs -I{} cp {} "$salida/WebView2Loader.dll"
      test -f "$salida/WebView2Loader.dll"
    fi
    echo "$plataforma/$variante: $(stat -c %s "$salida/$programa") bytes"
  done
  # Instala en Windows las aplicaciones creadas.
  if [ "$plataforma" = windows ]; then
    CARGO_TARGET_DIR=target/motor-windows cargo build -q --release -p vcarf-instalador --target "$triple" -j "${TAREAS:-4}"
    cp "target/motor-windows/$triple/release/vcarf-instalador.exe" salida/motores/windows-x64/instalador.exe
  fi
}

(cd web && npx vite build --mode motor --logLevel warn)
case "${1:-todos}" in
  linux) compilar linux linux-x64 x86_64-unknown-linux-gnu vcarf-motor ;;
  windows) compilar windows windows-x64 x86_64-pc-windows-gnu vcarf-motor.exe ;;
  todos)
    compilar linux linux-x64 x86_64-unknown-linux-gnu vcarf-motor &
    a=$!
    compilar windows windows-x64 x86_64-pc-windows-gnu vcarf-motor.exe &
    b=$!
    wait $a; wait $b ;;
  *) echo "Plataforma desconocida: $1" >&2; exit 2 ;;
esac
