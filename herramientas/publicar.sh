#!/usr/bin/env bash
# Publica una versión. GitHub compila los paquetes de Linux y Windows; en este equipo solo queda el .deb. Quien tenga
# VisualCarf instalado la recibe sola.
# Uso, en este orden:
#   herramientas/publicar.sh parche|menor|mayor|X.Y.Z   prueba, crea el .deb en salida/ para comprobarlo y prepara la versión en Git
#   herramientas/publicar.sh --enviar                   la sube; GitHub compila y la deja como preliminar, que nadie recibe
#   herramientas/publicar.sh --terminar                 espera a GitHub, descarga los paquetes, los firma y la publica
# La clave de firma está solo en este equipo: por eso la publicación se termina aquí.
set -euo pipefail
cd "$(dirname "$0")/.."
clave=claves/actualizaciones.key
fallo() { echo "$*" >&2; exit 1; }
export TMPDIR=$PWD/target/tmp # /tmp suele estar en la memoria y los paquetes ocupan mucho
mkdir -p "$TMPDIR" salida

[ -f $clave ] || fallo "Falta $clave. Sin esa clave las copias instaladas rechazan la actualización."
[ "$(git branch --show-current)" = main ] || fallo "Hay que estar en la rama main."
[ -z "$(git status --porcelain)" ] || fallo "Hay cambios sin registrar en Git."
actual=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
pagina=$(python3 -c 'import json; print(json.load(open("ide/tauri.conf.json"))["plugins"]["updater"]["endpoints"][0].split("/latest/")[0])')

