//! Usuarios de la aplicación: quién ha entrado y qué puede abrir. Sin sesión, la base no responde.

use crate::Aplicacion;
use crate::ventanas::PRINCIPAL;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use vcarf_datos::usuarios::{self, ADMINISTRADOR, Ficha, Usuario};
use vcarf_puente::Abierta;

type R<T> = Result<T, String>;

#[derive(Default)]
pub struct Sesion(Mutex<Option<Usuario>>);

impl Sesion {
    pub fn usuario(&self) -> Option<Usuario> {
        self.0.lock().unwrap().clone()
    }
    fn administra(&self) -> R<Usuario> {
        self.usuario().filter(|u| u.rol == ADMINISTRADOR).ok_or_else(|| "Solo puede hacerlo quien administra la aplicación.".into())
    }
}

/// La aplicación tiene roles y, por tanto, pide usuario.
pub fn con_usuarios(p: &Value) -> bool {
    p["roles"].as_array().is_some_and(|l| !l.is_empty()) && !p["conexion"].is_null()
}

/// Un rol puede ver todo lo que no se le quite.
pub fn puede_ver(p: &Value, sesion: &Sesion, grupo: &str, id: &str) -> bool {
    if !con_usuarios(p) {
        return true;
    }
    let Some(u) = sesion.usuario() else { return false };
    if u.rol == ADMINISTRADOR {
        return true;
    }
    let Some(rol) = p["roles"].as_array().and_then(|l| l.iter().find(|r| r["id"] == u.rol.as_str())) else { return false };
    match &rol[grupo][id] {
        Value::Array(l) => l.iter().any(|v| v == "ver"),
        Value::Bool(si) => *si,
        _ => true,
    }
}

/// `ninguna`: no hacen falta usuarios. `primero`: hay que crear a quien administra. `pedir` o `abierta`.
#[tauri::command]
pub async fn sesion_estado(app: State<'_, Aplicacion>, sesion: State<'_, Sesion>, a: State<'_, Abierta>) -> R<Value> {
    if !con_usuarios(&app.proyecto) {
        return Ok(json!({ "estado": "ninguna" }));
    }
    if let Some(u) = sesion.usuario() {
        return Ok(json!({ "estado": "abierta", "usuario": u }));
    }
    let hay = usuarios::preparar(&a.base_libre().await?).await.map_err(|e| e.to_string())?;
    Ok(json!({ "estado": if hay { "pedir" } else { "primero" } }))
}

fn abrir(sesion: &Sesion, a: &Abierta, u: Usuario) -> Usuario {
    *sesion.0.lock().unwrap() = Some(u.clone());
    a.bloquear(false);
    u
}

#[tauri::command]
pub async fn sesion_crear_primero(sesion: State<'_, Sesion>, a: State<'_, Abierta>, ficha: Ficha) -> R<Usuario> {
    let b = a.base_libre().await?;
    if usuarios::preparar(&b).await.map_err(|e| e.to_string())? {
        return Err("Ya hay usuarios. Entra con el tuyo.".into());
    }
    let ficha = Ficha { id: None, rol: ADMINISTRADOR.into(), activo: true, ..ficha };
    let u = usuarios::guardar(&b, &ficha).await.map_err(|e| e.to_string())?;
    Ok(abrir(&sesion, &a, u))
}

#[tauri::command]
pub async fn sesion_entrar(sesion: State<'_, Sesion>, a: State<'_, Abierta>, usuario: String, contrasena: String) -> R<Usuario> {
    match usuarios::entrar(&a.base_libre().await?, &usuario, &contrasena).await {
        Ok(u) => Ok(abrir(&sesion, &a, u)),
        Err(e) => {
            // Probar contraseñas al azar no debe ser rápido.
            let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(Duration::from_millis(900))).await;
            Err(e.to_string())
        }
    }
}

