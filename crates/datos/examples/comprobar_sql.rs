//! Hace cada orden con el mismo SQL de las aplicaciones, sobre una copia de la base, y dice cuáles fallan. Lo usan los manuales.
//! Uso: comprobar_sql base.db ordenes.json, con [{"sql": "…", "datos": 1, "hacer": true}]. Sin `hacer`, solo se comprueba.
use serde_json::Value;
use vcarf_datos::{Base, Conexion, estandar};

#[tokio::main]
async fn main() {
    let a: Vec<String> = std::env::args().collect();
    let base = Base::conectar(&Conexion::Sqlite { archivo: a[1].clone() }).await.expect("se abre la base");
    let esquema = base.esquema().await.expect("se lee el esquema");
    let ordenes: Vec<Value> = serde_json::from_str(&std::fs::read_to_string(&a[2]).expect("se leen las órdenes")).expect("es JSON");
    let mut fallos: Vec<Option<String>> = vec![];
    for o in &ordenes {
        let sql = o["sql"].as_str().unwrap_or_default();
        let r = match estandar::comprobar(sql, &esquema) {
            Ok(f) if f.datos as u64 != o["datos"].as_u64().unwrap_or(0) => Some(format!("lleva {} «?»", f.datos)),
            Ok(_) if o["hacer"] == true => base.hacer(sql, &[]).await.err().map(|e| e.to_string()),
            Ok(_) => None,
            Err(e) => Some(e.to_string()),
        };
        fallos.push(r);
    }
    println!("{}", serde_json::to_string(&fallos).expect("se escribe"));
}
