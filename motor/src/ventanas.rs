//! Ventanas de la aplicación: cada formulario se abre con la medida, el borde, el icono y
//! el título que se eligieron al diseñarlo.

use crate::Aplicacion;
use crate::sesion::{self, Sesion, puede_ver};
use base64::Engine;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};
use tauri::image::Image;
use tauri::{AppHandle, LogicalSize, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

/// GTK da al menos 200 píxeles a las ventanas no redimensionables. En Linux, una ventana
/// fija es la que tiene iguales el mínimo y el máximo, que el escritorio trata igual.
const FIJA_POR_LIMITES: bool = cfg!(target_os = "linux");
pub const PRINCIPAL: &str = "principal";
/// Altos de las barras y ancho de la navegación, los mismos que usa la interfaz.
const MEDIDAS: &str = include_str!("../../web/src/nucleo/medidas.json");

/// Formulario y registro con los que se abrió cada ventana secundaria.
#[derive(Default)]
pub struct Abiertas {
    datos: Mutex<HashMap<String, Value>>,
    serie: AtomicU32,
}

struct Ventana {
    titulo: String,
    ancho: f64,
    alto: f64,
    minimo: (f64, f64),
    redimensionable: bool,
    minimizar: bool,
    maximizar: bool,
    maximizada: bool,
    con_borde: bool,
    encima: bool,
    modal: bool,
    icono: Option<Image<'static>>,
}

fn formulario<'a>(p: &'a Value, id: &str) -> Option<&'a Value> {
    p["formularios"].as_array()?.iter().find(|f| f["id"] == id)
}

/// Tipos de los controles a la vista, también los que hereda de otros formularios.
fn tipos<'a>(p: &'a Value, f: &'a Value) -> Vec<&'a str> {
    let (mut l, mut vistos, mut actual) = (vec![], vec![], Some(f));
    while let Some(f) = actual.filter(|f| !vistos.contains(&f["id"])) {
        vistos.push(f["id"].clone());
        l.extend(f["controles"].as_array().into_iter().flatten().filter(|c| c["visible"] != false).filter_map(|c| c["tipo"].as_str()));
        actual = f["base"].as_str().and_then(|id| formulario(p, id));
    }
    l
}

fn del_menu(p: &Value) -> Vec<&Value> {
    p["formularios"].as_array().map(|l| l.iter().filter(|f| f["enMenu"] == true).collect()).unwrap_or_default()
}

fn inicial(p: &Value) -> Option<&Value> {
    formulario(p, p["inicio"].as_str().unwrap_or(""))
        .or_else(|| del_menu(p).first().copied())
        .or_else(|| p["formularios"].get(0))
}

pub fn imagen(datos: &Value) -> Option<Image<'static>> {
    let base = datos.as_str()?.strip_prefix("data:image/png;base64,")?;
    Image::from_bytes(&base64::engine::general_purpose::STANDARD.decode(base).ok()?).ok()
}

impl Ventana {
    fn de(p: &Value, f: &Value, principal: bool) -> Self {
        let m: Value = serde_json::from_str(MEDIDAS).expect("medidas.json");
        let v = &f["ventana"];
        let si = |k: &str, defecto: bool| v[k].as_bool().unwrap_or(defecto);
        let texto = |x: &Value| x.as_str().unwrap_or("").to_string();
        let tipos = tipos(p, f);
        let barras: f64 = ["menu", "barra_herramientas", "barra_estado"].iter().filter(|t| tipos.contains(t)).filter_map(|t| m[*t].as_f64()).sum();
        let navegacion = principal && del_menu(p).len() > 1 && p["navegacion"] != "ninguna";
        let lateral = if navegacion { m["navegacion"].as_f64().unwrap_or(0.0) } else { 0.0 };
        let (ancho, alto) = (f["ancho"].as_f64().unwrap_or(800.0) + lateral, f["alto"].as_f64().unwrap_or(560.0) + barras);
        let (nombre, titulo) = (texto(&p["nombre"]), texto(&f["titulo"]));
        Self {
            titulo: match v["rotulo"].as_str() {
                Some("aplicacion") => nombre,
                Some("ambos") => format!("{titulo} - {nombre}"),
                _ if titulo.is_empty() => nombre,
                _ => titulo,
            },
            ancho,
            alto,
            minimo: (
                v["anchoMinimo"].as_f64().map_or(160.0, |n| n + lateral).min(ancho),
                v["altoMinimo"].as_f64().map_or(120.0, |n| n + barras).min(alto),
            ),
            redimensionable: v["borde"].as_str().unwrap_or("redimensionable") == "redimensionable",
            minimizar: si("minimizar", true),
            maximizar: si("maximizar", true),
            maximizada: v["estado"] == "maximizada",
            con_borde: v["borde"] != "sin_borde",
            encima: si("siempreEncima", false),
            modal: si("modal", true),
            icono: imagen(&v["icono"]).or_else(|| imagen(&p["icono"])),
        }
    }

