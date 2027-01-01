//! Entiende números, fechas y «sí o no» escritos como lo hace una persona o una hoja de cálculo.

use crate::sql::{convertir, es_fecha, es_hora};
use crate::{Columna, Motor, Tipo};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Cómo vienen escritos los valores. Lo que no se indique se deduce de la columna entera.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Formato {
    /// El decimal es la coma: 1.234,56.
    pub coma: Option<bool>,
    /// El mes va delante del día: 12/31/2026.
    pub mes_primero: Option<bool>,
}

fn texto(v: &Value) -> Option<&str> {
    v.as_str().map(str::trim).filter(|s| !s.is_empty())
}

/// Sin moneda, porcentaje ni espacios de separación.
fn solo_numero(s: &str) -> Option<String> {
    let (s, negativo) = match s.strip_prefix('(').and_then(|s| s.strip_suffix(')')) {
        Some(d) => (d, true),
        None => (s, false),
    };
    let limpio: String = s.chars().filter(|c| !c.is_whitespace() && !"$€£¥'’".contains(*c)).collect();
    let limpio = limpio.trim_start_matches('+');
    let cuerpo = limpio.strip_prefix('-').unwrap_or(limpio);
    if cuerpo.is_empty() || !cuerpo.starts_with(|c: char| c.is_ascii_digit() || c == '.' || c == ',') || !cuerpo.ends_with(|c: char| c.is_ascii_digit()) {
        return None;
    }
    let sobra = cuerpo.chars().any(|c| !(c.is_ascii_digit() || ".,eE+-".contains(c)));
    (!sobra).then(|| format!("{}{limpio}", if negativo { "-" } else { "" }))
}

/// ¿Qué separador es el decimal? Solo lo dicen los números que no admiten duda.
fn usa_coma(s: &str) -> Option<bool> {
    let n = solo_numero(s)?;
    let (c, p) = (n.rfind(','), n.rfind('.'));
    match (c, p) {
        (Some(c), Some(p)) => Some(c > p),
        (Some(c), None) => uno_solo(&n, ',', c).then_some(true).or((n.matches(',').count() > 1).then_some(false)),
        (None, Some(p)) => uno_solo(&n, '.', p).then_some(false).or((n.matches('.').count() > 1).then_some(true)),
        _ => None,
    }
}

/// Con tres cifras detrás podría separar los miles: 1,234. Con un cero delante, no: 0,125.
fn uno_solo(n: &str, separador: char, en: usize) -> bool {
    let delante = n[..en].trim_start_matches('-');
    n.matches(separador).count() == 1 && (n.len() - en - 1 != 3 || delante.is_empty() || delante.len() > 3 || delante == "0")
}

fn numero(s: &str, coma: bool) -> Option<String> {
    let n = solo_numero(s)?;
    let (decimal, miles) = if coma { (',', '.') } else { ('.', ',') };
    let entera = n.split(decimal).next()?.trim_start_matches('-');
    if n.matches(decimal).count() > 1 || n.rfind(miles) > n.find(decimal).or(Some(usize::MAX)) {
        return None;
    }
    // Los miles van de tres en tres.
    if entera.contains(miles) {
        let mut g = entera.split(miles);
        if !g.next().is_some_and(|p| (1..=3).contains(&p.len())) || !g.all(|p| p.len() == 3) {
            return None;
        }
    }
    let limpio = n.replace(miles, "").replace(decimal, ".");
    limpio.parse::<f64>().ok().filter(|n| n.is_finite())?;
    Some(limpio)
}

/// Las tres partes de una fecha y el texto que la sigue.
fn partes(s: &str) -> Option<([&str; 3], &str)> {
    let (fecha, resto) = match s.find(['T', ' ']) {
        Some(i) => (&s[..i], s[i + 1..].trim()),
        None => (s, ""),
    };
    let p: Vec<&str> = fecha.split(['/', '-', '.']).collect();
    let [a, b, c] = p[..] else { return None };
    [a, b, c].iter().all(|x| (1..=4).contains(&x.len()) && x.bytes().all(|b| b.is_ascii_digit())).then_some(([a, b, c], resto))
}

fn con_mes_primero(s: &str) -> Option<bool> {
    let ([a, b, _], _) = partes(s)?;
    if a.len() == 4 {
        return None;
    }
    let (a, b): (u32, u32) = (a.parse().ok()?, b.parse().ok()?);
    match (a > 12, b > 12) {
        (true, false) => Some(false),
        (false, true) => Some(true),
        _ => None,
    }
}

fn fecha(s: &str, mes_primero: bool) -> Option<(String, &str)> {
    let ([a, b, c], resto) = partes(s)?;
    let (anio, mes, dia) = if a.len() == 4 {
        (a.to_string(), b, c)
    } else {
        let anio = match c.len() {
            4 => c.to_string(),
            // 00-49 son de este siglo, como en Excel hasta 2049.
            2 => format!("{}{c}", if c < "50" { "20" } else { "19" }),
            _ => return None,
        };
        if mes_primero { (anio, a, b) } else { (anio, b, a) }
    };
    let f = format!("{anio}-{mes:0>2}-{dia:0>2}");
    es_fecha(&f).then_some((f, resto))
}

