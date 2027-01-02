//! Instalador de Windows de las aplicaciones creadas con VisualCarf.
//!
//! El IDE añade al final de este programa un `.tar.gz` con la aplicación, su longitud (8 bytes,
//! little endian) y una marca. Instala solo para quien lo abre, sin pedir permiso de administrador.
//! Una copia de este mismo programa queda junto a la aplicación y sirve para quitarla.
//! Enseña un asistente: carpeta, accesos directos, resumen y avance. `/S` no pregunta nada y `/D=carpeta` dice dónde.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod windows;

fn main() {
    #[cfg(windows)]
    windows::main();
    #[cfg(not(windows))]
    eprintln!("Este programa solo funciona en Windows.");
}
