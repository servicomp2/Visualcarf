use std::process::Command;
use vcarf_informes::{Documento, Imagen, Pagina, Parte, Trazo, a_pdf, empaquetar};

fn texto(x: f32, y: f32, t: &str, alineacion: &str) -> Trazo {
    Trazo::Texto {
        x, y, ancho: 300.0, texto: t.into(), tamano: 14.0, negrita: x > 50.0, cursiva: y > 150.0, subrayado: y > 150.0,
        color: "#005961".into(), alineacion: alineacion.into(),
    }
}
fn png(canales: png::ColorType, datos: &[u8]) -> Imagen {
    use base64::Engine;
    let mut b = Vec::new();
    let mut e = png::Encoder::new(&mut b, 2, 2);
    e.set_color(canales);
    e.write_header().unwrap().write_image_data(datos).unwrap();
    Imagen { base64: base64::engine::general_purpose::STANDARD.encode(b) }
}
/// Programas de Poppler e Info-ZIP. Si faltan, la prueba lo dice en lugar de darse por buena.
fn orden(programa: &str, args: &[&str]) -> String {
    let s = Command::new(programa).args(args).output().unwrap_or_else(|e| panic!("falta {programa}: {e}"));
    assert!(s.status.success(), "{programa}: {}", String::from_utf8_lossy(&s.stderr));
    String::from_utf8(s.stdout).unwrap() + &String::from_utf8(s.stderr).unwrap()
}

#[test]
fn pdf_legible_por_otro_programa() {
    let hoja = |n: usize| Pagina {
        ancho: 816.0,
        alto: 1056.0,
        trazos: vec![
            Trazo::Recuadro { x: 40.0, y: 60.0, ancho: 400.0, alto: 160.0, fondo: Some("#eef4f4".into()), borde: Some("#cc0000".into()), grosor: 2.0 },
            texto(48.0, 100.0, &format!("Página {n}: ñandú, CIGÜEÑA, 1.234,50 €"), "izquierda"),
            texto(60.0, 130.0, "Łódź y Dvořák", "derecha"),
            texto(48.0, 180.0, "漢 sale como ?", "centro"),
            Trazo::Imagen { x: 460.0, y: 60.0, ancho: 100.0, alto: 100.0, indice: 0 },
            Trazo::Imagen { x: 580.0, y: 60.0, ancho: 100.0, alto: 100.0, indice: 1 },
        ],
    };
    let rgba = [255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 255, 0, 0, 0, 0];
    let doc = Documento {
        titulo: "Ventas de año nuevo".into(),
        paginas: (1..=3).map(hoja).collect(),
        imagenes: vec![png(png::ColorType::Rgba, &rgba), png(png::ColorType::Grayscale, &[0, 80, 160, 255])],
    };
    let b = a_pdf(&doc).unwrap();
    assert!(b.len() < 40_000, "{} bytes", b.len());
    let ruta = std::path::Path::new(env!("CARGO_TARGET_TMPDIR")).join("prueba.pdf");
    std::fs::write(&ruta, b).unwrap();
    let ruta = ruta.to_str().unwrap();
    let t = orden("pdftotext", &["-layout", ruta, "-"]);
    for s in ["Página 1: ñandú, CIGÜEÑA, 1.234,50 €", "Página 3", "Łódź y Dvořák", "? sale como ?"] {
        assert!(t.contains(s), "falta «{s}» en:\n{t}");
    }
    assert!(!t.contains("Syntax"), "{t}");
    let i = orden("pdfinfo", &[ruta]);
    assert!(i.contains("Ventas de año nuevo") && i.contains("612 x 792") && !i.contains("Syntax"), "{i}");
    let f = orden("pdffonts", &[ruta]);
    // Normal, negrita, negrita ampliada y cursiva.
    assert_eq!(f.matches("VisualCarfSans").count(), 4, "{f}");
    orden("pdftoppm", &["-r", "70", "-png", "-f", "1", "-l", "1", ruta, &ruta.replace(".pdf", "")]);
}

#[test]
fn paquete_zip_valido() {
    let partes = [
        Parte { ruta: "a/ñ.xml".into(), texto: Some("<a>ñ</a>".repeat(500)), base64: None },
        Parte { ruta: "b.bin".into(), texto: None, base64: Some("AAEC".into()) },
    ];
    let ruta = std::path::Path::new(env!("CARGO_TARGET_TMPDIR")).join("prueba.zip");
    std::fs::write(&ruta, empaquetar(&partes).unwrap()).unwrap();
    assert!(orden("unzip", &["-t", ruta.to_str().unwrap()]).contains("No errors detected"));
    assert!(empaquetar(&[Parte { ruta: "x".into(), texto: None, base64: Some("*".into()) }]).is_err());
}
