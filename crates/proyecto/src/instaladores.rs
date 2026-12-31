//! Instaladores de las aplicaciones: un `.deb` para Linux y un `.exe` para Windows. Se escriben
//! aquí, sin programas externos, y por eso cada sistema puede crear los dos.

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

/// Crea el instalador de la aplicación que hay en `carpeta` y lo deja en `salida`.
/// Con `base`, el programa instalador de Windows; sin ella, un paquete de Linux.
pub fn crear(base: Option<&Path>, carpeta: &Path, salida: &Path, archivo: &str, proyecto: &Value) -> io::Result<PathBuf> {
    let nombre = Some(linea(proyecto["nombre"].as_str().unwrap_or_default())).filter(|n| !n.is_empty()).unwrap_or_else(|| archivo.into());
    let version = Some(linea(proyecto["version"].as_str().unwrap_or_default())).filter(|v| !v.is_empty()).unwrap_or_else(|| "1.0.0".into());
    match base {
        Some(base) => exe(base, carpeta, salida, archivo, &nombre, &version, proyecto),
        None => deb(carpeta, salida, archivo, &nombre, &version, proyecto),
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

fn deb(carpeta: &Path, salida: &Path, archivo: &str, nombre: &str, version: &str, proyecto: &Value) -> io::Result<PathBuf> {
    // El prefijo evita que «gimp» o «python3» sustituyan a un paquete del sistema.
    let paquete = format!("vcarf-{}", archivo.to_ascii_lowercase());
    let version = version_deb(version);
    let dibujo = windows::icono(proyecto)?.unwrap_or_else(windows::por_omision);
    let mut png = io::Cursor::new(vec![]);
    dibujo
        .resize_exact(256, 256, image::imageops::FilterType::Lanczos3)
        .write_to(&mut png, image::ImageFormat::Png)
        .map_err(io::Error::other)?;
    let programa = fs::read(carpeta.join(archivo))?;
    let licencias = fs::read(carpeta.join("LICENCIAS-DE-TERCEROS.txt"))?;
    let menu = format!(
        "[Desktop Entry]\nType=Application\nName={}\nExec=/usr/lib/{paquete}/{archivo}\nIcon={paquete}\nTerminal=false\nCategories=Office;\nStartupWMClass={archivo}\n",
        nombre.replace('\\', "\\\\"),
    );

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
    datos.archivo(&format!("./usr/share/icons/hicolor/256x256/apps/{paquete}.png"), 0o644, png.get_ref())?;
    datos.archivo(&format!("./usr/share/doc/{paquete}/copyright"), 0o644, &licencias)?;
    let instalado = (programa.len() + licencias.len() + png.get_ref().len()).div_ceil(1024);

    let control = format!(
        "Package: {paquete}\nVersion: {version}\nArchitecture: amd64\nMaintainer: {} <aplicacion@localhost>\nInstalled-Size: {instalado}\nDepends: libwebkit2gtk-4.1-0, libgtk-3-0\nRecommends: libayatana-appindicator3-1\nSection: misc\nPriority: optional\nDescription: {nombre}\n Aplicación creada con VisualCarf.\n",
        nombre.replace(['<', '>', ','], " "),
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

fn exe(base: &Path, carpeta: &Path, salida: &Path, archivo: &str, nombre: &str, version: &str, proyecto: &Value) -> io::Result<PathBuf> {
    let mut paquete = Tar::nuevo();
    let ficha = json!({ "id": proyecto["id"], "nombre": nombre, "version": version, "archivo": archivo });
    paquete.archivo("aplicacion.json", 0o644, &serde_json::to_vec(&ficha)?)?;
    for n in [&format!("{archivo}.exe"), "WebView2Loader.dll", "LICENCIAS-DE-TERCEROS.txt"] {
        paquete.archivo(n, 0o644, &fs::read(carpeta.join(n))?)?;
    }
    let paquete = paquete.cerrar()?;
    let segura: String = version.chars().map(|c| if c.is_ascii_alphanumeric() || ".-_".contains(c) { c } else { '-' }).collect();
    let destino = salida.join(format!("{archivo}-{segura}-instalador.exe"));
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

    #[test]
    fn paquete_de_linux() {
        let dir = std::env::temp_dir().join(format!("vcarf-deb-{}", std::process::id()));
        let app = dir.join("mi-tienda-linux");
        fs::create_dir_all(&app).unwrap();
        fs::write(app.join("mi-tienda"), b"#!/bin/sh\necho hola\n").unwrap();
        fs::write(app.join("LICENCIAS-DE-TERCEROS.txt"), "licencias").unwrap();
        let deb = crear(None, &app, &dir, "mi-tienda", &json!({"id": "a1", "nombre": "Mi\nTienda ñ", "version": "v1.2-beta"})).unwrap();
        assert_eq!(deb.file_name().unwrap(), "mi-tienda_0v1.2beta_amd64.deb");
        // Donde hay herramientas de Debian, son ellas las que lo comprueban.
        if let Ok(s) = Command::new("dpkg-deb").arg("--field").arg(&deb).output() {
            let t = String::from_utf8_lossy(&s.stdout).into_owned();
            assert!(s.status.success() && t.contains("Package: vcarf-mi-tienda") && t.contains("Description: Mi Tienda ñ"), "{t}");
            let raiz = dir.join("raiz");
            assert!(Command::new("dpkg-deb").arg("-x").arg(&deb).arg(&raiz).status().unwrap().success());
            let s = Command::new(raiz.join("usr/bin/vcarf-mi-tienda")).output().unwrap();
            assert_eq!(s.stdout, b"hola\n");
            assert!(fs::read_to_string(raiz.join("usr/share/applications/vcarf-mi-tienda.desktop")).unwrap().contains("Name=Mi Tienda ñ\n"));
        }
        fs::remove_dir_all(&dir).unwrap();
    }
}
