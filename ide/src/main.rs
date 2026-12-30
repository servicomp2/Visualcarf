//! VisualCarf: el IDE.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod actualizar;
mod ia;

use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use vcarf_datos::Conexion;
use vcarf_puente::Abierta;

/// Aplicación en prueba, para no dejar varias abiertas.
#[derive(Default)]
struct EnPrueba(Mutex<Option<Child>>);

fn escribir(ruta: &Path, contenido: &[u8]) -> Result<(), String> {
    // Se escribe aparte y se renombra: un corte de luz no debe dañar el proyecto.
    let temporal = ruta.with_extension("vcarf-tmp");
    std::fs::write(&temporal, contenido)
        .and_then(|_| std::fs::rename(&temporal, ruta))
        .map_err(|e| format!("No se pudo guardar «{}»: {e}", ruta.display()))
}

#[tauri::command]
async fn elegir_proyecto(app: AppHandle) -> Option<String> {
    let f = app.dialog().file().add_filter("Proyecto de VisualCarf", &["vcarf"]).blocking_pick_file()?;
    Some(f.into_path().ok()?.to_string_lossy().into_owned())
}

#[tauri::command]
async fn elegir_carpeta(app: AppHandle, titulo: String) -> Option<String> {
    let f = app.dialog().file().set_title(titulo).blocking_pick_folder()?;
    Some(f.into_path().ok()?.to_string_lossy().into_owned())
}

/// Crea la carpeta del proyecto y devuelve la ruta de su archivo.
#[tauri::command]
fn proyecto_crear(carpeta: String, archivo: String, proyecto: Value) -> Result<String, String> {
    let valido = !archivo.is_empty() && archivo.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if !valido {
        return Err("El nombre del proyecto debe tener letras o números.".into());
    }
    let destino = Path::new(&carpeta).join(&archivo);
    if destino.exists() {
        return Err(format!("Ya existe la carpeta «{}».", destino.display()));
    }
    std::fs::create_dir_all(&destino).map_err(|e| format!("No se pudo crear la carpeta: {e}"))?;
    let ruta = destino.join(format!("{archivo}.vcarf"));
    escribir(&ruta, &serde_json::to_vec_pretty(&proyecto).unwrap())?;
    Ok(ruta.to_string_lossy().into_owned())
}

#[tauri::command]
fn proyecto_abrir(ruta: String) -> Result<Value, String> {
    let texto = std::fs::read(&ruta).map_err(|e| format!("No se pudo abrir «{ruta}»: {e}"))?;
    let p: Value = serde_json::from_slice(&texto).map_err(|_| "El archivo no es un proyecto válido.".to_string())?;
    if p["formato"] != 1 {
        return Err("El proyecto es de otra versión de VisualCarf o no es válido.".into());
    }
    Ok(p)
}

#[tauri::command]
fn proyecto_guardar(ruta: String, proyecto: Value) -> Result<(), String> {
    escribir(Path::new(&ruta), &serde_json::to_vec_pretty(&proyecto).unwrap())
}

fn archivo_recientes(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("recientes.json"))
}

