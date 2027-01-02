#!/usr/bin/env bash
# Todas las pruebas automáticas. PostgreSQL y MariaDB se prueban en servidores temporales
# propios, que no tocan los que haya en el equipo.
set -euo pipefail
cd "$(dirname "$0")/.."
source herramientas/servidores.sh
trap cerrar_servidores EXIT
abrir_servidores
# Los programas llevan dentro su interfaz compilada.
for parte in ide motor; do
  [ -f web/dist/$parte/index.html ] || (cd web && npx vite build --mode $parte --logLevel error)
done
# Para compilar el IDE basta con que exista la carpeta; las pruebas no usan los motores.
mkdir -p salida/motores
(cd web && npm run -s check) & a=$!
# También con el equipo en inglés, como el de GitHub: cambian la coma decimal y el orden de las letras.
(cd web && npx vitest run --mode test && LC_ALL=C.UTF-8 npx vitest run --mode test) & b=$!
python3 herramientas/contraste_decimal.py & c=$!
fallo=0
cargo test -q -p vcarf-datos -p vcarf-informes -p vcarf-proyecto -p vcarf-puente -p vcarf-motor -p visualcarf || fallo=1
wait $a || fallo=1
wait $b || fallo=1
wait $c || fallo=1
[ $fallo = 0 ] && echo "Todo correcto" || echo "HAY FALLOS"
exit $fallo
