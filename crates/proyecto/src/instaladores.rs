//! Paquetes de las aplicaciones: `.deb` y AppImage para Linux, y un instalador `.exe` para Windows. Se
//! escriben aquí, sin programas externos: desde cualquiera de los dos sistemas se crean todos.

use crate::windows;
use flate2::{Compression, write::GzEncoder};
use serde_json::{Value, json};
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// La que busca `vcarf-instalador`.
const MARCA: &[u8; 16] = b"VCARF-INSTALA-01";

struct Tar {
    tar: tar::Builder<GzEncoder<Vec<u8>>>,
    ahora: u64,
}
impl Tar {
    fn nuevo() -> Self {
        let ahora = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or_default();
        Self { tar: tar::Builder::new(GzEncoder::new(vec![], Compression::best())), ahora }
    }
    fn ficha(&self, tipo: tar::EntryType, modo: u32, largo: usize) -> tar::Header {
        let mut h = tar::Header::new_gnu();
        h.set_entry_type(tipo);
        h.set_mode(modo);
        h.set_size(largo as u64);
        h.set_mtime(self.ahora);
        h.set_uid(0);
        h.set_gid(0);
        let _ = h.set_username("root");
        let _ = h.set_groupname("root");
        h
    }
    fn archivo(&mut self, ruta: &str, modo: u32, datos: &[u8]) -> io::Result<()> {
        let mut h = self.ficha(tar::EntryType::Regular, modo, datos.len());
        self.tar.append_data(&mut h, ruta, datos)
    }
    fn carpeta(&mut self, ruta: &str) -> io::Result<()> {
        let mut h = self.ficha(tar::EntryType::Directory, 0o755, 0);
        self.tar.append_data(&mut h, ruta, io::empty())
    }
    fn enlace(&mut self, ruta: &str, a: &str) -> io::Result<()> {
        let mut h = self.ficha(tar::EntryType::Symlink, 0o777, 0);
        self.tar.append_link(&mut h, ruta, a)
    }
    fn cerrar(self) -> io::Result<Vec<u8>> {
        self.tar.into_inner()?.finish()
    }
}

/// Un texto en una sola línea.
fn linea(s: &str) -> String {
    s.split(|c: char| c.is_control()).collect::<Vec<_>>().join(" ").trim().to_string()
}
/// Las versiones de Debian empiezan por una cifra y no admiten cualquier signo.
fn version_deb(v: &str) -> String {
    let limpia: String = v.chars().filter(|c| c.is_ascii_alphanumeric() || ".+~".contains(*c)).collect();
    if limpia.starts_with(|c: char| c.is_ascii_digit()) { limpia } else { format!("0{limpia}") }
}

/// El arranque oficial de AppImage (MIT). Monta lo que lleva detrás y lo abre.
const ARRANQUE: &[u8] = include_bytes!("../appimage/arranque-x86_64");
/// Las categorías del menú de Linux que se ofrecen.
const CATEGORIAS: [&str; 9] = ["Office", "Finance", "Education", "Development", "Graphics", "AudioVideo", "Network", "Science", "Utility"];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Formato {
    Deb,
    AppImage,
    /// Con el asistente que instala en Windows.
    Exe,
}