    /// Una ventana mayor que la pantalla se queda en lo que cabe; el contenido se desplaza.
    fn caber(mut self, app: &AppHandle) -> Self {
        if let Ok(Some(m)) = app.primary_monitor() {
            let area = m.work_area().size.to_logical::<f64>(m.scale_factor());
            self.ancho = self.ancho.min(area.width);
            self.alto = self.alto.min((area.height - 40.0).max(200.0));
            self.minimo = (self.minimo.0.min(self.ancho), self.minimo.1.min(self.alto));
        }
        self
    }

    fn minimo(&self) -> (f64, f64) {
        if FIJA_POR_LIMITES && !self.redimensionable { (self.ancho, self.alto) } else { self.minimo }
    }

    fn crear(self, app: &AppHandle, etiqueta: &str, padre: Option<&WebviewWindow>) -> tauri::Result<WebviewWindow> {
        let minimo = self.minimo();
        let mut b = WebviewWindowBuilder::new(app, etiqueta, WebviewUrl::default())
            .title(self.titulo)
            .inner_size(self.ancho, self.alto)
            .min_inner_size(minimo.0, minimo.1)
            .resizable(self.redimensionable || FIJA_POR_LIMITES)
            .minimizable(self.minimizar)
            .maximizable(self.maximizar && self.redimensionable)
            .maximized(self.maximizada)
            .decorations(self.con_borde)
            .always_on_top(self.encima)
            .center()
            .data_directory(app.state::<Aplicacion>().webview.clone());
        if FIJA_POR_LIMITES && !self.redimensionable {
            b = b.max_inner_size(self.ancho, self.alto);
        }
        if let Some(i) = self.icono {
            b = b.icon(i)?;
        }
        if let Some(p) = padre {
            b = b.parent(p)?;
        }
        b.build()
    }
}

pub fn principal(app: &AppHandle) -> tauri::Result<()> {
    let p = &app.state::<Aplicacion>().proyecto;
    let mut v = Ventana::de(p, inicial(p).unwrap_or(&Value::Null), true).caber(app);
    // Puede hacer falta pedir la conexión o el usuario, y tiene que caber.
    if sesion::con_usuarios(p) || (!p["conexion"].is_null() && p["conexion"]["motor"] != "sqlite") {
        (v.ancho, v.alto) = (v.ancho.max(460.0), v.alto.max(600.0));
        (v.redimensionable, v.con_borde) = (true, true);
    }
    let manejador = app.clone();
    v.crear(app, PRINCIPAL, None)?.on_window_event(move |e| {
        if matches!(e, WindowEvent::Destroyed) {
            manejador.exit(0);
        }
    });
    Ok(())
}

/// Qué debe mostrar una ventana secundaria. La principal recibe `null`.
#[tauri::command]
pub fn ventana_inicial(ventana: WebviewWindow, abiertas: State<'_, Abiertas>) -> Value {
    abiertas.datos.lock().unwrap().get(ventana.label()).cloned().unwrap_or(Value::Null)
}

