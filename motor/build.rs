use std::fs::{File, create_dir_all};

fn main() {
    // Tauri escribe en `gen/` y de ahí lo copia. Linux y Windows se compilan a la vez: por turnos, o uno copia a medio escribir.
    println!("cargo:rerun-if-changed=build.rs");
    create_dir_all("gen").expect("no se pudo crear gen");
    let turno = File::create("gen/turno.lock").expect("no se pudo crear gen/turno.lock");
    turno.lock().expect("no se pudo esperar el turno de gen");
    tauri_build::build();
}