/// Lo que se cuenta de la aplicación en su paquete.
struct Ficha<'a> {
    archivo: &'a str,
    nombre: String,
    version: String,
    autor: String,
    correo: String,
    web: String,
    descripcion: Vec<String>,
    condiciones: String,
    categoria: &'static str,
}
impl<'a> Ficha<'a> {
    fn de(archivo: &'a str, proyecto: &Value) -> Self {
        let uno = |v: &Value| linea(v.as_str().unwrap_or_default());
        let o = |v: String, si_no: &str| if v.is_empty() { si_no.to_string() } else { v };
        let q = &proyecto["paquete"];
        let nombre = o(uno(&proyecto["nombre"]), archivo);
        let correo = Some(uno(&q["correo"])).filter(|c| c.contains('@') && !c.contains([' ', '<', '>', ',']));
        Self {
            archivo,
            version: o(uno(&proyecto["version"]), "1.0.0"),
            autor: o(uno(&q["autor"]), &nombre),
            correo: correo.unwrap_or_else(|| "aplicacion@localhost".into()),
            web: Some(uno(&q["web"])).filter(|w| w.starts_with("https://") || w.starts_with("http://")).unwrap_or_default(),
            descripcion: q["descripcion"].as_str().unwrap_or_default().trim().lines().map(linea).collect(),
            condiciones: q["condiciones"].as_str().unwrap_or_default().trim().into(),
            categoria: CATEGORIAS.into_iter().find(|c| q["categoria"] == **c).unwrap_or("Office"),
            nombre,
        }
    }
    /// El prefijo evita que «gimp» o «python3» sustituyan a un paquete del sistema.
    fn paquete(&self) -> String {
        format!("vcarf-{}", self.archivo.to_ascii_lowercase())
    }
    fn resumen(&self) -> &str {
        self.descripcion.first().map_or(&self.nombre, |d| d)
    }
    /// Su entrada en el menú de Linux.
    fn menu(&self, ejecutable: &str) -> String {
        let limpio = |s: &str| s.replace('\\', "\\\\");
        // «Finance» necesita además su categoría principal.
        let categoria = if self.categoria == "Finance" { "Office;Finance" } else { self.categoria };
        format!(
            "[Desktop Entry]\nType=Application\nName={}\nComment={}\nExec={ejecutable}\nIcon={}\nTerminal=false\nCategories={categoria};\nStartupWMClass={}\n",
            limpio(&self.nombre), limpio(self.resumen()), self.paquete(), self.archivo,
        )
    }
}
fn icono_png(proyecto: &Value) -> io::Result<Vec<u8>> {
    let mut png = io::Cursor::new(vec![]);
    windows::icono(proyecto)?
        .unwrap_or_else(windows::por_omision)
        .resize_exact(256, 256, image::imageops::FilterType::Lanczos3)
        .write_to(&mut png, image::ImageFormat::Png)
        .map_err(io::Error::other)?;
    Ok(png.into_inner())
}

/// Prepara en `salida` el paquete de la aplicación que hay en `carpeta`. `base` es el programa que instala en Windows.
pub fn crear(formato: Formato, base: &Path, carpeta: &Path, salida: &Path, archivo: &str, proyecto: &Value) -> io::Result<PathBuf> {
    let f = Ficha::de(archivo, proyecto);
    match formato {
        Formato::Deb => deb(carpeta, salida, &f, proyecto),
        Formato::AppImage => appimage(carpeta, salida, &f, proyecto),
        Formato::Exe => exe(base, carpeta, salida, &f, proyecto),
    }
}

fn guardar(destino: PathBuf, escribir: impl FnOnce(&mut File) -> io::Result<()>) -> io::Result<PathBuf> {
    let temporal = destino.with_extension("vcarf-tmp");
    let hecho = File::create(&temporal)
        .and_then(|mut f| escribir(&mut f).and_then(|_| f.sync_all()))
        .and_then(|_| fs::rename(&temporal, &destino));
    if hecho.is_err() {
        let _ = fs::remove_file(&temporal);
    }
    hecho.map(|_| destino)
}

/// Sin espacios ni signos que estorben en el nombre de un archivo.
fn segura(version: &str) -> String {
    version.chars().map(|c| if c.is_ascii_alphanumeric() || ".-_".contains(c) { c } else { '-' }).collect()
}