fn leer_recientes(app: &AppHandle) -> Vec<String> {
    archivo_recientes(app)
        .ok()
        .and_then(|r| std::fs::read(r).ok())
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

#[tauri::command]
fn recientes(app: AppHandle) -> Vec<String> {
    leer_recientes(&app).into_iter().filter(|r| Path::new(r).is_file()).collect()
}

#[tauri::command]
fn reciente_anotar(app: AppHandle, ruta: String) -> Result<(), String> {
    let mut lista = leer_recientes(&app);
    lista.retain(|r| *r != ruta);
    lista.insert(0, ruta);
    lista.truncate(8);
    escribir(&archivo_recientes(&app)?, &serde_json::to_vec(&lista).unwrap())
}

/// Conecta el diseñador. Las rutas de SQLite son relativas a la carpeta del proyecto.
#[tauri::command]
async fn conectar(a: State<'_, Abierta>, ruta: String, conexion: Value) -> Result<(), String> {
    let mut conexion: Conexion =
        serde_json::from_value(conexion).map_err(|e| format!("Los datos de conexión no son válidos: {e}"))?;
    if let Conexion::Sqlite { archivo } = &mut conexion {
        let carpeta = Path::new(&ruta).parent().unwrap_or(Path::new("."));
        *archivo = carpeta.join(&*archivo).to_string_lossy().into_owned();
    }
    a.abrir(&conexion).await.map(|_| ())
}

#[tauri::command]
async fn desconectar(a: State<'_, Abierta>) -> Result<(), String> {
    a.cerrar().await;
    Ok(())
}

fn recurso(app: &AppHandle, nombre: &str) -> Result<PathBuf, String> {
    let ruta = app.path().resource_dir().map_err(|e| e.to_string())?.join(nombre);
    if ruta.is_file() { Ok(ruta) } else { Err(format!("Falta «{nombre}» en la instalación.")) }
}

/// Abre en el sistema los enlaces de «Acerca de». La interfaz no puede pedir otras direcciones.
#[tauri::command]
fn acerca_abrir(app: AppHandle, que: String) -> Result<(), String> {
    let abridor = app.opener();
    match que.as_str() {
        "repositorio" => abridor.open_url(env!("CARGO_PKG_REPOSITORY"), None::<&str>),
        "licencia" => abridor.open_url(concat!(env!("CARGO_PKG_REPOSITORY"), "/blob/main/LICENCIAS.md"), None::<&str>),
        "terceros" => abridor.open_path(recurso(&app, "LICENCIAS-DE-TERCEROS.txt")?.to_string_lossy(), None::<&str>),
        _ => return Err("Enlace desconocido.".into()),
    }
    .map_err(|e| format!("No se pudo abrir: {e}"))
}

/// Carpeta del motor ya compilado para una plataforma y un tipo de base de datos.
fn motor(app: &AppHandle, plataforma: &str, proyecto: &Value) -> Result<PathBuf, String> {
    let variante = match proyecto["conexion"]["motor"].as_str() {
        Some("postgres") => "postgres",
        Some("mariadb") => "mariadb",
        Some("sqlite") | None => "sqlite",
        Some(otro) => return Err(format!("Todavía no hay motor para «{otro}».")),
    };
    let (carpeta, programa) = match plataforma {
        "linux" => ("linux-x64", "vcarf-motor"),
        "windows" => ("windows-x64", "vcarf-motor.exe"),
        _ => return Err("Plataforma desconocida.".into()),
    };
    let relativa = Path::new("motores").join(carpeta).join(variante).join(programa);
    let mut raices = vec![];
    // En desarrollo, primero los recién compilados: Tauri deja junto al IDE una copia que envejece.
    #[cfg(debug_assertions)]
    raices.push(Path::new(env!("CARGO_MANIFEST_DIR")).join("../salida"));
    if let Ok(r) = app.path().resource_dir() {
        raices.push(r);
    }
    raices
        .iter()
        .map(|r| r.join(&relativa))
        .find(|r| r.is_file())
        .ok_or_else(|| format!("Falta el motor «{}» en la instalación.", relativa.display()))
}

#[tauri::command]
fn ejecutar(app: AppHandle, prueba: State<'_, EnPrueba>, ruta: String, proyecto: Value) -> Result<(), String> {
    let local = if cfg!(windows) { "windows" } else { "linux" };
    let motor = motor(&app, local, &proyecto)?;
    let mut actual = prueba.0.lock().unwrap();
    if let Some(mut anterior) = actual.take() {
        let _ = anterior.kill();
        let _ = anterior.wait();
    }
    let hijo = Command::new(motor)
        .arg("--proyecto")
        .arg(&ruta)
        .spawn()
        .map_err(|e| format!("No se pudo iniciar la aplicación: {e}"))?;
    *actual = Some(hijo);
    Ok(())
}

#[tauri::command]
fn prueba_activa(prueba: State<'_, EnPrueba>) -> bool {
    let mut actual = prueba.0.lock().unwrap();
    let viva = actual.as_mut().is_some_and(|h| matches!(h.try_wait(), Ok(None)));
    if !viva {
        *actual = None;
    }
    viva
}

#[tauri::command]
fn prueba_detener(prueba: State<'_, EnPrueba>) {
    if let Some(mut h) = prueba.0.lock().unwrap().take() {
        let _ = h.kill();
        let _ = h.wait();
    }
}

/// Genera la aplicación en una subcarpeta de `carpeta` y devuelve dónde quedó y cuánto pesa.
#[tauri::command]
async fn exportar(
    app: AppHandle,
    carpeta: String,
    archivo: String,
    plataforma: String,
    proyecto: Value,
) -> Result<Value, String> {
    if archivo.is_empty() || !archivo.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("El nombre del ejecutable no es válido.".into());
    }
    let motor = motor(&app, &plataforma, &proyecto)?;
    let destino = Path::new(&carpeta).join(format!("{archivo}-{plataforma}"));
    std::fs::create_dir_all(&destino).map_err(|e| format!("No se pudo crear la carpeta: {e}"))?;
    let windows = plataforma == "windows";
    let ejecutable = destino.join(if windows { format!("{archivo}.exe") } else { archivo });
    let mut bytes = vcarf_proyecto::empaquetar(&motor, &proyecto, &ejecutable)
        .map_err(|e| format!("No se pudo generar el ejecutable: {e}"))?;
    if windows {
        let dll = "WebView2Loader.dll";
        bytes += std::fs::copy(motor.with_file_name(dll), destino.join(dll))
            .map_err(|e| format!("No se pudo copiar {dll}: {e}"))?;
    }
    // Las licencias de los componentes obligan a repartirlas con la aplicación.
    std::fs::copy(recurso(&app, "terceros-motor.txt")?, destino.join("LICENCIAS-DE-TERCEROS.txt"))
        .map_err(|e| format!("No se pudieron copiar las licencias: {e}"))?;
    Ok(json!({ "ejecutable": ejecutable.to_string_lossy(), "bytes": bytes }))
}

