use crate::letras::{Letras, nombre};
use miniz_oxide::deflate::compress_to_vec_zlib;
use pdf_writer::{Content, Filter, Finish, Name, Pdf, Rect, Ref, Str, TextStr};
use serde::Deserialize;

/// De píxeles de 1/96 de pulgada a puntos.
const PT: f32 = 0.75;

#[derive(Debug, Deserialize)]
pub struct Documento {
    pub titulo: String,
    pub paginas: Vec<Pagina>,
    /// Cada imagen se guarda una vez, aunque salga en todas las páginas.
    pub imagenes: Vec<Imagen>,
}
#[derive(Debug, Deserialize)]
pub struct Imagen {
    /// PNG o JPEG.
    pub base64: String,
}
#[derive(Debug, Deserialize)]
pub struct Pagina {
    pub ancho: f32,
    pub alto: f32,
    pub trazos: Vec<Trazo>,
}
#[derive(Debug, Deserialize)]
#[serde(tag = "que", rename_all = "lowercase")]
pub enum Trazo {
    Texto {
        x: f32,
        /// Línea base.
        y: f32,
        ancho: f32,
        texto: String,
        tamano: f32,
        negrita: bool,
        cursiva: bool,
        subrayado: bool,
        color: String,
        alineacion: String,
    },
    Recuadro {
        x: f32,
        y: f32,
        ancho: f32,
        alto: f32,
        #[serde(default)]
        fondo: Option<String>,
        #[serde(default)]
        borde: Option<String>,
        grosor: f32,
    },
    Imagen { x: f32, y: f32, ancho: f32, alto: f32, indice: usize },
}

/// «#rrggbb». Lo que no se entienda sale en negro.
fn color(s: &str) -> [f32; 3] {
    let n = s.strip_prefix('#').and_then(|h| u32::from_str_radix(h, 16).ok()).unwrap_or(0);
    [16, 8, 0].map(|d| ((n >> d) & 255) as f32 / 255.0)
}

pub fn a_pdf(doc: &Documento) -> Result<Vec<u8>, String> {
    let mut pdf = Pdf::new();
    let mut siguiente = Ref::new(1);
    let catalogo = siguiente.bump();
    let arbol = siguiente.bump();
    let ficha = siguiente.bump();
    let recursos = siguiente.bump();
    let mut letras = Letras::default();
    let ids: Vec<Ref> = doc.paginas.iter().map(|_| siguiente.bump()).collect();

    pdf.catalog(catalogo).pages(arbol);
    pdf.pages(arbol).kids(ids.iter().copied()).count(ids.len() as i32);
    pdf.document_info(ficha).title(TextStr(&doc.titulo)).producer(TextStr("VisualCarf"));

    for (p, id) in doc.paginas.iter().zip(&ids) {
        let contenido = siguiente.bump();
        let mut c = Content::new();
        for t in &p.trazos {
            dibujar(&mut c, t, p.alto, &mut letras, doc.imagenes.len());
        }
        let mut hoja = pdf.page(*id);
        hoja.parent(arbol).media_box(Rect::new(0.0, 0.0, p.ancho * PT, p.alto * PT)).contents(contenido);
        hoja.pair(Name(b"Resources"), recursos);
        hoja.finish();
        pdf.stream(contenido, &compress_to_vec_zlib(&c.finish(), 6)).filter(Filter::FlateDecode);
    }

    let hechas = letras.escribir(&mut pdf, &mut siguiente)?;
    let mut imagenes = Vec::new();
    for i in &doc.imagenes {
        imagenes.push(incrustar(&mut pdf, &mut siguiente, &crate::de_base64(&i.base64)?)?);
    }
    let mut r = pdf.indirect(recursos).start::<pdf_writer::writers::Resources>();
    let mut f = r.fonts();
    for (n, id) in hechas {
        f.pair(Name(nombre(n).as_bytes()), id);
    }
    f.finish();
    let mut x = r.x_objects();
    for (n, id) in imagenes.iter().enumerate() {
        x.pair(Name(format!("I{n}").as_bytes()), *id);
    }
    x.finish();
    r.finish();
    Ok(pdf.finish())
}