#[tauri::command]
pub async fn sesion_salir(app: AppHandle, sesion: State<'_, Sesion>, a: State<'_, Abierta>, globales: State<'_, Globales>) -> R<()> {
    *sesion.0.lock().unwrap() = None;
    a.bloquear(true);
    globales.reiniciar(&app.state::<Aplicacion>().proyecto);
    for (etiqueta, v) in app.webview_windows() {
        if etiqueta != PRINCIPAL {
            let _ = v.destroy();
        }
    }
    app.emit_to(PRINCIPAL, "sesion-cerrada", ()).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn sesion_cambiar_clave(sesion: State<'_, Sesion>, a: State<'_, Abierta>, actual: String, nueva: String) -> R<()> {
    let u = sesion.usuario().ok_or("No hay ninguna sesión abierta.")?;
    usuarios::cambiar_contrasena(&a.base().await?, &u.usuario, &actual, &nueva).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn usuarios_listar(sesion: State<'_, Sesion>, a: State<'_, Abierta>) -> R<Vec<Usuario>> {
    sesion.administra()?;
    usuarios::listar(&a.base().await?).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn usuarios_guardar(app: State<'_, Aplicacion>, sesion: State<'_, Sesion>, a: State<'_, Abierta>, ficha: Ficha) -> R<Usuario> {
    sesion.administra()?;
    let existe = ficha.rol == ADMINISTRADOR || app.proyecto["roles"].as_array().is_some_and(|l| l.iter().any(|r| r["id"] == ficha.rol.as_str()));
    if !existe {
        return Err("Ese rol no existe en la aplicación.".into());
    }
    usuarios::guardar(&a.base().await?, &ficha).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn usuarios_eliminar(sesion: State<'_, Sesion>, a: State<'_, Abierta>, id: i64) -> R<()> {
    if sesion.administra()?.id == id {
        return Err("No puedes eliminar tu propio usuario.".into());
    }
    usuarios::eliminar(&a.base().await?, id).await.map_err(|e| e.to_string())
}

// ---- Variables de toda la aplicación ----

#[derive(Default)]
pub struct Globales(Mutex<HashMap<String, Value>>);

impl Globales {
    pub fn reiniciar(&self, p: &Value) {
        let vacia = |v: &Value| if v.as_str() == Some("") { Value::Null } else { v.clone() };
        *self.0.lock().unwrap() = p["variables"]
            .as_array()
            .map(|l| l.iter().filter_map(|v| Some((v["nombre"].as_str()?.to_string(), vacia(&v["inicial"])))).collect())
            .unwrap_or_default();
    }
}

#[tauri::command]
pub fn app_variables(g: State<'_, Globales>) -> HashMap<String, Value> {
    g.0.lock().unwrap().clone()
}

#[tauri::command]
pub fn app_variable_poner(app: AppHandle, g: State<'_, Globales>, nombre: String, valor: Value) -> R<()> {
    g.0.lock().unwrap().insert(nombre.clone(), valor.clone());
    app.emit("variable-cambiada", (nombre, valor)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn cada_rol_ve_lo_suyo() {
        let mut p = json!({ "conexion": { "motor": "sqlite" }, "roles": [{ "id": "ventas", "formularios": { "a": ["ver"], "b": [] }, "informes": { "i": false } }] });
        let s = Sesion::default();
        assert!(!puede_ver(&p, &s, "formularios", "a"));
        let u = |rol: &str| Usuario { id: 1, usuario: "x".into(), nombre: String::new(), rol: rol.into(), activo: true };
        *s.0.lock().unwrap() = Some(u("ventas"));
        let ve = |g, i| puede_ver(&p, &s, g, i);
        assert_eq!([ve("formularios", "a"), ve("formularios", "b"), ve("formularios", "nuevo"), ve("informes", "i")], [true, false, true, false]);
        *s.0.lock().unwrap() = Some(u("borrado"));
        assert!(!puede_ver(&p, &s, "formularios", "a"));
        *s.0.lock().unwrap() = Some(u("admin"));
        assert!(puede_ver(&p, &s, "formularios", "b"));
        p["roles"] = json!([]);
        assert!(puede_ver(&p, &Sesion::default(), "formularios", "b"));
    }
}