fn deb(carpeta: &Path, salida: &Path, f: &Ficha, proyecto: &Value) -> io::Result<PathBuf> {
    let (paquete, archivo) = (f.paquete(), f.archivo);
    let version = version_deb(&f.version);
    let png = icono_png(proyecto)?;
    let programa = fs::read(carpeta.join(archivo))?;
    let licencias = fs::read(carpeta.join("LICENCIAS-DE-TERCEROS.txt"))?;
    let menu = f.menu(&format!("/usr/lib/{paquete}/{archivo}"));

    let mut datos = Tar::nuevo();
    for c in [
        "./", "./usr/", "./usr/bin/", "./usr/lib/", &format!("./usr/lib/{paquete}/"), "./usr/share/", "./usr/share/applications/", "./usr/share/doc/",
        &format!("./usr/share/doc/{paquete}/"), "./usr/share/icons/", "./usr/share/icons/hicolor/", "./usr/share/icons/hicolor/256x256/", "./usr/share/icons/hicolor/256x256/apps/",
    ] {
        datos.carpeta(c)?;
    }
    datos.archivo(&format!("./usr/lib/{paquete}/{archivo}"), 0o755, &programa)?;
    datos.enlace(&format!("./usr/bin/{paquete}"), &format!("../lib/{paquete}/{archivo}"))?;
    datos.archivo(&format!("./usr/share/applications/{paquete}.desktop"), 0o644, menu.as_bytes())?;
    datos.archivo(&format!("./usr/share/icons/hicolor/256x256/apps/{paquete}.png"), 0o644, &png)?;
    datos.archivo(&format!("./usr/share/doc/{paquete}/copyright"), 0o644, &licencias)?;
    let instalado = (programa.len() + licencias.len() + png.len()).div_ceil(1024);

    // Las líneas de más llevan un espacio delante; las vacías, además, un punto.
    let resto: String = f.descripcion.iter().skip(1).map(|l| if l.is_empty() { " .\n".into() } else { format!(" {l}\n") }).collect();
    let web = if f.web.is_empty() { String::new() } else { format!("Homepage: {}\n", f.web) };
    let control = format!(
        "Package: {paquete}\nVersion: {version}\nArchitecture: amd64\nMaintainer: {} <{}>\nInstalled-Size: {instalado}\nDepends: libwebkit2gtk-4.1-0, libgtk-3-0\nRecommends: libayatana-appindicator3-1\n{web}Section: misc\nPriority: optional\nDescription: {}\n{}",
        f.autor.replace(['<', '>', ','], " "), f.correo, f.resumen(), if resto.is_empty() { " Aplicación creada con VisualCarf.\n".into() } else { resto },
    );
    let mut fichas = Tar::nuevo();
    fichas.carpeta("./")?;
    fichas.archivo("./control", 0o644, control.as_bytes())?;
    let ahora = fichas.ahora;
    let partes = [("debian-binary", b"2.0\n".to_vec()), ("control.tar.gz", fichas.cerrar()?), ("data.tar.gz", datos.cerrar()?)];
    guardar(salida.join(format!("{archivo}_{version}_amd64.deb")), |f| {
        f.write_all(b"!<arch>\n")?;
        for (n, d) in &partes {
            write!(f, "{n:<16}{ahora:<12}{:<6}{:<6}{:<8}{:<10}`\n", 0, 0, 100644, d.len())?;
            f.write_all(d)?;
            if d.len() % 2 == 1 {
                f.write_all(b"\n")?;
            }
        }
        Ok(())
    })
}

