//! Lee y escribe tablas en archivos CSV y de Excel.

use calamine::{Data, Reader, open_workbook_auto};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::Path;
use vcarf_datos::{Columna, Fila, Tipo};
use vcarf_informes::{Parte, empaquetar};

/// Lo que se puede cambiar si no se ha acertado al abrir el archivo.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Opciones {
    pub hoja: Option<String>,
    pub separador: Option<char>,
    pub codificacion: Option<String>,
    pub encabezado: Option<bool>,
}

#[derive(Debug, Default, Serialize)]
pub struct Leido {
    pub encabezados: Vec<String>,
    #[serde(skip)]
    pub filas: Vec<Vec<Value>>,
    pub hojas: Vec<String>,
    pub hoja: Option<String>,
    pub separador: Option<char>,
    pub codificacion: Option<String>,
    pub encabezado: bool,
}

pub fn es_excel(ruta: &Path) -> bool {
    ruta.extension().and_then(|e| e.to_str()).is_some_and(|e| ["xlsx", "xlsm", "xlsb", "xls", "ods"].contains(&e.to_lowercase().as_str()))
}

/// El texto y cómo estaba codificado. Lo que no es Unicode suele ser el de Windows.
pub fn texto(datos: &[u8], codificacion: Option<&str>) -> (String, String) {
    if let Some((c, n)) = encoding_rs::Encoding::for_bom(datos) {
        return (c.decode_without_bom_handling(&datos[n..]).0.into_owned(), c.name().into());
    }
    let elegida = codificacion.and_then(|c| encoding_rs::Encoding::for_label(c.as_bytes()));
    let c = elegida.unwrap_or(if std::str::from_utf8(datos).is_ok() { encoding_rs::UTF_8 } else { encoding_rs::WINDOWS_1252 });
    (c.decode_without_bom_handling(datos).0.into_owned(), c.name().into())
}

fn lineas(s: &str, separador: char, maximo: usize) -> Result<Vec<Vec<String>>, String> {
    let mut l = csv::ReaderBuilder::new().delimiter(separador as u8).has_headers(false).flexible(true).from_reader(s.as_bytes());
    l.records()
        .take(maximo)
        .map(|r| r.map(|r| r.iter().map(str::to_string).collect()).map_err(|e| format!("No se pudo leer el archivo: {e}")))
        .collect()
}

/// El que reparte las primeras líneas en más columnas y siempre en las mismas.
fn separador(s: &str) -> char {
    let nota = |c: char| {
        let l = lineas(s, c, 30).unwrap_or_default();
        let columnas = l.first().map_or(0, Vec::len);
        let iguales = l.iter().filter(|f| f.len() == columnas).count();
        if columnas < 2 { 0 } else { iguales * 1000 / l.len().max(1) * 100 + columnas.min(99) }
    };
    [';', ',', '\t', '|'].into_iter().rev().max_by_key(|c| nota(*c)).unwrap_or(';')
}

fn celda(d: &Data) -> Value {
    let fecha = |(a, m, d, h, mi, s, _): (u16, u8, u8, u8, u8, u8, u16)| {
        if (h, mi, s) == (0, 0, 0) { format!("{a:04}-{m:02}-{d:02}") } else { format!("{a:04}-{m:02}-{d:02} {h:02}:{mi:02}:{s:02}") }
    };
    match d {
        Data::Empty | Data::Error(_) => Value::Null,
        Data::Int(n) => Value::from(*n),
        // Excel guarda todos los números con decimales.
        Data::Float(n) if n.fract() == 0.0 && n.abs() < 9e15 => Value::from(*n as i64),
        Data::Float(n) => Value::from(*n),
        Data::Bool(b) => Value::from(*b),
        Data::String(s) | Data::DateTimeIso(s) | Data::DurationIso(s) => Value::from(s.as_str()),
        Data::DateTime(f) if f.is_datetime() && f.as_f64() >= 1.0 => Value::from(fecha(f.to_ymd_hms_milli())),
        // Solo una hora.
        Data::DateTime(f) => {
            let s = (f.as_f64() * 86_400.0).round() as i64;
            Value::from(format!("{:02}:{:02}:{:02}", s / 3600, s / 60 % 60, s % 60))
        }
    }
}

