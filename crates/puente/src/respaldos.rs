//! Copia de seguridad y restauración, con los cuadros de archivo del sistema.

use crate::informes::sin_preguntar;
use crate::{Abierta, R, msj};
use std::path::PathBuf;
use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use vcarf_datos::respaldo::{self, Resumen};

const EXTENSION: &str = "vcrespaldo";
const TIPO: &str = "Copia de seguridad";

/// Pregunta dónde guardar la copia y la crea. Devuelve la ruta, o nada si se cancela.
#[tauri::command]
pub async fn respaldo_crear(app: AppHandle, ventana: WebviewWindow, a: State<'_, Abierta>, nombre: String) -> R<Option<String>> {
    let archivo = format!("{nombre}.{EXTENSION}");
    let ruta = match sin_preguntar(&archivo) {
        Some(r) => r,
        None => {
            let cuadro = app.dialog().file().set_parent(&ventana).set_title("Guardar la copia de seguridad");
            let Some(e) = cuadro.set_file_name(&archivo).add_filter(TIPO, &[EXTENSION]).blocking_save_file() else { return Ok(None) };
            let mut r = e.into_path().map_err(|e| e.to_string())?;
            if r.extension().is_none() {
                r.set_extension(EXTENSION);
            }
            r
        }
    };
    let (datos, _) = respaldo::crear(&a.base().await?).await.map_err(msj)?;
    // Primero aparte: si falta espacio, no se pierde la copia anterior del mismo nombre.
    let temporal = ruta.with_extension("vcarf-tmp");
    std::fs::write(&temporal, datos)
        .and_then(|_| std::fs::rename(&temporal, &ruta))
        .map_err(|e| format!("No se pudo guardar la copia: {e}"))?;
    Ok(Some(ruta.to_string_lossy().into_owned()))
}

/// Elige una copia y devuelve su ruta. Se restaura aparte, después de confirmarlo.
#[tauri::command]
pub async fn respaldo_elegir(app: AppHandle, ventana: WebviewWindow) -> R<Option<String>> {
    if let Some(c) = sin_preguntar("") {
        let una = std::fs::read_dir(c).ok().and_then(|l| l.flatten().map(|e| e.path()).find(|r| r.extension().is_some_and(|e| e == EXTENSION)));
        return Ok(una.map(|r| r.to_string_lossy().into_owned()));
    }
    let cuadro = app.dialog().file().set_parent(&ventana).set_title("Elegir la copia de seguridad");
    let Some(e) = cuadro.add_filter(TIPO, &[EXTENSION]).blocking_pick_file() else { return Ok(None) };
    Ok(Some(e.into_path().map_err(|e| e.to_string())?.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn respaldo_restaurar(a: State<'_, Abierta>, ruta: PathBuf) -> R<Resumen> {
    if ruta.extension().is_none_or(|e| e != EXTENSION) {
        return Err("El archivo no es una copia de seguridad.".into());
    }
    let datos = std::fs::read(&ruta).map_err(|e| format!("No se pudo leer la copia: {e}"))?;
    respaldo::restaurar(&a.base().await?, &datos).await.map_err(msj)
}

/// Ruta de un archivo elegido por la persona. `tipos`: extensiones admitidas; sin ellas, todas.
#[tauri::command]
pub async fn archivo_elegir(app: AppHandle, ventana: WebviewWindow, tipos: Vec<String>, carpeta: bool) -> R<Option<String>> {
    if let Some(r) = sin_preguntar("elegido.txt") {
        return Ok(Some(r.to_string_lossy().into_owned()));
    }
    let mut cuadro = app.dialog().file().set_parent(&ventana);
    if !tipos.is_empty() {
        let t: Vec<&str> = tipos.iter().map(String::as_str).collect();
        cuadro = cuadro.add_filter("Archivos admitidos", &t);
    }
    let elegido = if carpeta { cuadro.blocking_pick_folder() } else { cuadro.blocking_pick_file() };
    let Some(e) = elegido else { return Ok(None) };
    Ok(Some(e.into_path().map_err(|e| e.to_string())?.to_string_lossy().into_owned()))
}
