//! Conexión con Claude Code y Codex por MCP: `visualcarf --mcp proyecto.vcarf`.
//!
//! La persona usa su programa de siempre, con su suscripción, y este le ofrece dos
//! herramientas: ver el proyecto y proponer cambios. Este proceso y el IDE se comunican con
//! archivos en `.visualcarf`, junto al proyecto:
//! - `contexto.json` lo escribe el IDE mientras la conexión está activada.
//! - `propuesta.json` lo escribe este proceso; el IDE la enseña y espera la decisión.
//! - `resultado.json` lo escribe el IDE con lo que decidió la persona.

use serde_json::{Value, json};
use std::io::{BufRead, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

/// Sin noticias del IDE durante este tiempo, se considera cerrado.
const VIGENCIA: Duration = Duration::from_secs(15);

fn carpeta(proyecto: &Path) -> PathBuf {
    proyecto.parent().unwrap_or(Path::new(".")).join(".visualcarf")
}

fn escribir(ruta: &Path, v: &Value) -> Result<(), String> {
    let temporal = ruta.with_extension("tmp");
    std::fs::write(&temporal, v.to_string())
        .and_then(|_| std::fs::rename(&temporal, ruta))
        .map_err(|e| format!("No se pudo escribir en la carpeta del proyecto: {e}"))
}

fn leer(ruta: &Path) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(ruta).ok()?).ok()
}

// ---- Lado del IDE ----

/// Publica el proyecto para el agente y recoge su propuesta, si hay alguna.
#[tauri::command]
pub fn mcp_publicar(ruta: String, contexto: Value) -> Result<Option<Value>, String> {
    let c = carpeta(Path::new(&ruta));
    std::fs::create_dir_all(&c).map_err(|e| format!("No se pudo preparar la conexión: {e}"))?;
    escribir(&c.join("contexto.json"), &contexto)?;
    let propuesta = c.join("propuesta.json");
    let v = leer(&propuesta);
    if v.is_some() {
        let _ = std::fs::remove_file(propuesta);
    }
    Ok(v)
}

#[tauri::command]
pub fn mcp_responder(ruta: String, id: String, resultado: String) -> Result<(), String> {
    escribir(&carpeta(Path::new(&ruta)).join("resultado.json"), &json!({ "id": id, "resultado": resultado }))
}

#[tauri::command]
pub fn mcp_cerrar(ruta: String) {
    let c = carpeta(Path::new(&ruta));
    for a in ["contexto.json", "propuesta.json", "resultado.json"] {
        let _ = std::fs::remove_file(c.join(a));
    }
    // Solo se borra si quedó vacía.
    let _ = std::fs::remove_dir(c);
}

/// Órdenes para conectar cada programa, listas para pegar en una terminal.
#[tauri::command]
pub fn mcp_ordenes(ruta: String) -> Result<Value, String> {
    let programa = std::env::current_exe().map_err(|e| e.to_string())?.to_string_lossy().into_owned();
    let comillas = |s: &str| if cfg!(windows) { format!("\"{s}\"") } else { format!("'{}'", s.replace('\'', "'\\''")) };
    let dir = Path::new(&ruta).parent().unwrap_or(Path::new(".")).to_string_lossy().into_owned();
    let servidor = format!("{} --mcp {}", comillas(&programa), comillas(&ruta));
    Ok(json!({
        "claude": format!("cd {} && claude mcp add --transport stdio visualcarf -- {servidor} && claude", comillas(&dir)),
        "codex": format!("cd {} && codex mcp add visualcarf -- {servidor} && codex", comillas(&dir)),
    }))
}

// ---- Lado del agente ----

fn contexto(c: &Path) -> Result<Value, String> {
    let ruta = c.join("contexto.json");
    let reciente = std::fs::metadata(&ruta)
        .and_then(|m| m.modified())
        .is_ok_and(|t| SystemTime::now().duration_since(t).unwrap_or_default() < VIGENCIA);
    if !reciente {
        return Err("VisualCarf no está conectado. Pide a la persona que abra este proyecto en VisualCarf y, en Asistente, elija «Claude Code».".into());
    }
    leer(&ruta).ok_or_else(|| "No se pudo leer el proyecto. Inténtalo otra vez.".into())
}

