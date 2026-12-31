//! Guardar e imprimir los informes. La interfaz los trae ya compuestos.

use crate::R;
use serde::Deserialize;
use std::path::PathBuf;
use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use vcarf_informes::{Documento, Parte, a_pdf, empaquetar};

#[derive(Deserialize)]
#[serde(tag = "que", rename_all = "lowercase")]
pub enum Contenido {
    Texto { texto: String },
    Paquete { partes: Vec<Parte> },
    Pdf { documento: Documento },
}

/// Solo en las compilaciones de prueba: el cuadro del sistema no se puede manejar desde ellas.
pub(crate) fn sin_preguntar(nombre: &str) -> Option<PathBuf> {
    if !cfg!(debug_assertions) {
        return None;
    }
    std::env::var_os("VCARF_GUARDAR_EN").map(|c| PathBuf::from(c).join(nombre))
}

/// Pregunta dónde y lo guarda. Devuelve la ruta, o nada si se cancela.
#[tauri::command]
pub async fn informe_guardar(
    app: AppHandle,
    ventana: WebviewWindow,
    nombre: String,
    formato: String,
    descripcion: String,
    contenido: Contenido,
) -> R<Option<String>> {
    let archivo = format!("{nombre}.{formato}");
    let ruta = match sin_preguntar(&archivo) {
        Some(r) => r,
        None => {
            let elegida = app
                .dialog()
                .file()
                .set_parent(&ventana)
                .set_title("Guardar el informe")
                .set_file_name(&archivo)
                .add_filter(&descripcion, &[&formato])
                .blocking_save_file();
            let Some(e) = elegida else { return Ok(None) };
            let mut r = e.into_path().map_err(|e| e.to_string())?;
            // Algunos escritorios no añaden la extensión.
            if r.extension().is_none() {
                r.set_extension(&formato);
            }
            r
        }
    };
    let datos = match contenido {
        Contenido::Texto { texto } => texto.into_bytes(),
        Contenido::Paquete { partes } => empaquetar(&partes)?,
        Contenido::Pdf { documento } => a_pdf(&documento)?,
    };
    std::fs::write(&ruta, datos).map_err(|e| format!("No se pudo guardar el informe: {e}"))?;
    Ok(Some(ruta.to_string_lossy().into_owned()))
}

/// Abre el cuadro de impresión del sistema con lo que la página prepara para imprimir. Las medidas, en 1/96 de pulgada.
#[tauri::command]
pub async fn informe_imprimir(ventana: WebviewWindow, ancho: f64, alto: f64) -> R<()> {
    #[cfg(target_os = "linux")]
    let r = {
        let (avisar, fin) = tokio::sync::oneshot::channel();
        ventana.with_webview(move |w| linux::imprimir(&w.inner(), ancho, alto, avisar)).map_err(|e| e.to_string())?;
        fin.await.unwrap_or(Ok(()))
    };
    // WebView2 toma la hoja de la propia página.
    #[cfg(not(target_os = "linux"))]
    let r = {
        let _ = (ancho, alto);
        ventana.print()
    };
    r.map_err(|e| format!("No se pudo imprimir: {e}"))
}

#[cfg(target_os = "linux")]
mod linux {
    use gtk::{PageOrientation, PageSetup, PaperSize, PrintSettings, Unit, prelude::*};
    use std::{cell::RefCell, rc::Rc};
    use tokio::sync::oneshot::Sender;
    use webkit2gtk::{PrintOperation, PrintOperationExt, PrintOperationResponse, WebView};

    /// Las hojas habituales por su nombre, para que la impresora las reconozca.
    fn hoja(ancho: f64, alto: f64) -> PaperSize {
        const CONOCIDAS: [(&str, f64, f64); 4] = [("na_letter", 215.9, 279.4), ("na_legal", 215.9, 355.6), ("iso_a4", 210.0, 297.0), ("iso_a5", 148.0, 210.0)];
        match CONOCIDAS.iter().find(|(_, a, l)| (a - ancho).abs() < 1.0 && (l - alto).abs() < 1.0) {
            Some((nombre, ..)) => PaperSize::new(Some(nombre)),
            None => PaperSize::new_custom("informe", "Informe", ancho, alto, Unit::Mm),
        }
    }

    pub fn imprimir(vista: &WebView, ancho: f64, alto: f64, avisar: Sender<Result<(), String>>) {
        let (ancho, alto) = (ancho * 25.4 / 96.0, alto * 25.4 / 96.0);
        let pagina = PageSetup::new();
        pagina.set_paper_size(&hoja(ancho.min(alto), ancho.max(alto)));
        if ancho > alto {
            pagina.set_orientation(PageOrientation::Landscape);
        }
        // Los márgenes ya están en el informe.
        pagina.set_top_margin(0.0, Unit::Mm);
        pagina.set_bottom_margin(0.0, Unit::Mm);
        pagina.set_left_margin(0.0, Unit::Mm);
        pagina.set_right_margin(0.0, Unit::Mm);
        let ajustes = PrintSettings::new();
        let trabajo = PrintOperation::new(vista);
        // Solo cuenta el primer aviso: tras un fallo también llega el de fin.
        let avisar = Rc::new(RefCell::new(Some(avisar)));
        let decir = move |r| drop(avisar.borrow_mut().take().map(|a| a.send(r)));
        let fallo = decir.clone();
        trabajo.connect_failed(move |_, e| fallo(Err(e.to_string())));
        let fin = decir.clone();
        trabajo.connect_finished(move |_| fin(Ok(())));
        trabajo.set_page_setup(&pagina);
        if let Some(r) = super::sin_preguntar("impreso.pdf") {
            ajustes.set_printer(&gtk::glib::dgettext(Some("gtk30"), "Print to File"));
            ajustes.set("output-uri", Some(&format!("file://{}", r.display())));
            ajustes.set("output-file-format", Some("pdf"));
            trabajo.set_print_settings(&ajustes);
            trabajo.print();
            return;
        }
        trabajo.set_print_settings(&ajustes);
        let marco = vista.toplevel().and_then(|w| w.downcast::<gtk::Window>().ok());
        if trabajo.run_dialog(marco.as_ref()) == PrintOperationResponse::Cancel {
            decir(Ok(()));
        }
    }
}
