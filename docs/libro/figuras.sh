#!/usr/bin/env bash
# Todas las figuras del manual: prepara «Mi Tienda» y después hace los grupos de tres en tres.
# Uso: docs/libro/figuras.sh [grupo…]   (con grupos, usa lo ya preparado en target/libro)
cd "$(dirname "$0")/../.."
export GDK_SCALE=2
hacer() { xvfb-run -a -s "-screen 0 2880x1800x24" python3 docs/libro/capturas.py "$1" target/libro/proyecto; }
export -f hacer
mkdir -p target/libro
if [ $# = 0 ]; then
  [ -d target/libro/proyecto ] && rm -r target/libro/proyecto
  hacer preparar || exit 1
  set -- datos diseno logica informes codigo aplicacion
fi
printf '%s\n' "$@" | xargs -P3 -I{} bash -c 'hacer {}'