fn dibujar(c: &mut Content, t: &Trazo, alto_hoja: f32, letras: &mut Letras, imagenes: usize) {
    // En un PDF la altura se mide desde abajo.
    let sube = |y: f32| (alto_hoja - y) * PT;
    match t {
        Trazo::Recuadro { x, y, ancho, alto, fondo, borde, grosor } => {
            if let Some(f) = fondo {
                let [r, g, b] = color(f);
                c.set_fill_rgb(r, g, b).rect(x * PT, sube(y + alto), ancho * PT, alto * PT).fill_nonzero();
            }
            if let (Some(k), true) = (borde, *grosor > 0.0) {
                let [r, g, b] = color(k);
                // El borde queda por dentro de la medida, como en la pantalla.
                let m = grosor / 2.0;
                c.set_stroke_rgb(r, g, b).set_line_width(grosor * PT);
                c.rect((x + m) * PT, sube(y + alto - m), (ancho - grosor) * PT, (alto - grosor) * PT).stroke();
            }
        }
        Trazo::Imagen { x, y, ancho, alto, indice } if *indice < imagenes => {
            c.save_state().transform([ancho * PT, 0.0, 0.0, alto * PT, x * PT, sube(y + alto)]);
            c.x_object(Name(format!("I{indice}").as_bytes())).restore_state();
        }
        Trazo::Imagen { .. } => {}
        Trazo::Texto { x, y, ancho, texto, tamano, negrita, cursiva, subrayado, color: tinta, alineacion } => {
            let tiras = letras.preparar(texto, *negrita, *cursiva);
            let largo = tiras.iter().map(|t| t.ancho).sum::<f32>() * tamano / 1000.0;
            let mut px = x + match alineacion.as_str() {
                "derecha" => ancho - largo,
                "centro" => (ancho - largo) / 2.0,
                _ => 0.0,
            };
            let [r, g, b] = color(tinta);
            c.set_fill_rgb(r, g, b);
            if *subrayado {
                c.rect(px * PT, sube(y + tamano * 0.16), largo * PT, (tamano * 0.06).max(0.5) * PT).fill_nonzero();
            }
            for t in tiras {
                c.begin_text().set_font(Name(nombre(t.letra).as_bytes()), tamano * PT).next_line(px * PT, sube(*y));
                c.show(Str(&t.glifos)).end_text();
                px += t.ancho * tamano / 1000.0;
            }
        }
    }
}

fn incrustar(pdf: &mut Pdf, siguiente: &mut Ref, datos: &[u8]) -> Result<Ref, String> {
    let id = siguiente.bump();
    if datos.starts_with(&[0xFF, 0xD8]) {
        let (ancho, alto, canales) = medida_jpeg(datos).ok_or("Una imagen JPEG del informe no se puede leer.")?;
        let mut i = pdf.image_xobject(id, datos);
        i.width(ancho).height(alto).bits_per_component(8).filter(Filter::DctDecode);
        match canales {
            1 => i.color_space().device_gray(),
            // Adobe guarda los CMYK invertidos.
            4 => {
                i.color_space().device_cmyk();
                i.decode([1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0]);
            }
            _ => i.color_space().device_rgb(),
        }
        return Ok(id);
    }
    let mal = |e: png::DecodingError| format!("Una imagen del informe no se puede leer: {e}");
    let mut lector = png::Decoder::new(std::io::Cursor::new(datos));
    lector.set_transformations(png::Transformations::normalize_to_color8());
    let mut lector = lector.read_info().map_err(mal)?;
    let mut puntos = vec![0; lector.output_buffer_size().ok_or("Una imagen del informe es demasiado grande.")?];
    let info = lector.next_frame(&mut puntos).map_err(mal)?;
    puntos.truncate(info.buffer_size());
    let canales = info.color_type.samples();
    let colores = if canales >= 3 { 3 } else { 1 };
    let con_alfa = canales == 2 || canales == 4;
    let (mut liso, mut alfa) = (Vec::with_capacity(puntos.len()), Vec::new());
    for p in puntos.chunks_exact(canales) {
        liso.extend_from_slice(&p[..colores]);
        if con_alfa {
            alfa.push(p[colores]);
        }
    }
    let (ancho, alto) = (info.width as i32, info.height as i32);
    let mascara = con_alfa.then(|| siguiente.bump());
    let liso = compress_to_vec_zlib(&liso, 6);
    let mut i = pdf.image_xobject(id, &liso);
    i.width(ancho).height(alto).bits_per_component(8).filter(Filter::FlateDecode);
    if colores == 3 { i.color_space().device_rgb() } else { i.color_space().device_gray() }
    if let Some(m) = mascara {
        i.s_mask(m);
    }
    i.finish();
    if let Some(m) = mascara {
        let alfa = compress_to_vec_zlib(&alfa, 6);
        let mut i = pdf.image_xobject(m, &alfa);
        i.width(ancho).height(alto).bits_per_component(8).filter(Filter::FlateDecode);
        i.color_space().device_gray();
    }
    Ok(id)
}

/// Ancho, alto y canales, leídos de la cabecera.
fn medida_jpeg(d: &[u8]) -> Option<(i32, i32, u8)> {
    let mut i = 2;
    loop {
        while *d.get(i)? != 0xFF {
            i += 1;
        }
        while *d.get(i)? == 0xFF {
            i += 1;
        }
        let marca = d[i];
        i += 1;
        let dos = |k: usize| Some(i32::from(*d.get(k)?) << 8 | i32::from(*d.get(k + 1)?));
        match marca {
            0xC0..=0xCF if ![0xC4, 0xC8, 0xCC].contains(&marca) => return Some((dos(i + 5)?, dos(i + 3)?, *d.get(i + 7)?)),
            0x01 | 0xD0..=0xD9 => {}
            _ => i += dos(i)? as usize,
        }
    }
}
