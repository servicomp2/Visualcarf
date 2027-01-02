//! Órdenes del administrador de datos. Solo existen en el IDE: las aplicaciones generadas no las llevan.

use crate::archivos::{self, Leido, Opciones};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use tokio::sync::Notify;
use vcarf_datos::consultas::{Guardada, Vistazo};
use vcarf_datos::guion::{Clase, Orden, Respuesta, separar};
use vcarf_datos::interpretar::Formato;
use vcarf_datos::mantenimiento::Informacion;
use vcarf_datos::transferir::{self, Cambios, Importacion, Importado, Interpretado};
use vcarf_datos::{AlBorrar, Columna, Filtro, Motor, Repetidos, Tabla, Tipo};
use vcarf_puente::Abierta;
use vcarf_puente::informes::sin_preguntar;

type R<T> = Result<T, String>;
type Datos<'a> = State<'a, Abierta>;

fn msj(e: vcarf_datos::Error) -> String {
    e.to_string()
}

// ---- Estructura ----

#[tauri::command]
pub async fn base_estructura(a: Datos<'_>) -> R<Vec<Tabla>> {
    a.base().await?.estructura().await.map_err(msj)
}

#[tauri::command]
pub async fn base_recuentos(a: Datos<'_>, maximo: u32) -> R<Vec<(String, i64)>> {
    a.base().await?.contar_registros(maximo).await.map_err(msj)
}

#[tauri::command]
pub async fn columna_cambiar(a: Datos<'_>, tabla: String, nombre: String, columna: Columna) -> R<()> {
    a.base().await?.cambiar_columna(&tabla, &nombre, &columna).await.map_err(msj)
}

#[tauri::command]
pub async fn columna_relacionar(a: Datos<'_>, tabla: String, columna: String, con: Option<String>, al_borrar: AlBorrar) -> R<()> {
    a.base().await?.relacionar(&tabla, &columna, con.as_deref(), al_borrar).await.map_err(msj)
}

#[tauri::command]
pub async fn indice_crear(a: Datos<'_>, tabla: String, columnas: Vec<String>, unico: bool) -> R<()> {
    a.base().await?.crear_indice(&tabla, &columnas, unico).await.map_err(msj)
}

#[tauri::command]
pub async fn indice_eliminar(a: Datos<'_>, tabla: String, nombre: String) -> R<()> {
    a.base().await?.eliminar_indice(&tabla, &nombre).await.map_err(msj)
}

#[tauri::command]
pub async fn tabla_renombrar(a: Datos<'_>, actual: String, nuevo: String) -> R<()> {
    a.base().await?.renombrar_tabla(&actual, &nuevo).await.map_err(msj)
}

#[tauri::command]
pub async fn tabla_duplicar(a: Datos<'_>, origen: String, nueva: String, con_datos: bool) -> R<()> {
    a.base().await?.duplicar_tabla(&origen, &nueva, con_datos).await.map_err(msj)
}

#[tauri::command]
pub async fn tabla_vaciar(a: Datos<'_>, tabla: String) -> R<u64> {
    a.base().await?.vaciar_tabla(&tabla).await.map_err(msj)
}

// ---- Registros ----