/// Un solo archivo que se abre sin instalar nada. Usa el WebKitGTK del sistema: con él dentro pesaría más de 100 MB.
fn appimage(carpeta: &Path, salida: &Path, f: &Ficha, proyecto: &Value) -> io::Result<PathBuf> {
    use backhand::{FilesystemCompressor, FilesystemWriter, NodeHeader, compression::Compressor};
    let (paquete, archivo) = (f.paquete(), f.archivo);
    let hora = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as u32).unwrap_or_default();
    let modo = |m: u16| NodeHeader::new(m, 0, 0, hora);
    let error = |e| io::Error::other(format!("AppImage: {e}"));
    let png = icono_png(proyecto)?;
    let titulo = f.nombre.replace('\'', "’");
    // Sin la biblioteca, el programa no llega a abrirse y nadie sabría por qué.
    let apertura = format!(
        r#"#!/bin/sh
aqui=$(dirname "$(readlink -f "$0")")
falta=$(LC_ALL=C ldd "$aqui/usr/bin/{archivo}" 2>/dev/null | sed -n 's/^[[:space:]]*\(.*\) => not found.*/\1/p')
if [ -n "$falta" ]; then
  texto="Falta en este equipo: $(echo $falta).
En Debian y Ubuntu se instala con: sudo apt install libwebkit2gtk-4.1-0
En Fedora: sudo dnf install webkit2gtk4.1
En Arch: sudo pacman -S webkit2gtk-4.1"
  echo "$texto" >&2
  zenity --error --title='{titulo}' --text="$texto" 2>/dev/null || kdialog --title '{titulo}' --error "$texto" 2>/dev/null || xmessage "$texto" 2>/dev/null || notify-send '{titulo}' "$texto" 2>/dev/null
  exit 1
fi
exec "$aqui/usr/bin/{archivo}" "$@"
"#
    );
    let mut s = FilesystemWriter::default();
    s.set_compressor(FilesystemCompressor::new(Compressor::Gzip, None).map_err(error)?);
    s.set_time(hora);
    s.set_root_mode(0o755);
    s.set_only_root_id();
    for c in ["usr", "usr/bin", "usr/share", "usr/share/doc"] {
        s.push_dir(c, modo(0o755)).map_err(error)?;
    }
    let licencias = [fs::read(carpeta.join("LICENCIAS-DE-TERCEROS.txt"))?, b"\n\nAppImage type2-runtime\n\n".to_vec(), include_bytes!("../appimage/LICENCIA.txt").to_vec()].concat();
    for (ruta, m, datos) in [
        ("AppRun".into(), 0o755, apertura.into_bytes()),
        (format!("{paquete}.desktop"), 0o644, f.menu(archivo).into_bytes()),
        (format!("{paquete}.png"), 0o644, png.clone()),
        (".DirIcon".into(), 0o644, png),
        (format!("usr/bin/{archivo}"), 0o755, fs::read(carpeta.join(archivo))?),
        ("usr/share/doc/LICENCIAS.txt".into(), 0o644, licencias),
    ] {
        s.push_file(io::Cursor::new(datos), ruta, modo(m)).map_err(error)?;
    }
    guardar(salida.join(format!("{archivo}-{}-x86_64.AppImage", segura(&f.version))), |d| {
        d.write_all(ARRANQUE)?;
        s.write_with_offset(&mut *d, ARRANQUE.len() as u64).map_err(error)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            d.set_permissions(fs::Permissions::from_mode(0o755))?;
        }
        Ok(())
    })
}

