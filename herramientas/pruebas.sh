#!/usr/bin/env bash
# Todas las pruebas automáticas. PostgreSQL y MariaDB se prueban en servidores temporales
# propios, que no tocan los que haya en el equipo.
set -euo pipefail
cd "$(dirname "$0")/.."
source herramientas/servidores.sh
trap cerrar_servidores EXIT
abrir_servidores
# El IDE lleva dentro la interfaz compilada.
[ -f web/dist/ide/index.html ] || (cd web && npx vite build --mode ide --logLevel error)
(cd web && npm run -s check) & a=$!
(cd web && npx vitest run --mode test) & b=$!
fallo=0
cargo test -q -p vcarf-datos -p vcarf-informes -p vcarf-proyecto -p vcarf-puente -p vcarf-motor -p visualcarf || fallo=1
wait $a || fallo=1
wait $b || fallo=1
[ $fallo = 0 ] && echo "Todo correcto" || echo "HAY FALLOS"
exit $fallo