pub fn leer(ruta: &Path, o: &Opciones) -> Result<Leido, String> {
    let mut r = Leido::default();
    if es_excel(ruta) {
        let mut libro = open_workbook_auto(ruta).map_err(|e| format!("No se pudo abrir la hoja de cálculo: {e}"))?;
        r.hojas = libro.sheet_names().to_vec();
        let hoja = o.hoja.clone().filter(|h| r.hojas.contains(h)).or_else(|| r.hojas.first().cloned()).ok_or("El archivo no tiene hojas.")?;
        let rango = libro.worksheet_range(&hoja).map_err(|e| format!("No se pudo leer la hoja «{hoja}»: {e}"))?;
        r.filas = rango.rows().map(|f| f.iter().map(celda).collect()).collect();
        r.hoja = Some(hoja);
    } else {
        let datos = std::fs::read(ruta).map_err(|e| format!("No se pudo leer el archivo: {e}"))?;
        let (t, c) = texto(&datos, o.codificacion.as_deref());
        let s = o.separador.filter(char::is_ascii).unwrap_or_else(|| separador(&t));
        r.filas = lineas(&t, s, usize::MAX)?.into_iter().map(|f| f.into_iter().map(Value::String).collect()).collect();
        r.separador = Some(s);
        r.codificacion = Some(c);
    }
    let vacio = |v: &Value| v.is_null() || v.as_str().is_some_and(|s| s.trim().is_empty());
    r.filas.retain(|f| !f.iter().all(vacio));
    let ancho = r.filas.iter().map(Vec::len).max().unwrap_or(0);
    r.filas.iter_mut().for_each(|f| f.resize(ancho, Value::Null));
    // La primera fila son títulos si es texto y no se parece a un dato.
    let titulos = r.filas.first().is_some_and(|f| {
        f.iter().all(|v| vacio(v) || v.as_str().is_some_and(|s| !s.starts_with(|c: char| c.is_ascii_digit() || c == '-' || c == '$')))
            && f.iter().filter(|v| !vacio(v)).count() * 2 >= ancho
    });
    r.encabezado = o.encabezado.unwrap_or(titulos);
    let primera = if r.encabezado && !r.filas.is_empty() { r.filas.remove(0) } else { vec![] };
    r.encabezados = (0..ancho)
        .map(|i| match primera.get(i) {
            Some(v) if !vacio(v) => v.as_str().map_or_else(|| v.to_string(), |s| s.trim().to_string()),
            _ => format!("Columna {}", i + 1),
        })
        .collect();
    Ok(r)
}

fn llano(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Bool(b)) => if *b { "Sí" } else { "No" }.into(),
        Some(v) => v.to_string(),
    }
}

/// Con punto y coma, los decimales llevan coma, como los espera Excel en español.
pub fn a_csv(columnas: &[Columna], filas: &[Fila], separador: char) -> Result<Vec<u8>, String> {
    let mut e = csv::WriterBuilder::new().delimiter(separador as u8).terminator(csv::Terminator::CRLF).from_writer(vec![0xef, 0xbb, 0xbf]);
    let fallo = |e: csv::Error| format!("No se pudo escribir el archivo: {e}");
    e.write_record(columnas.iter().map(|c| &c.nombre)).map_err(fallo)?;
    for f in filas {
        e.write_record(columnas.iter().map(|c| {
            let s = llano(f.get(&c.nombre));
            if c.tipo == Tipo::Decimal && separador == ';' { s.replace('.', ",") } else { s }
        }))
        .map_err(fallo)?;
    }
    e.into_inner().map_err(|e| e.to_string())
}

