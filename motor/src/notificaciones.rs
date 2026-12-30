//! Notificaciones del escritorio, fuera de la ventana de la aplicación.

use crate::Aplicacion;
use tauri::State;

/// Si el escritorio no las admite, devuelve un error y la aplicación enseña el aviso en su ventana.
#[tauri::command]
pub async fn app_notificar(app: State<'_, Aplicacion>, titulo: String, texto: String) -> Result<(), String> {
    let nombre = app.proyecto["nombre"].as_str().unwrap_or("Aplicación").to_string();
    let id = app.proyecto["id"].as_str().unwrap_or("app").to_string();
    let titulo = if titulo.trim().is_empty() { nombre.clone() } else { titulo };
    // Espera la respuesta del sistema: fuera del hilo de la ventana.
    tauri::async_runtime::spawn_blocking(move || enviar(&id, &nombre, &titulo, &texto)).await.map_err(|e| e.to_string())?
}

#[cfg(target_os = "linux")]
fn enviar(_id: &str, nombre: &str, titulo: &str, texto: &str) -> Result<(), String> {
    use gio::glib::{Variant, variant::ToVariant};
    use std::collections::HashMap;
    let bus = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE).map_err(|e| e.to_string())?;
    // El cuerpo admite marcas: el texto se envía de forma que se lea tal cual.
    let cuerpo = gio::glib::markup_escape_text(texto);
    let datos = (nombre, 0u32, "", titulo, cuerpo.as_str(), Vec::<String>::new(), HashMap::<String, Variant>::new(), -1i32).to_variant();
    bus.call_sync(
        Some("org.freedesktop.Notifications"),
        "/org/freedesktop/Notifications",
        "org.freedesktop.Notifications",
        "Notify",
        Some(&datos),
        None,
        gio::DBusCallFlags::NONE,
        3000,
        gio::Cancellable::NONE,
    )
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(windows)]
fn enviar(id: &str, nombre: &str, titulo: &str, texto: &str) -> Result<(), String> {
    // Windows exige que quien notifica esté registrado; basta con la cuenta de la persona.
    let quien = format!("VisualCarf.{id}");
    windows_registry::CURRENT_USER
        .create(format!("Software\\Classes\\AppUserModelId\\{quien}"))
        .and_then(|k| k.set_string("DisplayName", nombre))
        .map_err(|e| e.to_string())?;
    tauri_winrt_notification::Toast::new(&quien).title(titulo).text1(texto).show().map_err(|e| e.to_string())
}

#[cfg(not(any(target_os = "linux", windows)))]
fn enviar(_id: &str, _nombre: &str, _titulo: &str, _texto: &str) -> Result<(), String> {
    Err("Este sistema no admite notificaciones.".into())
}
