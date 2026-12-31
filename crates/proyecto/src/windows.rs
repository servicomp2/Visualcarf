//! Icono, nombre y versión que Windows enseña de un ejecutable.

use base64::Engine;
use editpe::Image;
use serde_json::Value;
use std::io;
use std::path::Path;

fn error(que: &str, e: impl std::fmt::Display) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, format!("{que}: {e}"))
}

/// El icono del proyecto, si tiene uno propio.
pub fn icono(proyecto: &Value) -> io::Result<Option<image::DynamicImage>> {
    let Some(datos) = proyecto["icono"].as_str().and_then(|i| i.split_once(";base64,")) else { return Ok(None) };
    let png = base64::engine::general_purpose::STANDARD
        .decode(datos.1)
        .map_err(|e| error("El icono de la aplicación no es válido", e))?;
    image::load_from_memory_with_format(&png, image::ImageFormat::Png)
        .map(Some)
        .map_err(|e| error("El icono de la aplicación no es válido", e))
}
pub fn por_omision() -> image::DynamicImage {
    image::load_from_memory(include_bytes!("../../../marca/iconos/128x128@2x.png")).expect("el icono de VisualCarf es un PNG")
}

pub fn personalizar(exe: &Path, proyecto: &Value) -> io::Result<()> {
    let bytes = std::fs::read(exe)?;
    let mut imagen = Image::parse(bytes).map_err(|e| error("El motor de Windows no es válido", e))?;
    let mut recursos = imagen.resource_directory().cloned().unwrap_or_default();

    // El instalador no trae icono: sin uno propio, lleva el de VisualCarf, como la aplicación.
    let sin_icono = recursos.get_main_icon().ok().flatten().is_none();
    if let Some(dibujo) = icono(proyecto)?.or_else(|| sin_icono.then(por_omision)) {
        recursos.remove_main_icon().map_err(|e| error("No se pudo cambiar el icono", e))?;
        recursos.set_main_icon(&dibujo).map_err(|e| error("No se pudo cambiar el icono", e))?;
    }

    let mut ficha = recursos
        .get_version_info()
        .map_err(|e| error("No se pudo leer la ficha del motor", e))?
        .unwrap_or_default();
    for tabla in &mut ficha.strings {
        for (clave, valor) in [
            ("ProductName", &proyecto["nombre"]),
            ("FileDescription", &proyecto["nombre"]),
            ("ProductVersion", &proyecto["version"]),
            ("FileVersion", &proyecto["version"]),
        ] {
            if let Some(v) = valor.as_str() {
                tabla.strings.insert(clave.into(), v.into());
            }
        }
    }
    if !ficha.strings.is_empty() {
        recursos.set_version_info(&ficha).map_err(|e| error("No se pudo escribir la ficha", e))?;
    }
    imagen.set_resource_directory(recursos).map_err(|e| error("No se pudo cambiar el ejecutable", e))?;
    std::fs::write(exe, imagen.data())
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    /// Usa el motor de Windows ya compilado; sin él no hay ejecutable que cambiar.
    #[test]
    fn cambia_icono_y_nombre() {
        let motor = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../salida/motores/windows-x64/sqlite/vcarf-motor.exe");
        if !motor.exists() {
            eprintln!("Sin probar: falta compilar los motores de Windows.");
            return;
        }
        let mut png = std::io::Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(256, 256, image::Rgba([200, 30, 30, 255])))
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        let icono = format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(png.into_inner()));
        let destino = std::env::temp_dir().join(format!("vcarf-icono-{}.exe", std::process::id()));
        let proyecto = json!({"nombre": "Años", "version": "2.1.0", "icono": icono});
        crate::empaquetar(&motor, &proyecto, &destino).unwrap();
        assert_eq!(crate::leer(&destino).unwrap().unwrap(), proyecto);
        let bytes = std::fs::read(&destino).unwrap();
        std::fs::remove_file(&destino).unwrap();
        let imagen = Image::parse(bytes).unwrap();
        let recursos = imagen.resource_directory().unwrap();
        assert!(recursos.get_main_icon().unwrap().is_some());
        let ficha = recursos.get_version_info().unwrap().unwrap();
        assert!(ficha.strings.iter().all(|t| t.strings["ProductName"] == "Años" && t.strings["FileVersion"] == "2.1.0"));
        assert!(!ficha.strings.is_empty());
    }
}
