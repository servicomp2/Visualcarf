//! Motor de VisualCarf: ejecuta el proyecto que lleva dentro del propio ejecutable.
//! El IDE lo usa también para probar: `vcarf-motor --proyecto archivo.vcarf [--programa código.json] [--depurar]`.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use tauri::{Manager, State};
use vcarf_datos::consultas::Guardada;
use vcarf_datos::{Base, Conexion, Tabla};
use vcarf_puente::Abierta;

mod bandeja;
mod depurar;
mod notificaciones;
mod sesion;
mod ventanas;

struct Aplicacion {
    proyecto: Value,
    /// Carpeta de los archivos de la aplicación (base SQLite, conexión recordada).
    carpeta: PathBuf,
    webview: PathBuf,
}

fn cargar() -> Result<(Value, Option<PathBuf>), String> {
    let argumentos: Vec<_> = std::env::args_os().collect();
    if argumentos.len() >= 3 && argumentos[1] == "--proyecto" {
        let ruta = PathBuf::from(&argumentos[2]);
        let texto = std::fs::read(&ruta).map_err(|e| format!("No se pudo abrir el proyecto: {e}"))?;
        let mut proyecto: Value = serde_json::from_slice(&texto).map_err(|e| format!("El proyecto está dañado: {e}"))?;
        // El proyecto guarda el código escrito; el IDE lo da ya traducido en otro archivo.
        if let Some(i) = argumentos.iter().position(|a| a == "--programa") {
            let programa = argumentos.get(i + 1).ok_or("Falta el archivo del código.")?;
            let texto = std::fs::read(programa).map_err(|e| format!("No se pudo abrir el código: {e}"))?;
            proyecto["programa"] = serde_json::from_slice(&texto).map_err(|e| format!("El código está dañado: {e}"))?;
        }
        return Ok((proyecto, ruta.parent().map(Path::to_path_buf)));
    }
    let propio = std::env::current_exe().map_err(|e| e.to_string())?;
    match vcarf_proyecto::leer(&propio).map_err(|e| e.to_string())? {
        Some(p) => Ok((p, None)),
        None => Err("Este ejecutable no contiene ninguna aplicación. Genérala desde VisualCarf.".into()),
    }
}

/// El identificador forma parte de una ruta: solo se admiten caracteres seguros.
fn identificador(proyecto: &Value) -> Result<String, String> {
    let id = proyecto["id"].as_str().unwrap_or("");
    let valido = !id.is_empty() && id.len() <= 80 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if valido { Ok(id.to_string()) } else { Err("El proyecto no tiene un identificador válido.".into()) }
}

fn archivo_conexion(carpeta: &Path) -> PathBuf {
    carpeta.join("conexion.json")
}

fn guardar_privado(ruta: &Path, contenido: &[u8]) -> std::io::Result<()> {
    let mut opciones = std::fs::File::options();
    opciones.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opciones.mode(0o600);
    }
    std::io::Write::write_all(&mut opciones.open(ruta)?, contenido)
}

#[tauri::command]
fn app_proyecto(app: State<'_, Aplicacion>) -> Value {
    app.proyecto.clone()
}

/// Conexión que se propone al usuario: la recordada o la del proyecto.
fn propuesta(app: &Aplicacion) -> (Value, bool) {
    let del_proyecto = app.proyecto["conexion"].clone();
    let recordada = std::fs::read(archivo_conexion(&app.carpeta))
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .filter(|v| v["motor"] == del_proyecto["motor"]);
    match recordada {
        Some(v) => (v, true),
        None => (del_proyecto, false),
    }
}

/// Conecta sin preguntar si es posible. Si no, devuelve los datos que faltan por pedir.
#[tauri::command]
async fn app_iniciar(app: State<'_, Aplicacion>, abierta: State<'_, Abierta>) -> Result<Value, String> {
    let (conexion, recordada) = propuesta(&app);
    if conexion.is_null() {
        return Ok(json!({ "estado": "sin_datos" }));
    }
    if conexion["motor"] == "sqlite" || recordada {
        match conectar(&app, &abierta, conexion.clone()).await {
            Ok(()) => return Ok(json!({ "estado": "conectado" })),
            Err(e) if conexion["motor"] == "sqlite" => return Err(e),
            Err(e) => {
                let mut visible = conexion;
                visible["contrasena"] = json!("");
                return Ok(json!({ "estado": "pedir", "conexion": visible, "error": e }));
            }
        }
    }
    Ok(json!({ "estado": "pedir", "conexion": conexion }))
}

#[tauri::command]
async fn app_conectar(
    app: State<'_, Aplicacion>,
    abierta: State<'_, Abierta>,
    conexion: Value,
    recordar: bool,
) -> Result<(), String> {
    conectar(&app, &abierta, conexion.clone()).await?;
    if recordar {
        guardar_privado(&archivo_conexion(&app.carpeta), &serde_json::to_vec(&conexion).unwrap())
            .map_err(|e| format!("Conectado, pero no se pudo recordar la conexión: {e}"))?;
    }
    Ok(())
}

