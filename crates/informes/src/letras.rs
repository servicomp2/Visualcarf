//! IBM Plex Sans, la letra de la vista previa. Cada estilo viene en dos archivos: latín y latín ampliado.

use pdf_writer::types::{CidFontType, FontFlags, SystemInfo, UnicodeCmap};
use pdf_writer::{Filter, Finish, Name, Pdf, Rect, Ref, Str};
use std::collections::BTreeMap;
use subsetter::GlyphRemapper;
use ttf_parser::{Face, GlyphId};

macro_rules! letra {
    ($n:literal) => {
        include_bytes!(concat!("../fuentes/", $n, ".ttf.z")).as_slice()
    };
}
/// Por estilo (negrita: +2, cursiva: +4), latín y latín ampliado.
const ARCHIVOS: [&[u8]; 8] = [
    letra!("latin-400-normal"),
    letra!("latin-ext-400-normal"),
    letra!("latin-700-normal"),
    letra!("latin-ext-700-normal"),
    letra!("latin-400-italic"),
    letra!("latin-ext-400-italic"),
    letra!("latin-700-italic"),
    letra!("latin-ext-700-italic"),
];
const SISTEMA: SystemInfo = SystemInfo { registry: Str(b"Adobe"), ordering: Str(b"Identity"), supplement: 0 };

struct Letra {
    datos: Vec<u8>,
    usados: GlyphRemapper,
    /// Número del glifo en el PDF → carácter y ancho en milésimas.
    signos: BTreeMap<u16, (char, f32)>,
}

#[derive(Default)]
pub struct Letras([Option<Letra>; 8]);

/// Trozo de texto que se escribe con una misma letra.
pub struct Tira {
    pub letra: usize,
    pub glifos: Vec<u8>,
    /// En milésimas del tamaño.
    pub ancho: f32,
}

pub fn nombre(letra: usize) -> String {
    format!("L{letra}")
}

impl Letras {
    fn abrir(&mut self, n: usize) -> &mut Letra {
        self.0[n].get_or_insert_with(|| Letra {
            datos: miniz_oxide::inflate::decompress_to_vec_zlib(ARCHIVOS[n]).expect("letra incluida en el programa"),
            usados: GlyphRemapper::new(),
            signos: BTreeMap::new(),
        })
    }

    pub fn preparar(&mut self, texto: &str, negrita: bool, cursiva: bool) -> Vec<Tira> {
        let base = usize::from(negrita) * 2 + usize::from(cursiva) * 4;
        let mut tiras: Vec<Tira> = Vec::new();
        for c in texto.chars() {
            // Los espacios especiales de los formatos numéricos se escriben como uno normal.
            let c = if c.is_whitespace() || c == '\u{202f}' { ' ' } else { c };
            let (n, c) = [(base, c), (base + 1, c)]
                .into_iter()
                .find(|(n, c)| tiene(&self.abrir(*n).datos, *c))
                .unwrap_or((base, '?'));
            let l = self.abrir(n);
            let (glifo, ancho) = glifo(&l.datos, c).unwrap_or((0, 0.0));
            let nuevo = l.usados.remap(glifo);
            l.signos.insert(nuevo, (c, ancho));
            match tiras.last_mut() {
                Some(t) if t.letra == n => {
                    t.glifos.extend(nuevo.to_be_bytes());
                    t.ancho += ancho;
                }
                _ => tiras.push(Tira { letra: n, glifos: nuevo.to_be_bytes().to_vec(), ancho }),
            }
        }
        tiras
    }

    /// Incrusta solo los caracteres usados. Devuelve el objeto de cada letra.
    pub fn escribir(&self, pdf: &mut Pdf, siguiente: &mut Ref) -> Result<Vec<(usize, Ref)>, String> {
        let mut hechas = Vec::new();
        for (n, l) in self.0.iter().enumerate().filter_map(|(n, l)| l.as_ref().map(|l| (n, l))) {
            if l.signos.is_empty() {
                continue;
            }
            let [id, cid, descriptor, unicode, archivo] = std::array::from_fn(|_| siguiente.bump());
            let recortada = subsetter::subset(&l.datos, 0, &l.usados).map_err(|e| format!("No se pudo preparar la letra: {e}"))?;
            let cara = Face::parse(&l.datos, 0).map_err(|e| e.to_string())?;
            // El prefijo indica que la letra está recortada.
            let postscript = format!("VCARF{}+VisualCarfSans", (b'A' + n as u8) as char);
            let postscript = Name(postscript.as_bytes());

            pdf.type0_font(id).base_font(postscript).encoding_predefined(Name(b"Identity-H")).descendant_font(cid).to_unicode(unicode);
            let mut f = pdf.cid_font(cid);
            f.subtype(CidFontType::Type2).base_font(postscript).system_info(SISTEMA).font_descriptor(descriptor).default_width(0.0);
            f.cid_to_gid_map_predefined(Name(b"Identity"));
            let mut anchos = f.widths();
            for (g, (_, ancho)) in &l.signos {
                anchos.consecutive(*g, [*ancho]);
            }
            anchos.finish();
            f.finish();
            let caja = cara.global_bounding_box();
            let mut marcas = FontFlags::SYMBOLIC;
            if n >= 4 {
                marcas |= FontFlags::ITALIC;
            }
            pdf.font_descriptor(descriptor)
                .name(postscript)
                .flags(marcas)
                .bbox(Rect::new(caja.x_min.into(), caja.y_min.into(), caja.x_max.into(), caja.y_max.into()))
                .italic_angle(if n >= 4 { -12.0 } else { 0.0 })
                .ascent(cara.ascender().into())
                .descent(cara.descender().into())
                .cap_height(cara.capital_height().unwrap_or(698).into())
                .stem_v(if n % 4 >= 2 { 140.0 } else { 80.0 })
                .font_file2(archivo);
            let mut mapa = UnicodeCmap::new(Name(b"Custom"), SISTEMA);
            for (g, (c, _)) in &l.signos {
                mapa.pair(*g, *c);
            }
            pdf.stream(unicode, &mapa.finish());
            let comprimida = miniz_oxide::deflate::compress_to_vec_zlib(&recortada, 6);
            pdf.stream(archivo, &comprimida).filter(Filter::FlateDecode).pair(Name(b"Length1"), recortada.len() as i32);
            hechas.push((n, id));
        }
        Ok(hechas)
    }
}

fn tiene(datos: &[u8], c: char) -> bool {
    glifo(datos, c).is_some()
}
fn glifo(datos: &[u8], c: char) -> Option<(u16, f32)> {
    let cara = Face::parse(datos, 0).ok()?;
    let GlyphId(g) = cara.glyph_index(c)?;
    Some((g, f32::from(cara.glyph_hor_advance(GlyphId(g))?) * 1000.0 / f32::from(cara.units_per_em())))
}
