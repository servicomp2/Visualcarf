//! Depuración desde el IDE. Se habla por la entrada y la salida del programa, con un mensaje JSON
//! por línea: no se abre ningún puerto.

use serde::Deserialize;
use serde_json::{Value, json};
use std::io::{BufRead, Write};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager, State};
use tokio::sync::{Mutex as Turno, mpsc};

/// Distingue los mensajes de cualquier otra cosa que escriban las bibliotecas.
const MARCA: &str = "@vcarf ";

#[derive(Clone, Copy, PartialEq)]
enum Modo {
    Seguir,
    /// En la siguiente acción.
    Paso,
    /// En la siguiente acción que no esté más adentro en procedimientos.
    Sobre(usize),
}

pub struct Depurador {
    activo: AtomicBool,
    modo: Mutex<Modo>,
    ordenes: Turno<mpsc::UnboundedReceiver<Orden>>,
    entrada: mpsc::UnboundedSender<Orden>,
}

#[derive(Debug, Deserialize)]
struct Orden {
    orden: String,
    #[serde(default)]
    texto: String,
}

impl Default for Depurador {
    fn default() -> Self {
        let (entrada, ordenes) = mpsc::unbounded_channel();
        Self { activo: AtomicBool::new(false), modo: Mutex::new(Modo::Seguir), ordenes: Turno::new(ordenes), entrada }
    }
}

fn decir(v: Value) {
    let mut s = std::io::stdout().lock();
    let _ = writeln!(s, "{MARCA}{v}");
    let _ = s.flush();
}

pub fn empezar(app: &AppHandle) {
    let d = app.state::<Depurador>();
    d.activo.store(true, Ordering::Relaxed);
    let (entrada, app) = (d.entrada.clone(), app.clone());
    std::thread::spawn(move || {
        for linea in std::io::stdin().lock().lines().map_while(Result::ok) {
            let Ok(o) = serde_json::from_str::<Orden>(&linea) else { continue };
            match o.orden.as_str() {
                // Vale también con la aplicación en marcha.
                "detener" => app.exit(0),
                "pausar" => *app.state::<Depurador>().modo.lock().unwrap() = Modo::Paso,
                _ => drop(entrada.send(o)),
            }
        }
        // El IDE se ha cerrado: la aplicación no debe quedarse parada.
        app.state::<Depurador>().activo.store(false, Ordering::Relaxed);
        let _ = entrada.send(Orden { orden: "seguir".into(), texto: String::new() });
    });
}

#[tauri::command]
pub fn depurar_activo(d: State<'_, Depurador>) -> bool {
    d.activo.load(Ordering::Relaxed)
}

/// Si hay que detenerse antes de una acción.
#[tauri::command]
pub fn depurar_detiene(d: State<'_, Depurador>, pausa: bool, nivel: usize) -> bool {
    d.activo.load(Ordering::Relaxed)
        && (pausa
            || match *d.modo.lock().unwrap() {
                Modo::Seguir => false,
                Modo::Paso => true,
                Modo::Sobre(n) => nivel <= n,
            })
}

/// Cuenta dónde se ha parado y espera la respuesta. Un texto que devuelve se calcula y se vuelve a llamar.
#[tauri::command]
pub async fn depurar_esperar(d: State<'_, Depurador>, estado: Value, nivel: usize) -> Result<Option<String>, String> {
    // Dos ventanas no se paran a la vez: la segunda espera su turno.
    let mut ordenes = d.ordenes.lock().await;
    if !d.activo.load(Ordering::Relaxed) {
        return Ok(None);
    }
    decir(json!({ "pausa": estado }));
    while let Some(o) = ordenes.recv().await {
        let modo = match o.orden.as_str() {
            "evaluar" => return Ok(Some(o.texto)),
            "paso" => Modo::Paso,
            "sobre" => Modo::Sobre(nivel),
            "seguir" => Modo::Seguir,
            _ => continue,
        };
        *d.modo.lock().unwrap() = modo;
        break;
    }
    decir(json!({ "sigue": true }));
    Ok(None)
}

/// Un aviso o un error para la ventana de salida del IDE.
#[tauri::command]
pub fn depurar_anotar(d: State<'_, Depurador>, nota: Value) {
    if d.activo.load(Ordering::Relaxed) {
        decir(json!({ "nota": nota }));
    }
}
