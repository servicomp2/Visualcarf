//! Convierte las páginas ya compuestas en un PDF y reúne las partes de los archivos de Excel y Word.

mod letras;
mod paquete;
mod pdf;

pub use paquete::{Parte, empaquetar};
pub use pdf::{Documento, Imagen, Pagina, Trazo, a_pdf};

fn de_base64(s: &str) -> Result<Vec<u8>, String> {
    use base64::Engine;
    base64::engine::general_purpose::STANDARD.decode(s).map_err(|_| "Una imagen del informe está dañada.".into())
}