#[tauri::command]
pub async fn datos_aplicar(a: Datos<'_>, tabla: String, cambios: Cambios) -> R<()> {
    a.base().await?.aplicar(&tabla, &cambios).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_interpretar(a: Datos<'_>, tabla: String, columnas: Vec<String>, filas: Vec<Vec<Value>>) -> R<Interpretado> {
    a.base().await?.interpretar_filas(&tabla, &columnas, &filas, Formato::default()).await.map_err(msj)
}

// ---- Consultas ----

#[tauri::command]
pub async fn consulta_probar(a: Datos<'_>, consulta: Guardada) -> R<Vistazo> {
    a.base().await?.probar_consulta(&consulta, 200).await.map_err(msj)
}

#[tauri::command]
pub async fn consultas_poner(a: Datos<'_>, consultas: Vec<Guardada>, mandar: bool) -> R<()> {
    a.base().await?.poner_consultas(&consultas, mandar).await.map_err(msj)
}

#[tauri::command]
pub async fn consulta_quitar(a: Datos<'_>, nombre: String) -> R<()> {
    a.base().await?.eliminar_consulta(&nombre).await.map_err(msj)
}

// ---- SQL ----

/// Avisa a la orden en marcha de que se detenga.
#[derive(Default)]
pub struct Parar(Notify);

#[tauri::command]
pub async fn sql_separar(a: Datos<'_>, sql: String, comun: bool) -> R<Vec<Orden>> {
    let b = a.base().await?;
    let ordenes = separar(en_que(b.motor(), comun), &sql);
    // Lo que está mal se dice antes de pedir confirmación.
    if comun {
        b.revisar_comun(&ordenes).await.map_err(msj)?;
    }
    Ok(ordenes)
}

/// El SQL común separa sus órdenes igual en todas las bases: como SQLite.
fn en_que(motor: Motor, comun: bool) -> Motor {
    if comun { Motor::Sqlite } else { motor }
}

#[tauri::command]
pub async fn sql_hacer(a: Datos<'_>, parar: State<'_, Parar>, sql: String, comun: bool, confirmado: bool) -> R<Vec<Respuesta>> {
    let b = a.base().await?;
    let ordenes = separar(en_que(b.motor(), comun), &sql);
    if ordenes.is_empty() {
        return Err("Escribe una orden.".into());
    }
    if !confirmado && ordenes.iter().any(|o| o.clase != Clase::Lectura) {
        return Err("Esta orden cambia la base de datos y hay que confirmarla.".into());
    }
    tokio::select! {
        r = async { if comun { b.hacer_comun(&ordenes, 1000).await } else { b.hacer_guion(&ordenes, 1000).await } } => r.map_err(msj),
        // Al soltar la tarea se cierra su conexión y lo que estuviera a medias se deshace.
        _ = parar.0.notified() => Err("Detenido.".into()),
    }
}

#[tauri::command]
pub fn sql_detener(parar: State<'_, Parar>) {
    parar.0.notify_waiters();
}

// ---- Importar ----

/// El archivo que se está importando: la interfaz solo recibe una muestra.
#[derive(Default)]
pub struct Abierto(Mutex<Option<Leido>>);

#[derive(Serialize)]
pub struct Muestra {
    #[serde(flatten)]
    leido: Value,
    filas: Vec<Vec<Value>>,
    total: usize,
    tipos: Vec<Tipo>,
}

#[tauri::command]
pub async fn importar_elegir(app: AppHandle, ventana: WebviewWindow) -> R<Option<String>> {
    // En las pruebas, el que haya de los tres.
    if let Some(r) = ["importar.sql", "importar.xlsx", "importar.csv"].into_iter().filter_map(sin_preguntar).find(|r| r.exists()) {
        return Ok(Some(r.to_string_lossy().into_owned()));
    }
    let cuadro = app.dialog().file().set_parent(&ventana).set_title("Elegir el archivo que se importa");
    let cuadro = cuadro.add_filter("Datos", &["csv", "txt", "tsv", "xlsx", "xlsm", "xlsb", "xls", "ods", "sql"]);
    let Some(e) = cuadro.blocking_pick_file() else { return Ok(None) };
    Ok(Some(e.into_path().map_err(|e| e.to_string())?.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn importar_leer(abierto: State<'_, Abierto>, ruta: PathBuf, opciones: Opciones) -> R<Muestra> {
    let l = archivos::leer(&ruta, &opciones)?;
    let m = Muestra {
        leido: serde_json::to_value(&l).map_err(|e| e.to_string())?,
        filas: l.filas.iter().take(30).cloned().collect(),
        total: l.filas.len(),
        tipos: transferir::tipos(&l.filas, l.encabezados.len()),
    };
    *abierto.0.lock().unwrap() = Some(l);
    Ok(m)
}

#[derive(Deserialize)]
pub struct Encargo {
    tabla: String,
    nueva: Option<Tabla>,
    /// Columna del archivo, contando desde 0, y campo al que va.
    columnas: Vec<(usize, String)>,
    formato: Formato,
    repetidos: Repetidos,
}

#[tauri::command]
pub async fn importar_hacer(a: Datos<'_>, abierto: State<'_, Abierto>, encargo: Encargo) -> R<Importado> {
    let filas = {
        let l = abierto.0.lock().unwrap();
        let l = l.as_ref().ok_or("Abre antes el archivo.")?;
        l.filas.iter().map(|f| encargo.columnas.iter().map(|(i, _)| f.get(*i).cloned().unwrap_or_default()).collect()).collect()
    };
    let i = Importacion {
        tabla: encargo.tabla,
        nueva: encargo.nueva,
        columnas: encargo.columnas.into_iter().map(|(_, c)| c).collect(),
        filas,
        formato: encargo.formato,
        repetidos: encargo.repetidos,
    };
    a.base().await?.importar(&i).await.map_err(msj)
}

#[tauri::command]
pub fn importar_soltar(abierto: State<'_, Abierto>) {
    *abierto.0.lock().unwrap() = None;
}

fn leer_sql(motor: Motor, ruta: &Path) -> R<Vec<Orden>> {
    let datos = std::fs::read(ruta).map_err(|e| format!("No se pudo leer el archivo: {e}"))?;
    Ok(separar(motor, &archivos::texto(&datos, None).0))
}

/// Cuántas órdenes trae un archivo SQL y cuántas borran datos o estructura.
#[tauri::command]
pub async fn importar_sql_mirar(a: Datos<'_>, ruta: PathBuf) -> R<(usize, usize)> {
    let o = leer_sql(a.base().await?.motor(), &ruta)?;
    Ok((o.len(), o.iter().filter(|o| o.clase == Clase::Peligro).count()))
}

#[tauri::command]
pub async fn importar_sql(a: Datos<'_>, ruta: PathBuf) -> R<usize> {
    let b = a.base().await?;
    let o = leer_sql(b.motor(), &ruta)?;
    b.hacer_guion(&o, 0).await.map_err(msj)?;
    Ok(o.len())
}

// ---- Exportar ----

#[derive(Deserialize)]
#[serde(tag = "que", rename_all = "lowercase")]
pub enum Salida {
    Csv { tabla: String, filtro: Filtro, separador: char },
    Excel { tabla: String, filtro: Filtro },
    /// Sin tablas, toda la base.
    Sql { tablas: Vec<String>, motor: Motor, estructura: bool, registros: bool },
}

/// Pregunta dónde y lo guarda. Devuelve la ruta, o nada si se cancela.
#[tauri::command]
pub async fn exportar_datos(app: AppHandle, ventana: WebviewWindow, a: Datos<'_>, nombre: String, salida: Salida) -> R<Option<String>> {
    let (extension, tipo) = match salida {
        Salida::Csv { .. } => ("csv", "Texto separado (CSV)"),
        Salida::Excel { .. } => ("xlsx", "Hoja de cálculo de Excel"),
        Salida::Sql { .. } => ("sql", "Órdenes SQL"),
    };
    let archivo = format!("{nombre}.{extension}");
    let ruta = match sin_preguntar(&archivo) {
        Some(r) => r,
        None => {
            let cuadro = app.dialog().file().set_parent(&ventana).set_title("Exportar");
            let Some(e) = cuadro.set_file_name(&archivo).add_filter(tipo, &[extension]).blocking_save_file() else { return Ok(None) };
            let mut r = e.into_path().map_err(|e| e.to_string())?;
            if r.extension().is_none() {
                r.set_extension(extension);
            }
            r
        }
    };
    let b = a.base().await?;
    let leer = async |tabla: &str, filtro: &Filtro| -> R<_> {
        let t = b.esquema().await.map_err(msj)?.into_iter().find(|t| t.nombre == tabla).ok_or_else(|| format!("«{tabla}» no existe."))?;
        let filas = b.listar_todo(tabla, filtro).await.map_err(msj)?;
        Ok((t.columnas, filas))
    };
    let datos = match &salida {
        Salida::Csv { tabla, filtro, separador } => {
            let (c, f) = leer(tabla, filtro).await?;
            archivos::a_csv(&c, &f, if separador.is_ascii() { *separador } else { ';' })?
        }
        Salida::Excel { tabla, filtro } => {
            let (c, f) = leer(tabla, filtro).await?;
            if f.len() >= 1_048_576 {
                return Err("Excel admite 1 048 575 registros por hoja. Filtra los datos o expórtalos a CSV.".into());
            }
            archivos::a_excel(tabla, &c, &f)?
        }
        Salida::Sql { tablas, motor, estructura, registros } => b.exportar_sql(tablas, *motor, *estructura, *registros).await.map_err(msj)?.into_bytes(),
    };
    crate::escribir(&ruta, &datos)?;
    Ok(Some(ruta.to_string_lossy().into_owned()))
}

// ---- Mantenimiento ----

#[tauri::command]
pub async fn base_informacion(a: Datos<'_>) -> R<Informacion> {
    a.base().await?.informacion().await.map_err(msj)
}

#[tauri::command]
pub async fn base_comprobar(a: Datos<'_>) -> R<Vec<String>> {
    a.base().await?.comprobar().await.map_err(msj)
}

#[tauri::command]
pub async fn base_compactar(a: Datos<'_>) -> R<()> {
    a.base().await?.compactar().await.map_err(msj)
}
