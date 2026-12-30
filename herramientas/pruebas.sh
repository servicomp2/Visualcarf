#!/usr/bin/env bash
# Todas las pruebas automáticas. PostgreSQL se prueba en un servidor temporal propio,
# que no toca los que haya en el equipo.
set -euo pipefail
cd "$(dirname "$0")/.."
bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)
tmp=$(TMPDIR=/tmp mktemp -d) # el socket de PostgreSQL no admite rutas largas
limpiar() {
  [ -f "$tmp/pg/postmaster.pid" ] && "$bin/pg_ctl" -D "$tmp/pg" -m immediate stop >/dev/null
  rm -rf "$tmp"
}
trap limpiar EXIT
if [ -n "$bin" ]; then
  puerto=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
  echo prueba > "$tmp/clave"
  "$bin/initdb" -D "$tmp/pg" -U prueba --pwfile="$tmp/clave" -A scram-sha-256 >/dev/null
  "$bin/pg_ctl" -D "$tmp/pg" -o "-p $puerto -c listen_addresses=127.0.0.1 -k $tmp" -l "$tmp/log" -w start >/dev/null
  export VCARF_PRUEBA_PG="127.0.0.1:$puerto:postgres:prueba:prueba"
else
  echo "AVISO: PostgreSQL no está instalado; ese motor queda sin probar." >&2
fi
# El IDE lleva dentro la interfaz compilada.
[ -f web/dist/ide/index.html ] || (cd web && npx vite build --mode ide --logLevel error)
(cd web && npm run -s check) & a=$!
(cd web && npx vitest run --mode test) & b=$!
fallo=0
cargo test -q -p vcarf-datos -p vcarf-proyecto -p vcarf-puente -p visualcarf || fallo=1
wait $a || fallo=1
wait $b || fallo=1
[ $fallo = 0 ] && echo "Todo correcto" || echo "HAY FALLOS"
exit $fallo