fn xml(s: &str) -> String {
    let limpio: String = s.chars().filter(|c| !c.is_control() || matches!(c, '\n' | '\t')).take(32_767).collect();
    limpio.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// Días desde 1900, como cuenta Excel.
fn serie(s: &str) -> Option<f64> {
    let n = |a: usize, b: usize| s.get(a..b).and_then(|x| x.parse::<i64>().ok());
    let (a, m, d) = (n(0, 4)?, n(5, 7)?, n(8, 10)?);
    if a < 1901 {
        return None;
    }
    // Días desde 1970 con el año empezando en marzo.
    let (y, mes) = if m <= 2 { (a - 1, m + 9) } else { (a, m - 3) };
    let era = y.div_euclid(400);
    let del = y.rem_euclid(400);
    let dias = era * 146_097 + del * 365 + del / 4 - del / 100 + (153 * mes + 2) / 5 + d - 1 - 719_468;
    let segundos = n(11, 13).unwrap_or(0) * 3600 + n(14, 16).unwrap_or(0) * 60 + n(17, 19).unwrap_or(0);
    Some(dias as f64 + 25_569.0 + segundos as f64 / 86_400.0)
}

pub fn a_excel(nombre: &str, columnas: &[Columna], filas: &[Fila]) -> Result<Vec<u8>, String> {
    const OFFICE: &str = "http://schemas.openxmlformats.org";
    const CABECERA: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n";
    let cadena = |estilo: u8, s: &str| format!("<c s=\"{estilo}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{}</t></is></c>", xml(s));
    let mut hoja = format!("<row>{}</row>", columnas.iter().map(|c| cadena(1, &c.nombre)).collect::<String>());
    for f in filas {
        hoja.push_str("<row>");
        for c in columnas {
            let s = llano(f.get(&c.nombre));
            let numero = match c.tipo {
                // Excel solo conserva 15 cifras: los números mayores van como texto.
                Tipo::Entero | Tipo::Decimal if s.bytes().filter(u8::is_ascii_digit).count() <= 15 => s.parse::<f64>().ok().map(|_| (0, s.clone())),
                Tipo::Fecha => serie(&s).map(|n| (2, n.to_string())),
                Tipo::FechaHora => serie(&s).map(|n| (3, n.to_string())),
                _ => None,
            };
            hoja.push_str(&match numero {
                _ if s.is_empty() => "<c/>".into(),
                Some((estilo, n)) => format!("<c s=\"{estilo}\"><v>{n}</v></c>"),
                None => cadena(0, &s),
            });
        }
        hoja.push_str("</row>");
    }
    let titulo: String = nombre.chars().map(|c| if "\\/?*[]:'".contains(c) { ' ' } else { c }).take(31).collect();
    let parte = |ruta: &str, cuerpo: String| Parte { ruta: ruta.into(), texto: Some(format!("{CABECERA}{cuerpo}")), ..Parte::default() };
    let tipo = |n: &str, t: &str| format!("<Override PartName=\"/xl/{n}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.{t}+xml\"/>");
    let relaciones = |l: &[(&str, &str, &str)]| {
        let r: String = l.iter().map(|(i, t, a)| format!("<Relationship Id=\"{i}\" Type=\"{OFFICE}/officeDocument/2006/relationships/{t}\" Target=\"{a}\"/>")).collect();
        format!("<Relationships xmlns=\"{OFFICE}/package/2006/relationships\">{r}</Relationships>")
    };
    let formato = |n: u8, letra: u8| format!("<xf numFmtId=\"{n}\" fontId=\"{letra}\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\"/>");
    empaquetar(&[
        parte("[Content_Types].xml", format!("<Types xmlns=\"{OFFICE}/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/>{}{}{}</Types>", tipo("workbook", "sheet.main"), tipo("worksheets/sheet1", "worksheet"), tipo("styles", "styles"))),
        parte("_rels/.rels", relaciones(&[("rId1", "officeDocument", "xl/workbook.xml")])),
        parte("xl/workbook.xml", format!("<workbook xmlns=\"{OFFICE}/spreadsheetml/2006/main\" xmlns:r=\"{OFFICE}/officeDocument/2006/relationships\"><sheets><sheet name=\"{}\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>", xml(titulo.trim()))),
        parte("xl/_rels/workbook.xml.rels", relaciones(&[("rId1", "worksheet", "worksheets/sheet1.xml"), ("rId2", "styles", "styles.xml")])),
        parte("xl/styles.xml", format!("<styleSheet xmlns=\"{OFFICE}/spreadsheetml/2006/main\"><numFmts count=\"2\"><numFmt numFmtId=\"164\" formatCode=\"dd/mm/yyyy\"/><numFmt numFmtId=\"165\" formatCode=\"dd/mm/yyyy hh:mm:ss\"/></numFmts><fonts count=\"2\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font></fonts><fills count=\"2\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill></fills><borders count=\"1\"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs><cellXfs count=\"4\">{}{}{}{}</cellXfs></styleSheet>", formato(0, 0), formato(0, 1), formato(164, 0), formato(165, 0))),
        parte("xl/worksheets/sheet1.xml", format!("<worksheet xmlns=\"{OFFICE}/spreadsheetml/2006/main\"><sheetData>{hoja}</sheetData></worksheet>")),
    ])
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    fn c(nombre: &str, tipo: Tipo) -> Columna {
        Columna { nombre: nombre.into(), tipo, ..Columna::default() }
    }

    #[test]
    fn ida_y_vuelta() {
        let dir = tempfile::tempdir().unwrap();
        let columnas = [c("nombre", Tipo::Texto), c("precio", Tipo::Decimal), c("alta", Tipo::Fecha), c("visto", Tipo::FechaHora), c("activo", Tipo::Booleano)];
        let fila = json!({ "nombre": "Ñandú; \"A&B\"\notra", "precio": "1234.5", "alta": "2026-12-31", "visto": "2024-02-29 21:05:30", "activo": true });
        let filas = [fila.as_object().unwrap().clone(), json!({ "nombre": "Solo" }).as_object().unwrap().clone()];
        let titulos = ["nombre", "precio", "alta", "visto", "activo"];

        let x = dir.path().join("a.xlsx");
        std::fs::write(&x, a_excel("Mis/cosas", &columnas, &filas).unwrap()).unwrap();
        let l = leer(&x, &Opciones::default()).unwrap();
        assert_eq!((l.encabezados.iter().map(String::as_str).collect::<Vec<_>>(), l.hoja.as_deref()), (titulos.to_vec(), Some("Mis cosas")));
        assert_eq!(l.filas[0], [json!("Ñandú; \"A&B\"\notra"), json!(1234.5), json!("2026-12-31"), json!("2024-02-29 21:05:30"), json!("Sí")]);
        assert_eq!(l.filas[1][1], Value::Null);

        for (s, precio) in [(';', "1234,5"), (',', "1234.5")] {
            let v = dir.path().join("a.csv");
            std::fs::write(&v, a_csv(&columnas, &filas, s).unwrap()).unwrap();
            let l = leer(&v, &Opciones::default()).unwrap();
            assert_eq!((l.separador, l.encabezado, l.filas.len()), (Some(s), true, 2));
            assert_eq!((&l.filas[0][0], &l.filas[0][1]), (&json!("Ñandú; \"A&B\"\notra"), &json!(precio)));
        }
    }

    #[test]
    fn lee_lo_de_otros() {
        let dir = tempfile::tempdir().unwrap();
        let r = dir.path().join("w.txt");
        // «Peña» y «año» en la codificación de Windows, sin títulos y con tabuladores.
        std::fs::write(&r, b"1\tPe\xf1a\r\n2\ta\xf1o, 3\r\n\r\n").unwrap();
        let l = leer(&r, &Opciones::default()).unwrap();
        assert_eq!((l.separador, l.encabezado, l.codificacion.as_deref()), (Some('\t'), false, Some("windows-1252")));
        assert_eq!(l.filas, [[json!("1"), json!("Peña")], [json!("2"), json!("año, 3")]]);
        assert_eq!(l.encabezados, ["Columna 1", "Columna 2"]);
        let l = leer(&r, &Opciones { encabezado: Some(true), separador: Some(','), ..Opciones::default() }).unwrap();
        assert_eq!(l.filas.len(), 1);
    }
}