fn proponer(c: &Path, argumentos: &Value, espera: Duration) -> Result<String, String> {
    contexto(c)?;
    let plan = super::leer_plan(&argumentos.to_string())?;
    if plan["operaciones"].as_array().is_none_or(Vec::is_empty) {
        return Err("La propuesta no tiene operaciones.".into());
    }
    let id = format!("{}-{}", std::process::id(), SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_nanos());
    let resultado = c.join("resultado.json");
    let _ = std::fs::remove_file(&resultado);
    escribir(&c.join("propuesta.json"), &json!({ "id": id, "respuesta": plan["respuesta"], "operaciones": plan["operaciones"] }))?;
    let inicio = Instant::now();
    while inicio.elapsed() < espera {
        if let Some(r) = leer(&resultado).filter(|r| r["id"] == id.as_str()) {
            return Ok(r["resultado"].as_str().unwrap_or_default().to_string());
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    Ok("La persona todavía no ha decidido. La propuesta sigue abierta en VisualCarf. No la envíes otra vez.".into())
}

fn atender(c: &Path, m: &Value) -> Option<Value> {
    // Sin «id» es una notificación: no lleva respuesta.
    let id = m.get("id")?.clone();
    let resultado = match m["method"].as_str().unwrap_or_default() {
        "initialize" => json!({
            "protocolVersion": m["params"]["protocolVersion"].as_str().unwrap_or("2025-06-18"),
            "capabilities": { "tools": {} },
            "serverInfo": { "name": "visualcarf", "version": env!("CARGO_PKG_VERSION") },
            "instructions": super::INSTRUCCIONES,
        }),
        "ping" => json!({}),
        "tools/list" => json!({ "tools": [
            {
                "name": "ver_proyecto",
                "description": "Tablas, campos y formularios del proyecto abierto en VisualCarf. No incluye registros. Úsala antes de proponer cambios.",
                "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
                "annotations": { "readOnlyHint": true },
            },
            {
                "name": "proponer_cambios",
                "description": "Envía cambios a VisualCarf. La persona los revisa allí y decide. Devuelve si se aplicaron, se rechazaron o fallaron. No edites el archivo .vcarf directamente.",
                "inputSchema": super::esquema(),
            },
        ] }),
        "tools/call" => {
            let r = match m["params"]["name"].as_str().unwrap_or_default() {
                "ver_proyecto" => contexto(c).map(|v| v.to_string()),
                "proponer_cambios" => proponer(c, &m["params"]["arguments"], Duration::from_secs(50)),
                otra => Err(format!("La herramienta «{otra}» no existe.")),
            };
            let (texto, fallo) = r.map_or_else(|e| (e, true), |t| (t, false));
            json!({ "content": [{ "type": "text", "text": texto }], "isError": fallo })
        }
        _ => return Some(json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "Método no disponible" } })),
    };
    Some(json!({ "jsonrpc": "2.0", "id": id, "result": resultado }))
}

pub fn servir(proyecto: &Path) {
    let c = carpeta(proyecto);
    let mut salida = std::io::stdout().lock();
    for linea in std::io::stdin().lock().lines() {
        let Ok(linea) = linea else { break };
        if linea.trim().is_empty() {
            continue;
        }
        let respuesta = match serde_json::from_str::<Value>(&linea) {
            Ok(m) => atender(&c, &m),
            Err(_) => Some(json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "JSON no válido" } })),
        };
        if let Some(r) = respuesta
            && writeln!(salida, "{r}").and_then(|_| salida.flush()).is_err()
        {
            break;
        }
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn propuesta_de_ida_y_vuelta() {
        let dir = std::env::temp_dir().join(format!("vcarf-mcp-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let ruta = dir.join("p.vcarf").to_string_lossy().into_owned();
        let c = carpeta(Path::new(&ruta));
        let llamar = |nombre: &str, a: Value| {
            let r = atender(&c, &json!({ "id": 1, "method": "tools/call", "params": { "name": nombre, "arguments": a } })).unwrap();
            (r["result"]["content"][0]["text"].as_str().unwrap().to_string(), r["result"]["isError"].as_bool().unwrap())
        };
        assert!(llamar("ver_proyecto", json!({})).1, "sin el IDE abierto");
        assert!(mcp_publicar(ruta.clone(), json!({ "nombre": "Tienda" })).unwrap().is_none());
        assert!(llamar("ver_proyecto", json!({})).0.contains("Tienda"));
        assert!(llamar("proponer_cambios", json!({ "respuesta": "x", "operaciones": [] })).1);

        let ide = {
            let ruta = ruta.clone();
            std::thread::spawn(move || {
                for _ in 0..50 {
                    if let Some(p) = mcp_publicar(ruta.clone(), json!({})).unwrap() {
                        mcp_responder(ruta, p["id"].as_str().unwrap().into(), "Aplicado".into()).unwrap();
                        return p;
                    }
                    std::thread::sleep(Duration::from_millis(50));
                }
                panic!("no llegó la propuesta")
            })
        };
        let plan = json!({ "respuesta": "Creo la tabla", "operaciones": [{ "op": "generar_pantallas", "tabla": "t" }] });
        assert_eq!(llamar("proponer_cambios", plan), ("Aplicado".into(), false));
        assert_eq!(ide.join().unwrap()["operaciones"][0]["tabla"], "t");

        mcp_cerrar(ruta);
        assert!(!c.exists());
        assert!(atender(&c, &json!({ "method": "notifications/initialized" })).is_none());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