// Asíncrona: en Windows, crear una ventana desde una orden síncrona bloquea el programa.
#[tauri::command]
pub async fn ventana_abrir(
    ventana: WebviewWindow,
    app: State<'_, Aplicacion>,
    abiertas: State<'_, Abiertas>,
    sesion: State<'_, Sesion>,
    formulario: String,
    registro: Value,
    inicio: Value,
) -> Result<(), String> {
    if !puede_ver(&app.proyecto, &sesion, "formularios", &formulario) {
        return Err("No tienes permiso para ver esta pantalla.".into());
    }
    let manejador = ventana.app_handle().clone();
    let f = self::formulario(&app.proyecto, &formulario).ok_or("El formulario ya no existe.")?;
    let v = Ventana::de(&app.proyecto, f, false).caber(&manejador);
    let datos = json!({ "formulario": formulario, "registro": registro, "inicio": inicio });
    if !v.modal {
        // Un formulario que no bloquea se abre una sola vez con el mismo contenido.
        let ya = abiertas.datos.lock().unwrap().iter().find(|(_, d)| **d == datos).map(|(e, _)| e.clone());
        if let Some(w) = ya.and_then(|e| manejador.get_webview_window(&e)) {
            let _ = w.unminimize();
            return w.set_focus().map_err(|e| e.to_string());
        }
    }
    let etiqueta = format!("formulario-{}", abiertas.serie.fetch_add(1, Ordering::Relaxed));
    abiertas.datos.lock().unwrap().insert(etiqueta.clone(), datos);
    let modal = v.modal;
    let nueva = v.crear(&manejador, &etiqueta, modal.then_some(&ventana)).map_err(|e| {
        abiertas.datos.lock().unwrap().remove(&etiqueta);
        format!("No se pudo abrir el formulario: {e}")
    })?;
    if modal {
        let _ = ventana.set_enabled(false);
    }
    nueva.on_window_event(move |e| {
        if matches!(e, WindowEvent::Destroyed) {
            manejador.state::<Abiertas>().datos.lock().unwrap().remove(&etiqueta);
            soltar(&manejador, &etiqueta);
            if modal {
                let _ = ventana.set_enabled(true);
                let _ = ventana.set_focus();
            }
        }
    });
    Ok(())
}

/// Vista previa de un informe, en su propia ventana. No bloquea la que lo abrió.
#[tauri::command]
pub async fn ventana_informe(
    ventana: WebviewWindow,
    app: State<'_, Aplicacion>,
    abiertas: State<'_, Abiertas>,
    sesion: State<'_, Sesion>,
    informe: String,
    condiciones: Value,
    modo: String,
) -> Result<(), String> {
    if !puede_ver(&app.proyecto, &sesion, "informes", &informe) {
        return Err("No tienes permiso para ver este informe.".into());
    }
    let manejador = ventana.app_handle().clone();
    let p = &app.proyecto;
    let i = p["informes"].as_array().and_then(|l| l.iter().find(|i| i["id"] == informe.as_str())).ok_or("El informe ya no existe.")?;
    let v = Ventana {
        titulo: i["titulo"].as_str().unwrap_or("Informe").to_string(),
        ancho: 980.0,
        alto: 760.0,
        minimo: (520.0, 360.0),
        redimensionable: true,
        minimizar: true,
        maximizar: true,
        maximizada: false,
        con_borde: true,
        encima: false,
        modal: false,
        icono: imagen(&p["icono"]),
    }
    .caber(&manejador);
    let etiqueta = format!("formulario-{}", abiertas.serie.fetch_add(1, Ordering::Relaxed));
    let datos = json!({ "informe": informe, "condiciones": condiciones, "modo": modo });
    abiertas.datos.lock().unwrap().insert(etiqueta.clone(), datos);
    let nueva = v.crear(&manejador, &etiqueta, None).map_err(|e| {
        abiertas.datos.lock().unwrap().remove(&etiqueta);
        format!("No se pudo abrir el informe: {e}")
    })?;
    nueva.on_window_event(move |e| {
        if matches!(e, WindowEvent::Destroyed) {
            manejador.state::<Abiertas>().datos.lock().unwrap().remove(&etiqueta);
        }
    });
    Ok(())
}