fn exe(base: &Path, carpeta: &Path, salida: &Path, f: &Ficha, proyecto: &Value) -> io::Result<PathBuf> {
    let archivo = f.archivo;
    let mut paquete = Tar::nuevo();
    let ficha = json!({ "id": proyecto["id"], "nombre": f.nombre, "version": f.version, "archivo": archivo, "autor": f.autor, "web": f.web, "condiciones": f.condiciones });
    paquete.archivo("aplicacion.json", 0o644, &serde_json::to_vec(&ficha)?)?;
    for n in [&format!("{archivo}.exe"), "WebView2Loader.dll", "LICENCIAS-DE-TERCEROS.txt"] {
        paquete.archivo(n, 0o644, &fs::read(carpeta.join(n))?)?;
    }
    let paquete = paquete.cerrar()?;
    let destino = salida.join(format!("{archivo}-{}-instalador.exe", segura(&f.version)));
    let temporal = destino.with_extension("vcarf-base");
    let hecho = (|| {
        fs::copy(base, &temporal)?;
        windows::personalizar(&temporal, proyecto)?;
        let programa = fs::read(&temporal)?;
        guardar(destino, |f| {
            f.write_all(&programa)?;
            f.write_all(&paquete)?;
            f.write_all(&(paquete.len() as u64).to_le_bytes())?;
            f.write_all(MARCA)
        })
    })();
    let _ = fs::remove_file(&temporal);
    hecho
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::process::Command;

    /// Una aplicación de mentira: un guion que dice hola.
    fn preparar(nombre: &str) -> (PathBuf, PathBuf) {
        let dir = std::env::temp_dir().join(format!("vcarf-{nombre}-{}", std::process::id()));
        let app = dir.join("mi-tienda-linux");
        fs::create_dir_all(&app).unwrap();
        fs::write(app.join("mi-tienda"), b"#!/bin/sh\necho hola $1\n").unwrap();
        fs::write(app.join("LICENCIAS-DE-TERCEROS.txt"), "licencias").unwrap();
        (dir, app)
    }

    #[test]
    fn paquete_de_linux() {
        let (dir, app) = preparar("deb");
        let proyecto = json!({"id": "a1", "nombre": "Mi\nTienda ñ", "version": "v1.2-beta", "paquete": {
            "autor": "Ana <Ruiz>", "correo": "ana@ejemplo.org", "web": "https://ejemplo.org", "categoria": "Finance", "descripcion": "Lleva una tienda.\n\nVentas y compras.\nPackage: otro"}});
        let deb = crear(Formato::Deb, Path::new(""), &app, &dir, "mi-tienda", &proyecto).unwrap();
        assert_eq!(deb.file_name().unwrap(), "mi-tienda_0v1.2beta_amd64.deb");
        // Donde hay herramientas de Debian, son ellas las que lo comprueban.
        if let Ok(s) = Command::new("dpkg-deb").arg("--field").arg(&deb).output() {
            let t = String::from_utf8_lossy(&s.stdout).into_owned();
            assert!(s.status.success(), "{t}");
            for l in ["Package: vcarf-mi-tienda", "Maintainer: Ana  Ruiz  <ana@ejemplo.org>", "Homepage: https://ejemplo.org", "Description: Lleva una tienda.", " .", " Ventas y compras.", " Package: otro"] {
                assert!(t.lines().any(|x| x == l), "falta «{l}»:\n{t}");
            }
            let raiz = dir.join("raiz");
            assert!(Command::new("dpkg-deb").arg("-x").arg(&deb).arg(&raiz).status().unwrap().success());
            let s = Command::new(raiz.join("usr/bin/vcarf-mi-tienda")).arg("a").output().unwrap();
            assert_eq!(s.stdout, b"hola a\n");
            let menu = fs::read_to_string(raiz.join("usr/share/applications/vcarf-mi-tienda.desktop")).unwrap();
            assert!(menu.contains("Name=Mi Tienda ñ\n") && menu.contains("Categories=Office;Finance;\n"), "{menu}");
        }
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn appimage_de_linux() {
        let (dir, app) = preparar("appimage");
        let hecho = crear(Formato::AppImage, Path::new(""), &app, &dir, "mi-tienda", &json!({"id": "a1", "nombre": "Mi 'Tienda'", "version": "1.2 b"})).unwrap();
        assert_eq!(hecho.file_name().unwrap(), "mi-tienda-1.2-b-x86_64.AppImage");
        let datos = fs::read(&hecho).unwrap();
        assert_eq!(&datos[8..11], b"AI\x02");
        assert_eq!(&datos[ARRANQUE.len()..ARRANQUE.len() + 4], b"hsqs");
        // Lo escrito se vuelve a leer, también en Windows.
        let leido = backhand::FilesystemReader::from_reader_with_offset(io::BufReader::new(File::open(&hecho).unwrap()), ARRANQUE.len() as u64).unwrap();
        let rutas: Vec<_> = leido.files().map(|n| (n.fullpath.to_string_lossy().replace('\\', "/"), n.header.permissions)).collect();
        assert!(rutas.contains(&("/AppRun".into(), 0o755)) && rutas.contains(&("/usr/bin/mi-tienda".into(), 0o755)) && rutas.contains(&("/vcarf-mi-tienda.desktop".into(), 0o644)), "{rutas:?}");
        // Se abre como lo haría cualquiera. Sin FUSE, el propio arranque sabe extraerse.
        #[cfg(target_os = "linux")]
        {
            let s = Command::new(&hecho).arg("a").env("APPIMAGE_EXTRACT_AND_RUN", "1").env("TMPDIR", &dir).output().unwrap();
            assert_eq!(s.stdout, b"hola a\n", "{}", String::from_utf8_lossy(&s.stderr));
        }
        fs::remove_dir_all(&dir).unwrap();
    }
}
