use crate::{Abierta, R, msj};
use serde_json::Value;
use tauri::State;
use vcarf_datos::{Columna, Fila, Filtro, Pagina, Resumen, Tabla};

#[tauri::command]
pub async fn datos_esquema(a: State<'_, Abierta>) -> R<Vec<Tabla>> {
    a.base().await?.esquema().await.map_err(msj)
}

#[tauri::command]
pub async fn datos_listar(a: State<'_, Abierta>, tabla: String, filtro: Filtro) -> R<Pagina> {
    a.base().await?.listar(&tabla, &filtro).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_resumir(a: State<'_, Abierta>, tabla: String, resumen: Resumen) -> R<Vec<Fila>> {
    a.base().await?.resumir(&tabla, &resumen).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_obtener(a: State<'_, Abierta>, tabla: String, clave: Value) -> R<Option<Fila>> {
    a.base().await?.obtener(&tabla, &clave).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_vecino(a: State<'_, Abierta>, tabla: String, clave: Value, siguiente: bool) -> R<Option<Fila>> {
    a.base().await?.vecino(&tabla, &clave, siguiente).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_insertar(a: State<'_, Abierta>, tabla: String, valores: Fila) -> R<Fila> {
    a.base().await?.insertar(&tabla, &valores).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_actualizar(a: State<'_, Abierta>, tabla: String, clave: Value, valores: Fila) -> R<Fila> {
    a.base().await?.actualizar(&tabla, &clave, &valores).await.map_err(msj)
}

#[tauri::command]
pub async fn datos_eliminar(a: State<'_, Abierta>, tabla: String, clave: Value) -> R<()> {
    a.base().await?.eliminar(&tabla, &clave).await.map_err(msj)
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
