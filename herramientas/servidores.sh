# Servidores temporales para las pruebas. No tocan los que haya en el equipo.
# Uso: source herramientas/servidores.sh; abrir_servidores   (al terminar: cerrar_servidores)
abrir_servidores() {
  local bin puerto
  # En memoria si se puede: son desechables y en disco tardan mucho más. Los sockets no admiten rutas largas.
  local raiz=/tmp
  [ -w /dev/shm ] && [ "$(df --output=avail -m /dev/shm | tail -1)" -gt 2000 ] && raiz=/dev/shm
  servidores=$(TMPDIR=$raiz mktemp -d)
  export VCARF_TEMPORAL="$servidores"
  libre() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])'; }
  bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)
  if [ -n "$bin" ]; then
    puerto=$(libre)
    echo prueba > "$servidores/clave"
    "$bin/initdb" -D "$servidores/pg" -U prueba --pwfile="$servidores/clave" -A scram-sha-256 >/dev/null
    "$bin/pg_ctl" -D "$servidores/pg" -o "-p $puerto -c listen_addresses=127.0.0.1 -k $servidores" -l "$servidores/log" -w start >/dev/null
    export VCARF_PRUEBA_PG="127.0.0.1:$puerto:postgres:prueba:prueba"
  else
    echo "AVISO: PostgreSQL no está instalado; ese motor queda sin probar." >&2
  fi
  if command -v mariadbd >/dev/null && command -v mariadb-install-db >/dev/null; then
    puerto=$(libre)
    mariadb-install-db --no-defaults --datadir="$servidores/maria" --auth-root-authentication-method=normal --skip-test-db >/dev/null 2>&1
    printf "CREATE DATABASE prueba;\nCREATE USER prueba@'127.0.0.1' IDENTIFIED BY 'prueba';\nGRANT ALL ON prueba.* TO prueba@'127.0.0.1';\n" > "$servidores/inicio.sql"
    mariadbd --no-defaults --datadir="$servidores/maria" --port="$puerto" --bind-address=127.0.0.1 --skip-name-resolve \
      --socket="$servidores/maria.sock" --pid-file="$servidores/maria.pid" --init-file="$servidores/inicio.sql" >"$servidores/maria.log" 2>&1 &
    maria_pid=$!
    for _ in $(seq 100); do
      mariadb --no-defaults -h127.0.0.1 -P"$puerto" -uprueba -pprueba prueba -e 'SELECT 1' >/dev/null 2>&1 && break
      sleep 0.1
    done
    export VCARF_PRUEBA_MARIADB="127.0.0.1:$puerto:prueba:prueba:prueba"
  else
    echo "AVISO: MariaDB no está instalado; ese motor queda sin probar." >&2
  fi
}
cerrar_servidores() {
  if [ -n "${maria_pid:-}" ]; then kill "$maria_pid" 2>/dev/null || true; wait "$maria_pid" 2>/dev/null || true; fi
  [ -f "$servidores/pg/postmaster.pid" ] && "$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)/pg_ctl" -D "$servidores/pg" -m immediate stop >/dev/null
  rm -rf "$servidores"
}