fn main() {
    let argumentos: Vec<_> = std::env::args_os().collect();
    if argumentos.len() == 3 && argumentos[1] == "--mcp" {
        return ia::mcp::servir(Path::new(&argumentos[2]));
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(actualizar::Descargada::default())
        .manage(Abierta::default())
        .manage(EnPrueba::default())
        .manage(ia::Claves::default())
        .invoke_handler(tauri::generate_handler![
            elegir_proyecto,
            elegir_carpeta,
            proyecto_crear,
            proyecto_abrir,
            proyecto_guardar,
            recientes,
            reciente_anotar,
            conectar,
            desconectar,
            ejecutar,
            prueba_activa,
            prueba_detener,
            exportar,
            acerca_abrir,
            actualizar::actualizacion_estado,
            actualizar::actualizacion_automatica,
            actualizar::actualizacion_buscar,
            actualizar::actualizacion_instalar,
            ia::ia_estado,
            ia::ia_guardar_clave,
            ia::ia_borrar_clave,
            ia::ia_pedir,
            ia::mcp::mcp_publicar,
            ia::mcp::mcp_responder,
            ia::mcp::mcp_cerrar,
            ia::mcp::mcp_ordenes,
            vcarf_puente::ordenes::datos_esquema,
            vcarf_puente::ordenes::datos_listar,
            vcarf_puente::ordenes::datos_resumir,
            vcarf_puente::ordenes::datos_obtener,
            vcarf_puente::ordenes::datos_vecino,
            vcarf_puente::ordenes::datos_insertar,
            vcarf_puente::ordenes::datos_actualizar,
            vcarf_puente::ordenes::datos_eliminar,
            vcarf_puente::informes::informe_guardar,
            vcarf_puente::informes::informe_imprimir,
            vcarf_puente::ordenes::tabla_crear,
            vcarf_puente::ordenes::tabla_eliminar,
            vcarf_puente::ordenes::columna_agregar,
            vcarf_puente::ordenes::columna_renombrar,
            vcarf_puente::ordenes::columna_eliminar,
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar VisualCarf");
}