/// Admite 9:05, 21:05:30 y 9:05 p. m.
fn hora(s: &str) -> Option<String> {
    let limpio: String = s.to_lowercase().chars().filter(|c| !c.is_whitespace() && *c != '.').collect();
    // El punto de las fracciones de segundo se ha quitado: se corta antes.
    let fuente = if s.contains(':') && s.rfind('.').is_some_and(|i| s[i + 1..].starts_with(|c: char| c.is_ascii_digit())) {
        s[..s.rfind('.')?].to_string()
    } else {
        limpio.clone()
    };
    let fuente = fuente.trim_end_matches('z');
    let (cuerpo, suma) = match (fuente.strip_suffix("pm"), fuente.strip_suffix("am")) {
        (Some(c), _) => (c, Some(12)),
        (_, Some(c)) => (c, Some(0)),
        _ => (fuente, None),
    };
    let p: Vec<&str> = cuerpo.split(':').collect();
    let mut h: u32 = p[0].parse().ok()?;
    if let Some(mas) = suma {
        if !(1..=12).contains(&h) {
            return None;
        }
        h = h % 12 + mas;
    }
    let f = format!("{h:02}:{:0>2}:{:0>2}", p.get(1)?, p.get(2).unwrap_or(&"00"));
    (p.len() <= 3 && es_hora(&f)).then_some(f)
}

fn logico(s: &str) -> Option<bool> {
    match s.to_lowercase().as_str() {
        "1" | "-1" | "true" | "t" | "sí" | "si" | "s" | "yes" | "y" | "x" | "verdadero" | "✓" | "activo" => Some(true),
        "0" | "false" | "f" | "no" | "n" | "falso" | "inactivo" => Some(false),
        _ => None,
    }
}

/// Completa lo que no se haya indicado mirando todos los valores de la columna.
pub fn deducir_formato<'a>(f: Formato, tipo: Tipo, valores: impl Iterator<Item = &'a Value> + Clone) -> Formato {
    let primero = |que: fn(&str) -> Option<bool>| valores.clone().filter_map(texto).find_map(que);
    match tipo {
        Tipo::Entero | Tipo::Decimal => Formato { coma: f.coma.or_else(|| primero(usa_coma)), ..f },
        Tipo::Fecha | Tipo::FechaHora => Formato { mes_primero: f.mes_primero.or_else(|| primero(con_mes_primero)), ..f },
        _ => f,
    }
}

/// El valor listo para guardarse en ese campo, o qué tiene de malo.
pub fn interpretar(c: &Columna, v: &Value, f: Formato) -> Result<Value, String> {
    let Some(s) = texto(v) else { return Ok(if v.is_string() { Value::Null } else { v.clone() }).and_then(|v| comprobar(c, v)) };
    let malo = |que: &str| format!("«{}» no es {que}.", s.chars().take(40).collect::<String>());
    let r = match c.tipo {
        Tipo::Entero | Tipo::Decimal => {
            // Sin pistas, una sola coma o un solo punto es el decimal.
            let coma = f.coma.unwrap_or_else(|| s.contains(',') && !s.contains('.'));
            let n = numero(s, coma).ok_or_else(|| malo("un número"))?;
            if c.tipo == Tipo::Entero {
                let entero = match n.split_once('.') {
                    Some((e, d)) if d.bytes().all(|b| b == b'0') => e.to_string(),
                    None => n,
                    _ => return Err(malo("un número entero")),
                };
                Value::String(entero)
            } else {
                Value::String(n)
            }
        }
        Tipo::Booleano => Value::Bool(logico(s).ok_or_else(|| malo("sí o no"))?),
        Tipo::Fecha => Value::String(fecha(s, f.mes_primero.unwrap_or(false)).ok_or_else(|| malo("una fecha"))?.0),
        Tipo::FechaHora => {
            let (d, resto) = fecha(s, f.mes_primero.unwrap_or(false)).ok_or_else(|| malo("una fecha y hora"))?;
            let h = if resto.is_empty() { "00:00:00".into() } else { hora(resto).ok_or_else(|| malo("una fecha y hora"))? };
            Value::String(format!("{d} {h}"))
        }
        _ => v.clone(),
    };
    comprobar(c, r)
}

fn comprobar(c: &Columna, v: Value) -> Result<Value, String> {
    convertir(Motor::Postgres, c, &v).map_err(|e| e.to_string())?;
    if c.tipo == Tipo::Texto && v.as_str().is_some_and(|s| s.chars().count() > 255) {
        return Err("El texto pasa de 255 letras.".into());
    }
    Ok(v)
}

