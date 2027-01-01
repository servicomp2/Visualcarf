use crate::{Abierta, R, msj};
use serde_json::Value;
use tauri::{State, WebviewWindow};
use vcarf_datos::estandar::{self, Ficha, Resultante};
use vcarf_datos::{Columna, Cuenta, Fila, Filtro, Pagina, Resumen, Tabla};

#[tauri::command]
pub async fn datos_esquema(a: State<'_, Abierta>) -> R<Vec<Tabla>> {
    a.base().await?.esquema().await.map_err(msj)
}

#[tauri::command]
pub async fn datos_listar(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, filtro: Filtro) -> R<Pagina> {
    a.base_o_lote(lote).await?.listar(&tabla, &filtro).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_resumir(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, resumen: Resumen) -> R<Vec<Fila>> {
    a.base_o_lote(lote).await?.resumir(&tabla, &resumen).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_obtener(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, clave: Value) -> R<Option<Fila>> {
    a.base_o_lote(lote).await?.obtener(&tabla, &clave).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_vecino(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, clave: Value, siguiente: bool) -> R<Option<Fila>> {
    a.base_o_lote(lote).await?.vecino(&tabla, &clave, siguiente).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_insertar(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, valores: Fila) -> R<Fila> {
    a.base_o_lote(lote).await?.insertar(&tabla, &valores).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_actualizar(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, clave: Value, valores: Fila) -> R<Fila> {
    a.base_o_lote(lote).await?.actualizar(&tabla, &clave, &valores).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_eliminar(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, clave: Value) -> R<()> {
    a.base_o_lote(lote).await?.eliminar(&tabla, &clave).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_calcular(a: State<'_, Abierta>, lote: Option<u32>, tabla: String, cuenta: Cuenta) -> R<Value> {
    a.base_o_lote(lote).await?.calcular(&tabla, &cuenta).await.map_err(msj)
}

/// Una orden en SQL estándar, con un valor para cada «?».
#[tauri::command]
pub async fn datos_hacer(a: State<'_, Abierta>, lote: Option<u32>, orden: String, valores: Vec<Value>) -> R<Resultante> {
    a.base_o_lote(lote).await?.hacer(&orden, &valores).await.map_err(msj)
}

/// Comprueba órdenes sin ejecutarlas ni necesitar conexión. Cada una da su ficha o su fallo.
#[tauri::command]
pub async fn sql_comprobar(ordenes: Vec<String>, esquema: Vec<Tabla>) -> Vec<Result<Ficha, String>> {
    ordenes.iter().map(|o| estandar::comprobar(o, &esquema).map_err(msj)).collect()
}

/// Empieza una transacción. Las demás órdenes la usan si reciben su número.
#[tauri::command]
pub async fn datos_iniciar(a: State<'_, Abierta>, ventana: WebviewWindow) -> R<u32> {
    a.iniciar_lote(ventana.label()).await
}

#[tauri::command]
pub async fn datos_terminar(a: State<'_, Abierta>, lote: u32, confirmar: bool) -> R<()> {
    a.terminar_lote(lote, confirmar).await
}

// ---- Solo para el IDE: cambian la estructura ----

#[tauri::command]
pub async fn tabla_crear(a: State<'_, Abierta>, tabla: Tabla) -> R<()> {
    a.base().await?.crear_tabla(&tabla).await.map_err(msj)
}

#[tauri::command]
pub async fn tabla_eliminar(a: State<'_, Abierta>, tabla: String) -> R<()> {
    a.base().await?.eliminar_tabla(&tabla).await.map_err(msj)
}

#[tauri::command]
pub async fn columna_agregar(a: State<'_, Abierta>, tabla: String, columna: Columna) -> R<()> {
    a.base().await?.agregar_columna(&tabla, &columna).await.map_err(msj)
}

#[tauri::command]
pub async fn columna_renombrar(a: State<'_, Abierta>, tabla: String, actual: String, nuevo: String) -> R<()> {
    a.base().await?.renombrar_columna(&tabla, &actual, &nuevo).await.map_err(msj)
}

#[tauri::command]
pub async fn columna_eliminar(a: State<'_, Abierta>, tabla: String, columna: String) -> R<()> {
    a.base().await?.eliminar_columna(&tabla, &columna).await.map_err(msj)
}
