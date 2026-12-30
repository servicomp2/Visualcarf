//! Actualizaciones del IDE: busca, descarga, comprueba la firma e instala.
//!
//! Solo funciona en el programa instalado. Al buscar no se envía ningún dato del proyecto ni de la persona.

use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::utils::config::BundleType;
use tauri::utils::platform::bundle_type;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Versión descargada y comprobada, a la espera de que la persona quiera instalarla.
#[derive(Default)]
pub struct Descargada(Mutex<Option<(Update, Vec<u8>)>>);

fn configurada(app: &AppHandle) -> bool {
    let hay_direccion = app.config().plugins.0.get("updater").and_then(|u| u["endpoints"].as_array()).is_some_and(|e| !e.is_empty());
    hay_direccion && matches!(bundle_type(), Some(BundleType::Deb | BundleType::Nsis))
}

/// Existe si la persona desactivó la búsqueda automática.
fn marca_manual(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_config_dir().map_err(|e| e.to_string())?.join("actualizar-a-mano"))
}

#[tauri::command]
pub fn actualizacion_estado(app: AppHandle) -> Value {
    json!({
        "autor": env!("CARGO_PKG_AUTHORS"),
        "repositorio": env!("CARGO_PKG_REPOSITORY"),
        "version": app.package_info().version.to_string(),
        "configurada": configurada(&app),
        "automatica": !marca_manual(&app).is_ok_and(|r| r.exists()),
    })
}

#[tauri::command]
pub fn actualizacion_automatica(app: AppHandle, activa: bool) -> Result<(), String> {
    let marca = marca_manual(&app)?;
    let r = if activa {
        std::fs::remove_file(&marca).or_else(|e| if e.kind() == std::io::ErrorKind::NotFound { Ok(()) } else { Err(e) })
    } else {
        std::fs::create_dir_all(marca.parent().unwrap()).and_then(|_| std::fs::write(&marca, ""))
    };
    r.map_err(|e| format!("No se pudo guardar la preferencia: {e}"))
}

/// Busca una versión más nueva y la deja descargada. Devuelve `null` si ya se tiene la última.
#[tauri::command]
pub async fn actualizacion_buscar(app: AppHandle, lista: State<'_, Descargada>) -> Result<Option<Value>, String> {
    if !configurada(&app) {
        return Err("Esta copia de VisualCarf no se actualiza sola.".into());
    }
    let buscador = app.updater_builder().timeout(Duration::from_secs(30)).build().map_err(|e| e.to_string())?;
    let encontrada = buscador.check().await.map_err(|e| format!("No se pudo buscar actualizaciones: {e}"))?;
    let Some(mut nueva) = encontrada else { return Ok(None) };
    let ficha = json!({ "version": nueva.version, "notas": nueva.body });
    let ya = lista.0.lock().unwrap().as_ref().is_some_and(|(u, _)| u.version == nueva.version);
    if !ya {
        nueva.timeout = Some(Duration::from_secs(30 * 60));
        let paquete = nueva
            .download(|_, _| {}, || {})
            .await
            .map_err(|e| format!("No se pudo descargar la versión {}: {e}", nueva.version))?;
        *lista.0.lock().unwrap() = Some((nueva, paquete));
    }
    Ok(Some(ficha))
}

/// Instala la versión descargada y vuelve a abrir el IDE.
#[tauri::command]
pub async fn actualizacion_instalar(app: AppHandle, lista: State<'_, Descargada>) -> Result<(), String> {
    let (nueva, paquete) = lista.0.lock().unwrap().clone().ok_or("No hay ninguna actualización descargada.")?;
    // El instalador espera a que alguien responda: no puede ocupar los hilos de las demás órdenes.
    tauri::async_runtime::spawn_blocking(move || instalar(&nueva, &paquete)).await.map_err(|e| e.to_string())??;
    app.restart()
}

/// En Windows cierra el IDE, y el instalador vuelve a abrirlo.
#[cfg(not(target_os = "linux"))]
fn instalar(nueva: &Update, paquete: &[u8]) -> Result<(), String> {
    nueva.install(paquete).map_err(|e| format!("No se pudo instalar la actualización: {e}"))
}

/// Con `apt-get`, para que también instale lo que la versión nueva necesite. La contraseña la pide el sistema.
#[cfg(target_os = "linux")]
fn instalar(nueva: &Update, paquete: &[u8]) -> Result<(), String> {
    let fallo = |e: &dyn std::fmt::Display| format!("No se pudo instalar la actualización: {e}");
    nueva.verify(paquete).map_err(|e| fallo(&e))?;
    let carpeta = tempfile::tempdir().map_err(|e| fallo(&e))?;
    let deb = carpeta.path().join("visualcarf.deb");
    std::fs::write(&deb, paquete).map_err(|e| fallo(&e))?;
    let r = std::process::Command::new("pkexec")
        .args(["apt-get", "install", "-y"])
        .arg(&deb)
        .output()
        .map_err(|e| fallo(&e))?;
    match r.status.code() {
        Some(0) => Ok(()),
        Some(126 | 127) => Err("No se instaló la actualización: falta el permiso de administrador.".into()),
        _ => Err(fallo(&String::from_utf8_lossy(&r.stderr).trim())),
    }
}