/// El tipo que mejor describe una columna.
pub fn deducir_tipo<'a>(valores: impl Iterator<Item = &'a Value> + Clone) -> Tipo {
    let llenos = valores.clone().filter(|v| !v.is_null() && v.as_str().is_none_or(|s| !s.trim().is_empty()));
    if llenos.clone().next().is_none() {
        return Tipo::Texto;
    }
    if llenos.clone().all(|v| v.is_boolean() || texto(v).is_some_and(|s| logico(s).is_some() && !s.bytes().all(|b| b.is_ascii_digit() || b == b'-') && s.chars().count() > 1)) {
        return Tipo::Booleano;
    }
    // Un código postal o un teléfono que empieza por cero perdería cifras como número.
    let codigo = |v: &Value| texto(v).is_some_and(|s| (s.len() > 1 && s.starts_with('0') && s.bytes().all(|b| b.is_ascii_digit())) || s.starts_with('+') || s.len() > 18);
    let con_hora = |v: &Value| texto(v).is_some_and(|s| partes(s).is_some_and(|(_, r)| !r.is_empty() && r != "00:00:00"));
    let candidatos = if llenos.clone().any(codigo) {
        vec![]
    } else if llenos.clone().any(con_hora) {
        vec![Tipo::FechaHora]
    } else {
        vec![Tipo::Entero, Tipo::Decimal, Tipo::Fecha]
    };
    for tipo in candidatos {
        let c = Columna { tipo, ..Columna::default() };
        let f = deducir_formato(Formato::default(), tipo, valores.clone());
        if llenos.clone().all(|v| interpretar(&c, v, f).is_ok()) {
            return tipo;
        }
    }
    if llenos.clone().any(|v| v.as_str().is_some_and(|s| s.chars().count() > 255 || s.contains('\n'))) { Tipo::TextoLargo } else { Tipo::Texto }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    fn columna(tipo: Tipo, valores: &[&str]) -> Vec<Result<Value, String>> {
        let v: Vec<Value> = valores.iter().map(|s| json!(s)).collect();
        let f = deducir_formato(Formato::default(), tipo, v.iter());
        v.iter().map(|v| interpretar(&Columna { tipo, ..Columna::default() }, v, f)).collect()
    }
    fn bien(tipo: Tipo, valores: &[&str], esperado: &[&str]) {
        let r: Vec<_> = columna(tipo, valores).into_iter().map(|r| r.unwrap()).collect();
        assert_eq!(r, esperado.iter().map(|s| json!(s)).collect::<Vec<_>>(), "{valores:?}");
    }

    #[test]
    fn numeros() {
        // «1.234» se aclara por el resto de la columna.
        bien(Tipo::Decimal, &["1.234", "1.234,56", "-7,5", "$ 3"], &["1234", "1234.56", "-7.5", "3"]);
        bien(Tipo::Decimal, &["1,234", "1,234.56", "(7.5)"], &["1234", "1234.56", "-7.5"]);
        bien(Tipo::Decimal, &["0,125", "1.234.567"], &["0.125", "1234567"]);
        bien(Tipo::Entero, &["1,234,567", "12.00"], &["1234567", "12"]);
        for malo in ["12a", "1,2,3", "1.23.456", "--3", "-", "12.5"] {
            assert!(columna(Tipo::Entero, &[malo])[0].is_err(), "{malo}");
        }
    }

    #[test]
    fn fechas_y_logicos() {
        bien(Tipo::Fecha, &["3/4/2026", "31/12/26", "2026-01-05"], &["2026-04-03", "2026-12-31", "2026-01-05"]);
        bien(Tipo::Fecha, &["3/4/2026", "12/31/2026"], &["2026-03-04", "2026-12-31"]);
        bien(Tipo::FechaHora, &["31/12/2026 9:05 p. m.", "2026-12-31T23:59:01.250", "1/2/2026", "1/2/2026 12:00 AM"], &["2026-12-31 21:05:00", "2026-12-31 23:59:01", "2026-02-01 00:00:00", "2026-02-01 00:00:00"]);
        assert!(columna(Tipo::Fecha, &["30/2/2026"])[0].is_err());
        assert_eq!(columna(Tipo::Booleano, &["Sí", "NO", ""]), [Ok(json!(true)), Ok(json!(false)), Ok(Value::Null)]);
    }

    #[test]
    fn tipos() {
        let t = |v: &[&str]| deducir_tipo(v.iter().map(|s| json!(s)).collect::<Vec<_>>().iter());
        assert_eq!(t(&["1", "", "1.250.000"]), Tipo::Entero);
        // Sin más pistas, el punto es el decimal.
        assert_eq!(t(&["1", "1.250"]), Tipo::Decimal);
        assert_eq!(t(&["1", "2,5"]), Tipo::Decimal);
        assert_eq!(t(&["01234", "5"]), Tipo::Texto);
        assert_eq!(t(&["1/2/2026"]), Tipo::Fecha);
        assert_eq!(t(&["1/2/2026", "1/2/2026 10:30"]), Tipo::FechaHora);
        assert_eq!(t(&["sí", "no"]), Tipo::Booleano);
        assert_eq!(t(&["", ""]), Tipo::Texto);
        assert_eq!(t(&["a\nb"]), Tipo::TextoLargo);
    }
}