async fn conectar(app: &Aplicacion, abierta: &Abierta, conexion: Value) -> Result<(), String> {
    let mut conexion: Conexion =
        serde_json::from_value(conexion).map_err(|e| format!("La conexión del proyecto no es válida: {e}"))?;
    let local = if let Conexion::Sqlite { archivo } = &mut conexion {
        // `join` respeta las rutas absolutas.
        *archivo = app.carpeta.join(&*archivo).to_string_lossy().into_owned();
        true
    } else {
        false
    };
    let base = abierta.abrir(&conexion).await?;
    if local {
        crear_tablas(&base, &app.proyecto).await?;
    }
    // Las consultas son parte de la aplicación: se crean en cualquier base, también en la de un servidor.
    if let Some(c) = app.proyecto.get("consultas") {
        let consultas: Vec<Guardada> = serde_json::from_value(c.clone()).map_err(|e| format!("Las consultas del proyecto no son válidas: {e}"))?;
        base.poner_consultas(&consultas, false).await.map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// La primera vez, la base local está vacía: se crean las tablas del proyecto que falten.
async fn crear_tablas(base: &Base, proyecto: &Value) -> Result<(), String> {
    let Some(esquema) = proyecto.get("esquema") else { return Ok(()) };
    let mut faltan: Vec<Tabla> =
        serde_json::from_value(esquema.clone()).map_err(|e| format!("Las tablas del proyecto no son válidas: {e}"))?;
    let mut hay: Vec<String> =
        base.esquema().await.map_err(|e| e.to_string())?.into_iter().map(|t| t.nombre).collect();
    faltan.retain(|t| !t.vista && !hay.contains(&t.nombre));
    // Primero las tablas de las que dependen otras.
    while !faltan.is_empty() {
        let lista = faltan.iter().position(|t| {
            t.columnas.iter().filter_map(|c| c.referencia.as_ref()).all(|r| *r == t.nombre || hay.contains(r))
        });
        let Some(i) = lista else {
            return Err("Hay tablas que se relacionan entre sí en círculo y no se pueden crear.".into());
        };
        let t = faltan.remove(i);
        base.crear_tabla(&t).await.map_err(|e| format!("No se pudo crear la tabla «{}»: {e}", t.nombre))?;
        hay.push(t.nombre);
    }
    Ok(())
}

fn main() {
    let (proyecto, carpeta, fallo) = match cargar() {
        Ok((p, c)) => (p, c, None),
        Err(e) => (Value::Null, None, Some(e)),
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Abierta::default())
        .manage(ventanas::Abiertas::default())
        .manage(sesion::Sesion::default())
        .manage(sesion::Globales::default())
        .manage(bandeja::Bandeja::default())
        .manage(depurar::Depurador::default())
        .invoke_handler(tauri::generate_handler![
            app_proyecto,
            app_iniciar,
            app_conectar,
            notificaciones::app_notificar,
            sesion::app_variables,
            sesion::app_variable_poner,
            sesion::sesion_estado,
            sesion::sesion_crear_primero,
            sesion::sesion_entrar,
            sesion::sesion_salir,
            sesion::sesion_cambiar_clave,
            sesion::usuarios_listar,
            sesion::usuarios_guardar,
            sesion::usuarios_eliminar,
            bandeja::bandeja_oculta,
            depurar::depurar_estado,
            depurar::depurar_esperar,
            depurar::depurar_anotar,
            ventanas::ventana_inicial,
            ventanas::ventana_abrir,
            ventanas::ventana_informe,
            ventanas::ventana_ajustar,
            ventanas::app_salir,
            vcarf_puente::ordenes::datos_esquema,
            vcarf_puente::ordenes::datos_listar,
            vcarf_puente::ordenes::datos_resumir,
            vcarf_puente::ordenes::datos_obtener,
            vcarf_puente::ordenes::datos_vecino,
            vcarf_puente::ordenes::datos_insertar,
            vcarf_puente::ordenes::datos_actualizar,
            vcarf_puente::ordenes::datos_eliminar,
            vcarf_puente::ordenes::datos_calcular,
            vcarf_puente::ordenes::datos_hacer,
            vcarf_puente::ordenes::datos_iniciar,
            vcarf_puente::ordenes::datos_terminar,
            vcarf_puente::respaldos::respaldo_crear,
            vcarf_puente::respaldos::respaldo_elegir,
            vcarf_puente::respaldos::respaldo_restaurar,
            vcarf_puente::respaldos::archivo_elegir,
            vcarf_puente::informes::informe_guardar,
            vcarf_puente::informes::informe_imprimir,
        ])
        .setup(move |app| {
            let mut proyecto = proyecto;
            let id = match (fallo, identificador(&proyecto)) {
                (Some(e), _) | (None, Err(e)) => {
                    proyecto = json!({ "fallo": e });
                    "sin-proyecto".to_string()
                }
                (None, Ok(id)) => id,
            };
            let datos = app.path().data_dir()?.join("visualcarf-apps").join(&id);
            std::fs::create_dir_all(&datos)?;
            app.state::<sesion::Globales>().reiniciar(&proyecto);
            app.state::<Abierta>().bloquear(sesion::con_usuarios(&proyecto));
            // Solo con un proyecto abierto desde el IDE: una aplicación generada no enseña sus datos por la salida.
            if carpeta.is_some() && std::env::args().any(|a| a == "--depurar") {
                depurar::empezar(app.handle());
            }
            app.manage(Aplicacion {
                proyecto,
                carpeta: carpeta.unwrap_or_else(|| datos.clone()),
                webview: datos.join("webview"),
            });
            ventanas::principal(app.handle())?;
            // Sin icono, la aplicación funciona igual.
            if let Err(e) = bandeja::poner(app.handle()) {
                eprintln!("No se pudo poner el icono junto al reloj: {e}");
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar la aplicación");
}