if [ "${1:-}" = --enviar ]; then
  # Las pares se quedan en este equipo; sus cambios salen en el aviso de la impar siguiente.
  (( ${actual##*.} % 2 )) || fallo "La $actual es par: a GitHub solo van las impares."
  git rev-parse -q --verify "refs/tags/v$actual" >/dev/null || fallo "La versión $actual no está preparada."
  [ "$(git rev-parse "v$actual^{commit}")" = "$(git rev-parse HEAD)" ] || fallo "main ha cambiado después de preparar la $actual."
  # La rama de prueba de esta versión, si la hubo, ya no hace falta.
  prueba=$(git ls-remote "${pagina%/releases}.git" "refs/heads/compilar/$actual" | cut -f2)
  git push --atomic origin main "v$actual" ${prueba:+":$prueba"}
  echo "Enviada. GitHub la compila: ${pagina%/releases}/actions"
  exit 0
fi

if [ "${1:-}" = --terminar ]; then
  deb=VisualCarf_${actual}_amd64.deb; exe=VisualCarf_${actual}_x64-setup.exe
  trabajo=$(mktemp -d)
  trap 'rm -rf "$trabajo"' EXIT
  echo "== Esperando los paquetes de GitHub"
  fin=$((SECONDS + ${ESPERA:-5400}))
  for f in "$deb" "$exe"; do
    until curl -fsSL --retry 3 -o "$trabajo/$f" "$pagina/download/v$actual/$f" 2>/dev/null; do
      [ $SECONDS -lt $fin ] || fallo "GitHub no ha terminado la $actual. Mira ${pagina%/releases}/actions"
      sleep 30
    done
  done
  [ "$(dpkg-deb -f "$trabajo/$deb" Version)" = "$actual" ] || fallo "El .deb no es de la versión $actual."
  echo "== Firma"
  for f in "$deb" "$exe"; do
    cargo tauri signer sign -f $clave -p "" --app-version "$actual" "$trabajo/$f" >/dev/null
  done
  listo=$trabajo/rama
  mkdir -p "$listo/.github/workflows"
  cp .github/workflows/publicar.yml "$listo/.github/workflows/"
  python3 - "$actual" "$trabajo" "$deb" "$exe" "$pagina" <<'P'
import datetime, json, subprocess, sys
from pathlib import Path
version, trabajo, deb, exe, pagina = sys.argv[1], Path(sys.argv[2]), *sys.argv[3:]
notas = subprocess.run(["python3", "herramientas/notas.py", version], check=True, capture_output=True, text=True).stdout
ficha = lambda f: {"signature": (trabajo / (f + ".sig")).read_text().strip(), "url": f"{pagina}/download/v{version}/{f}"}
(trabajo / "rama/latest.json").write_text(json.dumps({
    "version": version, "notes": notas.strip(),
    "pub_date": datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "platforms": {"linux-x86_64-deb": ficha(deb), "windows-x86_64-nsis": ficha(exe)}}, indent=2, ensure_ascii=False))
P
  # Una rama aparte, sin historia, que GitHub borra al publicar.
  arbol=$(export GIT_INDEX_FILE=$trabajo/indice GIT_WORK_TREE=$listo; git add -f .github latest.json && git write-tree)
  git push --force origin "$(git commit-tree "$arbol" -m "Firmas de VisualCarf $actual"):refs/heads/publicacion/v$actual"
  echo "== Comprobación"
  for _ in $(seq 60); do
    if curl -fsSL "$pagina/latest/download/latest.json" 2>/dev/null | cmp -s - "$listo/latest.json"; then
      # Aquí queda el mismo .deb que se ha publicado.
      mv "$trabajo/$deb" salida/
      echo "Publicada: $pagina/tag/v$actual"
      exit 0
    fi
    sleep 10
  done
  fallo "GitHub no ha publicado la $actual. Mira ${pagina%/releases}/actions"
fi

IFS=. read -r a b c <<<"$actual"
case "${1:-}" in
  parche) version=$a.$b.$((c + 1)) ;;
  menor) version=$a.$((b + 1)).0 ;;
  mayor) version=$((a + 1)).0.0 ;;
  *) [[ ${1:-} =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fallo "Uso: $0 parche|menor|mayor|X.Y.Z, y después --enviar y --terminar"
     version=$1
     [ "$(printf '%s\n' "$actual" "$version" | sort -V | tail -1)" = "$version" ] && [ "$version" != "$actual" ] || fallo "La $version no es posterior a la $actual." ;;
esac
git rev-parse -q --verify "refs/tags/v$version" >/dev/null && fallo "La versión $version ya existe."
notas=$(awk '/^## /{si = ($0 == "## Sin publicar"); next} si' CAMBIOS.md | sed '/^$/d')
[ -n "$notas" ] || fallo "Escribe en CAMBIOS.md, bajo «Sin publicar», qué cambia para quien usa el programa."

# Hasta que todo salga bien, un fallo deja los archivos como estaban.
trap 'git checkout -q -- Cargo.toml Cargo.lock CAMBIOS.md docs/*.pdf' EXIT
sed -i "0,/^version = .*/s//version = \"$version\"/" Cargo.toml
sed -i "s/^## Sin publicar$/## Sin publicar\n\n## $version ($(date +%F))/" CAMBIOS.md
cargo metadata --format-version 1 >/dev/null # pone la versión nueva en Cargo.lock

echo "== VisualCarf $version: motores y pruebas"
herramientas/motores.sh # el IDE de Linux también crea aplicaciones para Windows
herramientas/terceros.py
(cd web && npx vite build --mode ide --logLevel error)
herramientas/pruebas.sh
# Los dos libros van dentro del programa y dicen a qué versión corresponden.
echo "== Libros"
[ -d target/libro/proyecto ] || docs/libro/figuras.sh preparar
python3 docs/libro/crear.py
python3 docs/libro/crear.py lenguaje
echo "== Paquete .deb"
VCARF_PREPARADO=1 herramientas/instaladores.sh linux

git add Cargo.toml Cargo.lock CAMBIOS.md docs/*.pdf
git commit -qm "Versión $version"
trap - EXIT
git tag -a "v$version" -m "VisualCarf $version"
echo "Preparada la $version. Comprueba salida/VisualCarf_${version}_amd64.deb y después: $0 --enviar"
