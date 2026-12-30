#!/usr/bin/env bash
# Publica una versión: sube el número, prueba, compila, firma y la envía a GitHub. Quien tenga VisualCarf instalado
# la recibe sola.
# Uso: herramientas/publicar.sh parche|menor|mayor|actual   (actual: la versión que ya indica Cargo.toml)
#   --sin-subir  deja todo listo en salida/publicacion, sin crear la versión en Git ni enviar nada
#   --preparada  envía lo que dejó --sin-subir, sin compilar otra vez, si el programa no ha cambiado desde entonces
set -euo pipefail
cd "$(dirname "$0")/.."
clave=claves/actualizaciones.key
export TMPDIR=$PWD/target/tmp # /tmp suele estar en la memoria y los paquetes ocupan mucho
mkdir -p "$TMPDIR"
subir=1; [ "${2:-}" = --sin-subir ] && subir=
preparada=; [ "${2:-}" = --preparada ] && preparada=1
listo=salida/publicacion
fallo() { echo "$*" >&2; exit 1; }

[ -f $clave ] || fallo "Falta $clave. Sin esa clave las copias instaladas rechazan la actualización."
[ "$(git branch --show-current)" = main ] || fallo "Hay que estar en la rama main."
[ -z "$(git status --porcelain)" ] || fallo "Hay cambios sin registrar en Git."
IFS=. read -r a b c < <(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
case "${1:-}" in
  parche) version=$a.$b.$((c + 1)) ;;
  menor) version=$a.$((b + 1)).0 ;;
  mayor) version=$((a + 1)).0.0 ;;
  actual) version=$a.$b.$c ;;
  *) fallo "Uso: $0 parche|menor|mayor|actual [--sin-subir]" ;;
esac
git rev-parse -q --verify "refs/tags/v$version" >/dev/null && fallo "La versión $version ya existe."
notas=$(awk '/^## /{si = ($0 == "## Sin publicar"); next} si' CAMBIOS.md | sed '/^$/d')
[ -n "$notas" ] || fallo "Escribe en CAMBIOS.md, bajo «Sin publicar», qué cambia para quien usa el programa."

# Hasta que todo salga bien, un fallo deja los archivos como estaban.
trap 'git checkout -q -- Cargo.toml Cargo.lock CAMBIOS.md' EXIT
sed -i "0,/^version = .*/s//version = \"$version\"/" Cargo.toml
sed -i "s/^## Sin publicar$/## Sin publicar\n\n## $version ($(date +%F))/" CAMBIOS.md
cargo metadata --format-version 1 >/dev/null # pone la versión nueva en Cargo.lock

if [ -n "$preparada" ]; then
  grep -q "\"version\": \"$version\"" $listo/paquetes/latest.json || fallo "En $listo no está la versión $version."
  [ "$notas" = "$(cat $listo/notas.md)" ] || fallo "CAMBIOS.md ha cambiado desde que se prepararon los paquetes."
  cambios=$(git diff --name-only "$(cat $listo/origen)" HEAD -- . ':!*.md' ':!herramientas' ':!.github')
  [ -z "$cambios" ] || fallo "El programa ha cambiado desde que se prepararon los paquetes: $cambios"
else
echo "== VisualCarf $version: motores y pruebas"
herramientas/motores.sh
herramientas/terceros.py
(cd web && npx vite build --mode ide --logLevel error)
herramientas/pruebas.sh
echo "== Instaladores"
export VCARF_PREPARADO=1
TAREAS=2 herramientas/instaladores.sh linux & x=$!
TAREAS=2 herramientas/instaladores.sh windows & y=$!
wait $x; wait $y

echo "== Firma"
rm -rf $listo; mkdir -p $listo/paquetes $listo/.github/workflows
deb=VisualCarf_${version}_amd64.deb; exe=VisualCarf_${version}_x64-setup.exe
for f in "$deb" "$exe"; do
  cp "salida/$f" $listo/paquetes/
  cargo tauri signer sign -f $clave -p "" --app-version "$version" "$listo/paquetes/$f" >/dev/null
done
printf '%s\n' "$notas" > $listo/notas.md
git rev-parse HEAD > $listo/origen
python3 - "$version" $listo "$deb" "$exe" <<'P'
import datetime, json, sys
from pathlib import Path
version, listo, deb, exe = sys.argv[1], Path(sys.argv[2]) / "paquetes", *sys.argv[3:]
direccion = json.load(open("ide/tauri.conf.json"))["plugins"]["updater"]["endpoints"][0].split("/latest/")[0]
def ficha(f):
    firma = listo / (f + ".sig")
    r = {"signature": firma.read_text().strip(), "url": f"{direccion}/download/v{version}/{f}"}
    firma.unlink()  # ya va dentro de latest.json
    return r
(listo / "latest.json").write_text(json.dumps({
    "version": version, "notes": (listo.parent / "notas.md").read_text().strip(),
    "pub_date": datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "platforms": {"linux-x86_64-deb": ficha(deb), "windows-x86_64-nsis": ficha(exe)}}, indent=2, ensure_ascii=False))
P
fi
cp .github/workflows/publicar.yml $listo/.github/workflows/
ls -l $listo/paquetes
[ -n "$subir" ] || { echo "Listo en $listo, sin subir."; exit 0; }

echo "== Envío a GitHub"
git add Cargo.toml Cargo.lock CAMBIOS.md
git commit -qm "Versión $version"
trap - EXIT
git tag -a "v$version" -m "VisualCarf $version"
# Los paquetes viajan en una rama aparte, sin historia, que GitHub borra al publicarlos.
indice=$PWD/$listo/indice
arbol=$(GIT_INDEX_FILE=$indice GIT_WORK_TREE=$PWD/$listo git add -f .github notas.md paquetes && GIT_INDEX_FILE=$indice git write-tree)
paquete=$(git commit-tree "$arbol" -m "Paquetes de VisualCarf $version")
git push origin main "v$version"
git push origin "$paquete:refs/heads/publicacion/v$version"
echo "Enviada. En un par de minutos: $(git remote get-url origin | sed -E 's#git@github.com:(.*)\.git#https://github.com/\1/releases#')"
