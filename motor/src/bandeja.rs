//! Icono junto al reloj, con un menú para volver a la aplicación o salir.

use crate::Aplicacion;
use crate::ventanas::{PRINCIPAL, imagen};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State};

/// Al cerrar la ventana principal, la aplicación se queda en el icono.
#[derive(Default)]
pub struct Bandeja(AtomicBool);

/// En Linux el icono necesita una biblioteca que no traen todos los escritorios; sin ella, crearlo cerraría el programa.
#[cfg(target_os = "linux")]
fn se_puede() -> bool {
    ["libayatana-appindicator3.so.1", "libappindicator3.so.1"].iter().any(|n| unsafe { libloading::Library::new(n) }.is_ok())
}
#[cfg(not(target_os = "linux"))]
fn se_puede() -> bool {
    true
}

fn volver(app: &AppHandle) {
    if let Some(v) = app.get_webview_window(PRINCIPAL) {
        let _ = v.show();
        let _ = v.unminimize();
        let _ = v.set_focus();
    }
}

pub fn poner(app: &AppHandle) -> tauri::Result<()> {
    let p = &app.state::<Aplicacion>().proyecto;
    if p["bandeja"].is_null() || !se_puede() {
        return Ok(());
    }
    let nombre = p["nombre"].as_str().unwrap_or("Aplicación");
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "volver", format!("Abrir {nombre}").replace('&', "&&"), true, None::<&str>)?,
            &MenuItem::with_id(app, "salir", "Salir", true, None::<&str>)?,
        ],
    )?;
    let Some(icono) = imagen(&p["icono"]).or_else(|| app.default_window_icon().cloned().map(|i| i.to_owned())) else { return Ok(()) };
    TrayIconBuilder::with_id("bandeja")
        .icon(icono)
        .tooltip(nombre)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| {
            volver(app);
            // Si hay algo sin guardar, la ventana lo pregunta antes de salir.
            if e.id() == "salir" {
                let _ = app.emit_to(PRINCIPAL, "bandeja-salir", ());
            }
        })
        .on_tray_icon_event(|i, e| {
            if matches!(e, TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }) {
                volver(i.app_handle());
            }
        })
        .build(app)?;
    app.state::<Bandeja>().0.store(p["bandeja"] == "cerrar", Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn bandeja_oculta(b: State<'_, Bandeja>) -> bool {
    b.0.load(Ordering::Relaxed)
}
