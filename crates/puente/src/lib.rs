//! Órdenes de datos que la interfaz invoca, comunes al IDE y al motor de aplicaciones.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use tokio::sync::{Mutex, RwLock};
use vcarf_datos::{Base, Conexion};

pub mod informes;
pub mod ordenes;
pub mod respaldos;

#[derive(Default)]
pub struct Abierta {
    base: RwLock<Option<Base>>,
    /// Transacciones en marcha y la ventana que empezó cada una.
    lotes: Mutex<HashMap<u32, (String, Base)>>,
    serie: AtomicU32,
    /// La aplicación tiene usuarios y nadie ha entrado todavía.
    bloqueada: AtomicBool,
}

type R<T> = Result<T, String>;

fn msj(e: vcarf_datos::Error) -> String {
    e.to_string()
}

impl Abierta {
    pub async fn abrir(&self, conexion: &Conexion) -> R<Base> {
        let nueva = Base::conectar(conexion).await.map_err(msj)?;
        if let Some(anterior) = self.base.write().await.replace(nueva.clone()) {
            anterior.cerrar().await;
        }
        Ok(nueva)
    }

    pub async fn cerrar(&self) {
        if let Some(base) = self.base.write().await.take() {
            base.cerrar().await;
        }
    }

    pub async fn base(&self) -> R<Base> {
        if self.bloqueada.load(Ordering::Relaxed) {
            return Err("Hace falta entrar con un usuario.".into());
        }
        self.base_libre().await
    }

    /// Sin comprobar la sesión: solo para abrirla.
    pub async fn base_libre(&self) -> R<Base> {
        self.base.read().await.clone().ok_or_else(|| "No hay conexión con la base de datos.".to_string())
    }

    pub fn bloquear(&self, si: bool) {
        self.bloqueada.store(si, Ordering::Relaxed);
    }

    /// La base o, si se indica, una de sus transacciones.
    pub async fn base_o_lote(&self, lote: Option<u32>) -> R<Base> {
        match lote {
            None => self.base().await,
            Some(n) => self.lotes.lock().await.get(&n).map(|(_, b)| b.clone()).ok_or_else(|| "Esta operación ya había terminado.".to_string()),
        }
    }

    pub async fn iniciar_lote(&self, ventana: &str) -> R<u32> {
        let lote = self.base().await?.iniciar().await.map_err(msj)?;
        let n = self.serie.fetch_add(1, Ordering::Relaxed);
        self.lotes.lock().await.insert(n, (ventana.to_string(), lote));
        Ok(n)
    }

    pub async fn terminar_lote(&self, n: u32, confirmar: bool) -> R<()> {
        let (_, lote) = self.lotes.lock().await.remove(&n).ok_or("Esta operación ya había terminado.")?;
        if confirmar { lote.confirmar().await } else { lote.deshacer().await }.map_err(msj)
    }

    /// Una ventana que se cierra a medias no debe dejar la base reservada.
    pub async fn soltar(&self, ventana: &str) {
        let suyos: Vec<Base> = {
            let mut l = self.lotes.lock().await;
            let n: Vec<u32> = l.iter().filter(|(_, (v, _))| v == ventana).map(|(n, _)| *n).collect();
            n.iter().filter_map(|n| l.remove(n)).map(|(_, b)| b).collect()
        };
        for b in suyos {
            let _ = b.deshacer().await;
        }
    }
}
