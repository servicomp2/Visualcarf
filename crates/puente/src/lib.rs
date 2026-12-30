//! Órdenes de datos que la interfaz invoca, comunes al IDE y al motor de aplicaciones.

use tokio::sync::RwLock;
use vcarf_datos::{Base, Conexion};

pub mod informes;
pub mod ordenes;

#[derive(Default)]
pub struct Abierta(RwLock<Option<Base>>);

type R<T> = Result<T, String>;

fn msj(e: vcarf_datos::Error) -> String {
    e.to_string()
}

impl Abierta {
    pub async fn abrir(&self, conexion: &Conexion) -> R<Base> {
        let nueva = Base::conectar(conexion).await.map_err(msj)?;
        if let Some(anterior) = self.0.write().await.replace(nueva.clone()) {
            anterior.cerrar().await;
        }
        Ok(nueva)
    }

    pub async fn cerrar(&self) {
        if let Some(base) = self.0.write().await.take() {
            base.cerrar().await;
        }
    }

    pub async fn base(&self) -> R<Base> {
        self.0.read().await.clone().ok_or_else(|| "No hay conexión con la base de datos.".to_string())
    }
}
