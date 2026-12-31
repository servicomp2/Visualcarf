fn main() {
    println!("cargo:rerun-if-changed=instalador.rc");
    println!("cargo:rerun-if-changed=instalador.manifest");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        embed_resource::compile("instalador.rc", embed_resource::NONE).manifest_required().expect("no se pudo crear la ficha del instalador");
    }
}