/// Deshace lo que una ventana dejó a medias en la base al cerrarse.
fn soltar(app: &AppHandle, etiqueta: &str) {
    let (app, etiqueta) = (app.clone(), etiqueta.to_string());
    tauri::async_runtime::spawn(async move { app.state::<vcarf_puente::Abierta>().soltar(&etiqueta).await });
}

/// La ventana principal toma la forma del formulario que muestra.
#[tauri::command]
pub async fn ventana_ajustar(ventana: WebviewWindow, app: State<'_, Aplicacion>, formulario: String) -> Result<(), String> {
    let f = self::formulario(&app.proyecto, &formulario).ok_or("El formulario ya no existe.")?;
    let v = Ventana::de(&app.proyecto, f, ventana.label() == PRINCIPAL).caber(ventana.app_handle());
    let poner = || -> tauri::Result<()> {
        ventana.set_title(&v.titulo)?;
        ventana.set_decorations(v.con_borde)?;
        ventana.set_always_on_top(v.encima)?;
        ventana.set_minimizable(v.minimizar)?;
        if let Some(i) = v.icono.clone() {
            ventana.set_icon(i)?;
        }
        if !ventana.is_maximized()? {
            // Una ventana fija no admite cambios de medida: se hacen antes de fijarla.
            ventana.set_resizable(true)?;
            let medida = LogicalSize::new(v.ancho, v.alto);
            let minimo = v.minimo();
            ventana.set_max_size(None::<LogicalSize<f64>>)?;
            ventana.set_min_size(Some(LogicalSize::new(minimo.0, minimo.1)))?;
            ventana.set_size(medida)?;
            if FIJA_POR_LIMITES {
                ventana.set_max_size((!v.redimensionable).then_some(medida))?;
            } else {
                ventana.set_resizable(v.redimensionable)?;
            }
            if v.maximizada {
                ventana.maximize()?;
            }
        }
        ventana.set_maximizable(v.maximizar && v.redimensionable)
    };
    poner().map_err(|e| format!("No se pudo ajustar la ventana: {e}"))
}

/// Cierra la aplicación por la ventana principal, que avisa si hay cambios sin guardar.
#[tauri::command]
pub fn app_salir(app: AppHandle) -> Result<(), String> {
    app.get_webview_window(PRINCIPAL).map_or(Ok(()), |w| w.close()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn la_ventana_toma_la_medida_del_formulario() {
        let c = |tipo: &str| json!({ "tipo": tipo, "visible": true });
        let mut p = json!({ "nombre": "Tienda", "inicio": "b", "formularios": [
            { "id": "a", "titulo": "Uno", "ancho": 400, "alto": 300, "enMenu": true, "controles": [] },
            { "id": "b", "titulo": "Dos", "ancho": 500, "alto": 200, "enMenu": false, "controles": [c("menu"), c("barra_estado")],
              "ventana": { "borde": "fija", "rotulo": "ambos", "maximizar": true } },
        ]});
        assert_eq!(inicial(&p).unwrap()["id"], "b");
        let v = Ventana::de(&p, inicial(&p).unwrap(), true);
        assert_eq!((v.ancho, v.alto, v.redimensionable, v.con_borde), (500.0, 256.0, false, true));
        assert_eq!(v.titulo, "Dos - Tienda");
        // Los proyectos antiguos no llevan «ventana».
        let v = Ventana::de(&p, formulario(&p, "a").unwrap(), true);
        assert_eq!((v.ancho, v.alto, v.redimensionable, v.titulo.as_str()), (400.0, 300.0, true, "Uno"));
        p["formularios"][1]["enMenu"] = json!(true);
        assert_eq!(Ventana::de(&p, formulario(&p, "a").unwrap(), true).ancho, 612.0);
        assert_eq!(Ventana::de(&p, formulario(&p, "a").unwrap(), false).ancho, 400.0);
    }
}
