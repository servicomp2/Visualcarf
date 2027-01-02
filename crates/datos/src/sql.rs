//! Construcción de SQL. Los nombres se validan contra el esquema y se entrecomillan;
//! los valores siempre van como parámetros.

use crate::modelo::*;
use serde_json::Value;

#[derive(Debug, Clone, PartialEq)]
pub enum Parametro {
    Nulo,
    Texto(String),
    Entero(i64),
    Real(f64),
}

#[derive(Debug)]
pub struct Consulta {
    pub sql: String,
    pub parametros: Vec<Parametro>,
}

impl Consulta {
    pub fn simple(sql: String) -> Self {
        Self { sql, parametros: vec![] }
    }
}

pub fn id(nombre: &str) -> String {
    format!("\"{}\"", nombre.replace('"', "\"\""))
}

/// Con la tabla delante, para ordenar y agrupar por el valor real. Sin ella, PostgreSQL
/// entiende la columna ya convertida a texto y pone el 10 antes que el 9.
fn propio(t: &Tabla, columna: &str) -> String {
    format!("{}.{}", id(&t.nombre), id(columna))
}

pub fn validar_nombre(nombre: &str) -> Resultado<()> {
    let mut letras = nombre.chars();
    let valido = letras.next().is_some_and(|c| c.is_alphabetic() || c == '_')
        && letras.all(|c| c.is_alphanumeric() || c == '_')
        && nombre.len() <= 63
        && !nombre.to_lowercase().starts_with("sqlite_");
    if valido {
        Ok(())
    } else {
        Err(Error::Invalido(format!(
            "«{nombre}» no es un nombre válido: usa letras, números y guion bajo, empezando por letra."
        )))
    }
}

/// Texto entre comillas simples, para lo que no admite parámetros.
pub fn literal(motor: Motor, texto: &str) -> String {
    let t = texto.replace('\'', "''");
    // MariaDB interpreta además la barra inversa.
    if motor == Motor::Mariadb { format!("'{}'", t.replace('\\', "\\\\")) } else { format!("'{t}'") }
}

/// Un valor escrito dentro de la propia orden.
pub fn valor_literal(motor: Motor, c: &Columna, valor: &Value) -> Resultado<String> {
    Ok(match convertir(motor, c, valor)? {
        Parametro::Nulo => "NULL".into(),
        Parametro::Entero(n) => n.to_string(),
        Parametro::Real(n) => format!("{n:?}"),
        Parametro::Texto(s) if s.contains('\0') => return Err(Error::Invalido("El texto tiene caracteres que no se admiten.".into())),
        Parametro::Texto(s) => match c.tipo {
            Tipo::Entero | Tipo::Decimal | Tipo::Booleano => s,
            _ => literal(motor, &s),
        },
    })
}

/// Expresión que calcula el valor por defecto de un campo.
pub fn predeterminado(motor: Motor, c: &Columna) -> Resultado<Option<String>> {
    Ok(Some(match &c.predeterminado {
        None => return Ok(None),
        Some(Predeterminado::Expresion { sql }) => format!("({sql})"),
        Some(Predeterminado::Valor { valor }) => {
            if c.tipo == Tipo::TextoLargo && motor == Motor::Mariadb {
                format!("({})", valor_literal(motor, c, &para_guardar(motor, c, &Value::String(valor.clone()))?)?)
            } else {
                valor_literal(motor, c, &Value::String(valor.clone()))?
            }
        }
        Some(Predeterminado::Ahora) => match (motor, c.tipo) {
            // CURRENT_TIMESTAMP daría la hora universal, no la del equipo.
            (Motor::Sqlite, Tipo::Fecha) => "(date('now', 'localtime'))".into(),
            (Motor::Sqlite, Tipo::FechaHora) => "(datetime('now', 'localtime'))".into(),
            (Motor::Postgres, Tipo::Fecha) => "CURRENT_DATE".into(),
            (Motor::Postgres, Tipo::FechaHora) => "date_trunc('second', LOCALTIMESTAMP)".into(),
            (Motor::Mariadb, Tipo::Fecha) => "(CURDATE())".into(),
            (Motor::Mariadb, Tipo::FechaHora) => "CURRENT_TIMESTAMP".into(),
            _ => return Err(Error::Invalido(format!("«{}» no es una fecha: su valor por defecto no puede ser la actual.", c.nombre))),
        },
    }))
}

/// Entiende el valor por defecto que describe la base.
pub fn leer_predeterminado(motor: Motor, tipo: Tipo, crudo: Option<String>) -> Option<Predeterminado> {
    let crudo = crudo?;
    let s = crudo.trim();
    if s.is_empty() || s.eq_ignore_ascii_case("null") || s.to_uppercase().starts_with("NULL::") {
        return None;
    }
    let llano: String = s.to_lowercase().chars().filter(|c| !c.is_whitespace() && *c != '(' && *c != ')').collect();
    let ahora = [
        "current_timestamp", "current_date", "now", "localtimestamp", "curdate", "date'now','localtime'", "datetime'now','localtime'",
        "date_trunc'second'::text,localtimestamp", "date_trunc'second',localtimestamp",
    ];
    if matches!(tipo, Tipo::Fecha | Tipo::FechaHora) && ahora.contains(&llano.as_str()) {
        return Some(Predeterminado::Ahora);
    }
    // «'texto'» o, en PostgreSQL, «'texto'::tipo».
    if let Some(resto) = s.strip_prefix('\'') {
        let (mut valor, mut letras) = (String::new(), resto.char_indices().peekable());
        let mut fin = None;
        while let Some((i, c)) = letras.next() {
            match c {
                '\'' if letras.peek().is_some_and(|(_, c)| *c == '\'') => valor.push(letras.next().unwrap().1),
                '\'' => {
                    fin = Some(i + 1);
                    break;
                }
                '\\' if motor == Motor::Mariadb => valor.extend(letras.next().map(|(_, c)| c)),
                _ => valor.push(c),
            }
        }
        let cola = fin.map(|f| resto[f..].trim());
        let simple = cola.is_some_and(|c| c.is_empty() || (motor == Motor::Postgres && c.starts_with("::") && !c[2..].contains([':', '|', '+', '\''])));
        if simple {
            return Some(Predeterminado::Valor { valor });
        }
    } else {
        let desnudo = s.trim_matches(['(', ')']);
        match tipo {
            Tipo::Entero | Tipo::Decimal if desnudo.parse::<f64>().is_ok() => return Some(Predeterminado::Valor { valor: desnudo.into() }),
            Tipo::Booleano => match desnudo.to_lowercase().as_str() {
                "1" | "true" => return Some(Predeterminado::Valor { valor: "true".into() }),
                "0" | "false" => return Some(Predeterminado::Valor { valor: "false".into() }),
                _ => {}
            },
            Tipo::Texto | Tipo::TextoLargo if desnudo.parse::<f64>().is_ok() => return Some(Predeterminado::Valor { valor: desnudo.into() }),
            _ => {}
        }
    }
    Some(Predeterminado::Expresion { sql: s.to_string() })
}

pub fn al_borrar(a: AlBorrar) -> &'static str {
    match a {
        AlBorrar::Impedir => "",
        AlBorrar::Cascada => " ON DELETE CASCADE",
        AlBorrar::Vaciar => " ON DELETE SET NULL",
    }
}

/// Nombre para un índice: «ux_clientes_correo».
pub fn nombre_indice(t: &str, columnas: &[String], unico: bool) -> String {
    let mut n = format!("{}_{t}_{}", if unico { "ux" } else { "ix" }, columnas.join("_"));
    // El límite es en bytes: se corta sin partir una letra.
    while n.len() > 60 {
        n.pop();
    }
    n
}

pub fn crear_indice(motor: Motor, t: &Tabla, i: &Indice) -> Resultado<Consulta> {
    if i.columnas.is_empty() {
        return Err(Error::Invalido("Elige al menos un campo para el índice.".into()));
    }
    for (k, n) in i.columnas.iter().enumerate() {
        let c = t.columna(n)?;
        if i.columnas[..k].contains(n) {
            return Err(Error::Invalido(format!("«{n}» está repetido en el índice.")));
        }
        if motor == Motor::Mariadb && c.tipo == Tipo::TextoLargo {
            return Err(Error::Invalido(format!("MariaDB no admite índices sobre «{n}», que es un texto largo. Cámbialo a texto.")));
        }
    }
    let campos: Vec<_> = i.columnas.iter().map(|c| id(c)).collect();
    let unico = if i.unico { "UNIQUE " } else { "" };
    Ok(Consulta::simple(format!("CREATE {unico}INDEX {} ON {} ({})", id(&i.nombre), id(&t.nombre), campos.join(", "))))
}

pub fn tipo_sql(motor: Motor, tipo: Tipo) -> Resultado<&'static str> {
    Ok(match (motor, tipo) {
        (_, Tipo::Texto) => "VARCHAR(255)",
        (_, Tipo::TextoLargo) => "TEXT",
        (Motor::Sqlite, Tipo::Entero) => "INTEGER",
        (_, Tipo::Entero) => "BIGINT",
        (_, Tipo::Decimal) => "NUMERIC(18,4)",
        (_, Tipo::Booleano) => "BOOLEAN",
        (_, Tipo::Fecha) => "DATE",
        (Motor::Sqlite | Motor::Mariadb, Tipo::FechaHora) => "DATETIME",
        (Motor::Postgres, Tipo::FechaHora) => "TIMESTAMP",
        (_, Tipo::Otro) => return Err(Error::Invalido("Elige un tipo de dato para el campo.".into())),
    })
}

pub fn definicion(motor: Motor, c: &Columna, existentes: &[Tabla], propia: &Tabla, creando: bool) -> Resultado<String> {
    validar_nombre(&c.nombre)?;
    let tipo = tipo_de(motor, c)?;
    let mut s = format!("{} {tipo}", id(&c.nombre));
    if c.automatica {
        if !(c.clave && c.tipo == Tipo::Entero) {
            return Err(Error::Invalido("Solo una clave primaria entera puede ser automática.".into()));
        }
        s.push_str(match motor {
            Motor::Sqlite => " PRIMARY KEY AUTOINCREMENT",
            Motor::Postgres => " GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY",
            Motor::Mariadb => " NOT NULL AUTO_INCREMENT PRIMARY KEY",
        });
    } else if c.clave {
        s.push_str(" NOT NULL PRIMARY KEY");
    } else if c.obligatoria {
        s.push_str(" NOT NULL");
    }
    if !c.automatica && let Some(d) = predeterminado(motor, c)? {
        s.push_str(&format!(" DEFAULT {d}"));
    }
    if let Some(r) = &c.referencia {
        // Una tabla puede relacionarse consigo misma antes de existir.
        let destino = if *r == propia.nombre { Some(propia) } else { existentes.iter().find(|t| &t.nombre == r) };
        let destino = destino.ok_or_else(|| Error::Invalido(format!("La tabla relacionada «{r}» no existe.")))?;
        let clave = destino.clave()?;
        if clave.tipo != c.tipo {
            return Err(Error::Invalido(format!(
                "El campo «{}» debe tener el mismo tipo que la clave de «{r}».",
                c.nombre
            )));
        }
        // En los demás motores la relación va junto al campo; MariaDB la quiere aparte.
        if motor == Motor::Mariadb {
            s.push_str(&format!(", {}FOREIGN KEY ({})", if creando { "" } else { "ADD " }, id(&c.nombre)));
        }
        if c.al_borrar == AlBorrar::Vaciar && c.obligatoria {
            return Err(Error::Invalido(format!("«{}» es obligatorio: no puede quedarse vacío al borrar el registro relacionado.", c.nombre)));
        }
        s.push_str(&format!(" REFERENCES {} ({}){}", id(r), id(&clave.nombre), al_borrar(c.al_borrar)));
    }
    Ok(s)
}

pub fn crear_tabla(motor: Motor, t: &Tabla, existentes: &[Tabla]) -> Resultado<Consulta> {
    validar_nombre(&t.nombre)?;
    t.clave()?;
    for (i, c) in t.columnas.iter().enumerate() {
        if t.columnas[..i].iter().any(|o| o.nombre.eq_ignore_ascii_case(&c.nombre)) {
            return Err(Error::Invalido(format!("El campo «{}» está repetido.", c.nombre)));
        }
    }
    let columnas = t
        .columnas
        .iter()
        .map(|c| definicion(motor, c, existentes, t, true))
        .collect::<Resultado<Vec<_>>>()?;
    Ok(Consulta::simple(format!("CREATE TABLE {} (\n  {}\n)", id(&t.nombre), columnas.join(",\n  "))))
}

pub fn agregar_columna(motor: Motor, t: &Tabla, c: &Columna, existentes: &[Tabla]) -> Resultado<Consulta> {
    Ok(Consulta::simple(format!(
        "ALTER TABLE {} ADD COLUMN {}",
        id(&t.nombre),
        definicion(motor, c, existentes, t, false)?
    )))
}

/// Acumula parámetros y devuelve el marcador de cada uno.
pub struct Armador {
    motor: Motor,
    parametros: Vec<Parametro>,
    /// Escribe los valores dentro de la orden: las vistas no admiten parámetros.
    literales: bool,
}

impl Armador {
    fn new(motor: Motor) -> Self {
        Self { motor, parametros: vec![], literales: false }
    }

    pub fn con_literales(motor: Motor) -> Self {
        Self { literales: true, ..Self::new(motor) }
    }

    fn poner(&mut self, c: &Columna, valor: &Value) -> Resultado<String> {
        // Al comparar, 1,005 no es 1,01 aunque el campo tenga dos decimales. Lo que se guarda ya llega redondeado.
        let nativo = if c.tipo == Tipo::Decimal { "NUMERIC" } else { c.nativo.as_str() };
        if self.literales {
            let v = valor_literal(self.motor, c, valor)?;
            return Ok(if self.motor == Motor::Postgres { format!("CAST({v} AS {nativo})") } else { v });
        }
        let p = convertir(self.motor, c, valor)?;
        self.parametros.push(p);
        let n = self.parametros.len();
        Ok(match self.motor {
            Motor::Sqlite => format!("?{n}"),
            // Todo viaja como texto y PostgreSQL lo convierte al tipo real del campo.
            Motor::Postgres => format!("CAST(${n}::text AS {nativo})"),
            Motor::Mariadb => "?".into(),
        })
    }

    fn texto(&mut self, valor: String) -> String {
        if self.literales {
            return literal(self.motor, &valor.replace('\0', ""));
        }
        self.parametros.push(Parametro::Texto(valor));
        let n = self.parametros.len();
        match self.motor {
            Motor::Sqlite => format!("?{n}"),
            Motor::Postgres => format!("${n}::text"),
            Motor::Mariadb => "?".into(),
        }
    }

    fn fin(self, sql: String) -> Consulta {
        Consulta { sql, parametros: self.parametros }
    }
}

/// Cuántas cifras y cuántos decimales admite un campo: «numeric(12,2)» son 12 y 2.
pub fn medida(nativo: &str) -> Option<(usize, usize)> {
    let n = nativo.trim().to_lowercase();
    let dentro = n.strip_prefix("numeric").or_else(|| n.strip_prefix("decimal"))?.trim_start().strip_prefix('(')?.split(')').next()?;
    let (cifras, decimales) = dentro.split_once(',').unwrap_or((dentro, "0"));
    let (c, d) = (cifras.trim().parse().ok()?, decimales.trim().parse().ok()?);
    // Lo que admiten a la vez PostgreSQL y MariaDB.
    (c >= 1 && c <= 65 && d <= c && d <= 30).then_some((c, d))
}

/// La de todos los decimales hasta la 0.0.5, también en SQLite, que no la aplicaba: allí se respetan los decimales de más.
pub const MEDIDA: (usize, usize) = (18, 4);

/// El tipo con el que se crea un campo.
pub fn tipo_de(motor: Motor, c: &Columna) -> Resultado<String> {
    Ok(match c.tipo {
        // Un tipo propio del motor solo se puede repetir en ese mismo motor.
        Tipo::Otro if !c.nativo.is_empty() => c.nativo.clone(),
        Tipo::Decimal if let Some((n, d)) = medida(&c.nativo) => format!("NUMERIC({n},{d})"),
        t => tipo_sql(motor, t)?.into(),
    })
}

/// Signo, parte entera y decimales de un número escrito sin exponente, sin ceros de más.
fn partes(numero: &str) -> Option<(&'static str, &str, &str)> {
    let (signo, n) = numero.strip_prefix('-').map_or(("", numero.strip_prefix('+').unwrap_or(numero)), |n| ("-", n));
    let (entera, dec) = n.split_once('.').unwrap_or((n, ""));
    (entera.len() + dec.len() > 0 && entera.bytes().chain(dec.bytes()).all(|b| b.is_ascii_digit())).then(|| (signo, entera.trim_start_matches('0'), dec.trim_end_matches('0')))
}

/// Deja los decimales que se piden, redondeando como a mano.
fn redondear(signo: &str, entera: &str, dec: &str, decimales: usize) -> String {
    let quedan = decimales.min(dec.len());
    let mut cifras: Vec<u8> = format!("0{entera}{}", &dec[..quedan]).into_bytes();
    if dec.as_bytes().get(decimales).is_some_and(|c| *c >= b'5') {
        for c in cifras.iter_mut().rev() {
            if *c < b'9' {
                *c += 1;
                break;
            }
            *c = b'0';
        }
    }
    let todas: String = cifras.into_iter().map(char::from).collect();
    let (e, d) = todas.split_at(todas.len() - quedan);
    let e = e.trim_start_matches('0');
    let d = d.trim_end_matches('0');
    let signo = if e.is_empty() && d.is_empty() { "" } else { signo };
    format!("{signo}{}{}{d}", if e.is_empty() { "0" } else { e }, if d.is_empty() { "" } else { "." })
}

/// SQLite guarda los decimales en binario: hasta 15 cifras se recuperan exactas. Los decimales que sobran se redondean
/// si quedan al menos cuatro, como en los servidores. Con menos no se guarda: se perderían céntimos.
fn quince_cifras(numero: &str) -> Option<String> {
    let Some((signo, entera, dec)) = partes(numero) else { return Some(numero.into()) };
    // En 0,00012 los ceros de delante no gastan cifras.
    let ceros = if entera.is_empty() { dec.len() - dec.trim_start_matches('0').len() } else { 0 };
    if entera.len() + dec.len() - ceros <= 15 {
        return Some(numero.into());
    }
    let caben = 15usize.checked_sub(entera.len())? + ceros;
    if caben < 4 && dec.len() > caben { None } else { Some(redondear(signo, entera, dec, caben)) }
}

/// «1.50» y «1.5» son el mismo número.
pub fn mismo_numero(a: &Value, b: &Value) -> bool {
    let (Some(a), Some(b)) = (a.as_str(), b.as_str()) else { return a == b };
    match (partes(a.trim()), partes(b.trim())) {
        (Some(x), Some(y)) => x == y || (x.1.is_empty() && x.2.is_empty() && y.1.is_empty() && y.2.is_empty()),
        _ => a == b,
    }
}

/// Un valor que se va a guardar: con los decimales del campo y sin que se pierda nunca la parte alta.
pub fn para_guardar(motor: Motor, c: &Columna, valor: &Value) -> Resultado<Value> {
    if c.tipo != Tipo::Decimal {
        return Ok(valor.clone());
    }
    let texto = match valor {
        Value::String(s) => s.trim().to_string(),
        Value::Number(n) => n.to_string(),
        _ => return Ok(valor.clone()),
    };
    let (Some((n, d)), Some((signo, entera, dec))) = (medida(&c.nativo), partes(&texto)) else { return Ok(valor.clone()) };
    let justo = if motor == Motor::Sqlite && (n, d) == MEDIDA { texto.clone() } else { redondear(signo, entera, dec, d) };
    let enteras = partes(&justo).map_or(0, |p| p.1.len());
    if enteras > n - d {
        let con = if d > 0 { format!(" y {d} decimales") } else { String::new() };
        return Err(Error::Invalido(format!("«{texto}» no cabe en «{}»: admite {} cifras enteras{con}.", c.nombre, n - d)));
    }
    Ok(Value::String(justo))
}

pub fn convertir(motor: Motor, c: &Columna, valor: &Value) -> Resultado<Parametro> {
    let malo = |que: &str| Error::Invalido(format!("«{}» debe ser {que}.", c.nombre));
    let texto = match valor {
        Value::Null => return Ok(Parametro::Nulo),
        Value::String(s) => s.clone(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        _ => return Err(malo("un valor simple")),
    };
    let es_texto = matches!(c.tipo, Tipo::Texto | Tipo::TextoLargo);
    if texto.trim().is_empty() && !es_texto {
        return Ok(Parametro::Nulo);
    }
    let limpio = texto.trim();
    let sqlite = motor == Motor::Sqlite;
    Ok(match c.tipo {
        Tipo::Texto | Tipo::TextoLargo | Tipo::Otro => Parametro::Texto(texto),
        Tipo::Entero => {
            let n: i64 = limpio.parse().map_err(|_| malo("un número entero"))?;
            if sqlite { Parametro::Entero(n) } else { Parametro::Texto(n.to_string()) }
        }
        Tipo::Decimal => {
            let n: f64 = limpio.parse().map_err(|_| malo("un número"))?;
            if !n.is_finite() {
                return Err(malo("un número"));
            }
            if sqlite {
                let justo = quince_cifras(limpio).ok_or_else(|| Error::Invalido(format!("«{limpio}» no cabe en «{}» sin perder cifras: SQLite guarda 15 como mucho. Para importes mayores, usa PostgreSQL o MariaDB.", c.nombre)))?;
                Parametro::Real(justo.parse().unwrap_or(n))
            } else {
                Parametro::Texto(limpio.into())
            }
        }
        Tipo::Booleano => {
            let b = match limpio.to_lowercase().as_str() {
                "true" | "1" | "t" | "sí" | "si" => true,
                "false" | "0" | "f" | "no" => false,
                _ => return Err(malo("sí o no")),
            };
            if motor != Motor::Postgres { Parametro::Entero(b as i64) } else { Parametro::Texto(b.to_string()) }
        }
        Tipo::Fecha => match leer_fecha(limpio) {
            Some((fecha, None)) => Parametro::Texto(fecha),
            _ => return Err(malo("una fecha válida")),
        },
        Tipo::FechaHora => {
            let (fecha, hora) = leer_fecha(limpio).ok_or_else(|| malo("una fecha y hora válidas"))?;
            Parametro::Texto(format!("{fecha} {}", hora.as_deref().unwrap_or("00:00:00")))
        }
    })
}

/// Entiende «31/12/2026» y «2026-12-31», con hora o sin ella, igual que el código y las fórmulas.
pub fn leer_fecha(s: &str) -> Option<(String, Option<String>)> {
    let s = s.trim();
    let (dia, hora) = match s.find(['T', ' ']) {
        Some(i) => (&s[..i], Some(s[i + 1..].trim())),
        None => (s, None),
    };
    let separa = dia.chars().find(|c| !c.is_ascii_digit())?;
    let p: Vec<&str> = dia.split(separa).collect();
    let [a, b, c] = p[..] else { return None };
    let (anio, mes, dia) = match (separa, a.len()) {
        ('-', 4) => (a, b, c),
        ('/' | '-' | '.', 1 | 2) => (c, b, a),
        _ => return None,
    };
    let fecha = format!("{anio}-{mes:0>2}-{dia:0>2}");
    if !es_fecha(&fecha) {
        return None;
    }
    let Some(hora) = hora else { return Some((fecha, None)) };
    // «9:05» vale como «09:05».
    let hora = if hora.find(':') == Some(1) { format!("0{hora}") } else { hora.to_string() };
    let segundos = if hora.len() == 5 { ":00" } else { "" };
    es_hora(&hora).then(|| (fecha, Some(format!("{hora}{segundos}"))))
}

pub fn es_fecha(s: &str) -> bool {
    let p: Vec<&str> = s.split('-').collect();
    let [a, m, d] = p[..] else { return false };
    if a.len() != 4 || m.len() != 2 || d.len() != 2 {
        return false;
    }
    let (Ok(a), Ok(m), Ok(d)) = (a.parse::<u32>(), m.parse::<u32>(), d.parse::<u32>()) else { return false };
    let bisiesto = a % 4 == 0 && (a % 100 != 0 || a % 400 == 0);
    let dias = match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => 28 + bisiesto as u32,
        _ => return false,
    };
    a > 0 && (1..=dias).contains(&d)
}

pub fn es_hora(s: &str) -> bool {
    let entera = s.split('.').next().unwrap_or("");
    let p: Vec<&str> = entera.split(':').collect();
    (p.len() == 2 || p.len() == 3)
        && p.iter().zip([23u32, 59, 59]).all(|(t, max)| t.len() == 2 && t.parse::<u32>().is_ok_and(|n| n <= max))
}

/// Tipo de texto que admite CAST en cada motor.
pub fn texto_en(motor: Motor) -> &'static str {
    if motor == Motor::Mariadb { "CHAR" } else { "TEXT" }
}

fn seleccion(motor: Motor, t: &Tabla) -> String {
    let texto = texto_en(motor);
    t.columnas.iter().map(|c| format!("CAST({} AS {texto})", id(&c.nombre))).collect::<Vec<_>>().join(", ")
}

/// En MariaDB, un texto tal cual es. Su manera de comparar toma «jose» por «josé» y «a » por «a».
pub fn tal_cual(s: &str) -> String {
    format!("CONVERT({s} USING utf8mb4) COLLATE utf8mb4_nopad_bin")
}
/// Como `tal_cual`, sin distinguir mayúsculas.
pub fn en_minusculas(s: &str) -> String {
    format!("LOWER(CONVERT({s} USING utf8mb4)) COLLATE utf8mb4_nopad_bin")
}

/// Escribe «campo como patrón», sin distinguir mayúsculas. Los comodines del texto se buscan tal cual.
/// «!» en lugar de la barra inversa, que MariaDB interpreta dentro de los textos.
fn parecido(a: &mut Armador, campo: &str, antes: &str, buscado: &str, despues: &str) -> String {
    let limpio = buscado.replace('!', "!!").replace('%', "!%").replace('_', "!_");
    let marca = a.texto(format!("{antes}{limpio}{despues}"));
    match a.motor {
        Motor::Mariadb => format!("{} LIKE LOWER({marca}) ESCAPE '!'", en_minusculas(campo)),
        Motor::Postgres => format!("CAST({campo} AS TEXT) ILIKE {marca} ESCAPE '!'"),
        Motor::Sqlite => format!("CAST({campo} AS TEXT) LIKE {marca} ESCAPE '!'"),
    }
}

fn condicion(a: &mut Armador, t: &Tabla, f: &Filtro) -> Resultado<String> {
    let mut partes = vec![];
    let buscado = f.buscar.trim();
    if !buscado.is_empty() && !t.columnas.is_empty() {
        let en: Vec<_> = t.columnas.iter().map(|c| parecido(a, &propio(t, &c.nombre), "%", buscado, "%")).collect();
        partes.push(format!("({})", en.join(" OR ")));
    }
    if !f.condiciones.is_empty() {
        let todas = f.condiciones.iter().map(|c| comparar(a, t, c)).collect::<Resultado<Vec<_>>>()?;
        partes.push(format!("({})", todas.join(if f.alguna { " OR " } else { " AND " })));
    }
    Ok(if partes.is_empty() { String::new() } else { format!(" WHERE {}", partes.join(" AND ")) })
}

fn comparar(a: &mut Armador, t: &Tabla, k: &Condicion) -> Resultado<String> {
    let c = t.columna(&k.campo)?;
    comparar_con(a, &propio(t, &c.nombre), c, k.operador, &k.valor)
}

/// Compara una expresión, que se trata como el campo `c`.
pub fn comparar_con(a: &mut Armador, campo: &str, c: &Columna, operador: Operador, valor: &str) -> Resultado<String> {
    let es_texto = matches!(c.tipo, Tipo::Texto | Tipo::TextoLargo | Tipo::Otro);
    let sin_valor = valor.trim().is_empty();
    let vacio = if es_texto { format!("({campo} IS NULL OR CAST({campo} AS {}) = '')", texto_en(a.motor)) } else { format!("{campo} IS NULL") };
    let marcado = Value::Bool(true);
    Ok(match operador {
        Operador::Vacio => vacio,
        Operador::NoVacio => format!("NOT {vacio}"),
        Operador::Igual if sin_valor => vacio,
        Operador::Distinto if sin_valor => format!("NOT {vacio}"),
        Operador::Marcado | Operador::NoMarcado => {
            if c.tipo != Tipo::Booleano {
                return Err(Error::Invalido(format!("«{}» no es un campo de sí o no.", c.nombre)));
            }
            let marca = a.poner(c, &marcado)?;
            if operador == Operador::Marcado {
                format!("{campo} = {marca}")
            } else {
                format!("({campo} IS NULL OR {campo} <> {marca})")
            }
        }
        Operador::Contiene => parecido(a, campo, "%", valor, "%"),
        Operador::NoContiene => format!("({campo} IS NULL OR NOT ({}))", parecido(a, campo, "%", valor, "%")),
        Operador::Empieza => parecido(a, campo, "", valor, "%"),
        Operador::Termina => parecido(a, campo, "%", valor, ""),
        Operador::Igual if es_texto => parecido(a, campo, "", valor, ""),
        Operador::Distinto if es_texto => format!("({campo} IS NULL OR NOT ({}))", parecido(a, campo, "", valor, "")),
        Operador::Distinto => format!("({campo} IS NULL OR {campo} <> {})", a.poner(c, &Value::String(valor.into()))?),
        // Un dato vacío no es mayor ni menor que otro.
        _ if sin_valor => "1 = 0".into(),
        _ => {
            let signo = match operador {
                Operador::Mayor => ">",
                Operador::MayorIgual => ">=",
                Operador::Menor => "<",
                Operador::MenorIgual => "<=",
                _ => "=",
            };
            format!("{campo} {signo} {}", a.poner(c, &Value::String(valor.into()))?)
        }
    })
}

pub fn contar_todo(t: &Tabla) -> Consulta {
    Consulta::simple(format!("SELECT COUNT(*) FROM {}", id(&t.nombre)))
}

pub fn contar(motor: Motor, t: &Tabla, f: &Filtro) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let donde = condicion(&mut a, t, f)?;
    Ok(a.fin(format!("SELECT COUNT(*) FROM {}{donde}", id(&t.nombre))))
}

pub fn listar(motor: Motor, t: &Tabla, f: &Filtro) -> Resultado<Consulta> {
    let limite = if f.limite == 0 { 100 } else { f.limite.min(1000) };
    seleccionar(motor, t, f, &format!(" LIMIT {limite} OFFSET {}", f.desplazamiento))
}

/// Todos los registros que cumplen el filtro, en su orden.
pub fn listar_todo(motor: Motor, t: &Tabla, f: &Filtro) -> Resultado<Consulta> {
    seleccionar(motor, t, f, "")
}

fn seleccionar(motor: Motor, t: &Tabla, f: &Filtro, parte: &str) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let donde = condicion(&mut a, t, f)?;
    let mut orden = vec![];
    if let Some(o) = &f.orden {
        let sentido = if f.descendente { "DESC" } else { "ASC" };
        orden.push(format!("{} {sentido}", propio(t, &t.columna(o)?.nombre)));
    }
    // La clave desempata para que la paginación sea estable.
    orden.extend(t.columnas.iter().filter(|c| c.clave).map(|c| propio(t, &c.nombre)));
    let orden = if orden.is_empty() { String::new() } else { format!(" ORDER BY {}", orden.join(", ")) };
    // SQLite ya reserva la base entera al empezar la transacción.
    let bloqueo = if f.bloquear && motor != Motor::Sqlite { " FOR UPDATE" } else { "" };
    Ok(a.fin(format!(
        "SELECT {} FROM {}{donde}{orden}{parte}{bloqueo}",
        seleccion(motor, t),
        id(&t.nombre)
    )))
}

fn calculo(t: &Tabla, cual: Calculo, campo: Option<&str>) -> Resultado<String> {
    let funcion = match cual {
        Calculo::Contar => return Ok("COUNT(*)".into()),
        Calculo::Sumar => "SUM",
        Calculo::Promedio => "AVG",
        Calculo::Minimo => "MIN",
        Calculo::Maximo => "MAX",
    };
    let nombre = campo.ok_or_else(|| Error::Invalido("Elige el campo que se calcula.".into()))?;
    let c = t.columna(nombre)?;
    let ordena = matches!(cual, Calculo::Minimo | Calculo::Maximo);
    if !matches!(c.tipo, Tipo::Entero | Tipo::Decimal) && !(ordena && matches!(c.tipo, Tipo::Fecha | Tipo::FechaHora)) {
        return Err(Error::Invalido(format!("«{nombre}» no es un campo numérico.")));
    }
    Ok(format!("{funcion}({})", id(nombre)))
}

pub fn cuenta(motor: Motor, t: &Tabla, c: &Cuenta) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let v = calculo(t, c.calculo, c.campo.as_deref())?;
    let donde = condicion(&mut a, t, &c.filtro)?;
    Ok(a.fin(format!("SELECT CAST({v} AS {}) FROM {}{donde}", texto_en(motor), id(&t.nombre))))
}

/// Qué hacer con un registro cuya clave ya existe.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Repetidos {
    #[default]
    Fallar,
    Saltar,
    Actualizar,
}

/// Inserta varios registros de una vez. Los valores van en el orden de `columnas`; los vacíos toman el de la base salvo en
/// una copia `exacta`.
pub fn insertar_varias(motor: Motor, t: &Tabla, columnas: &[&Columna], filas: &[Vec<Value>], repetidos: Repetidos, exacta: bool) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let mut grupos = vec![];
    for f in filas {
        let mut marcas = vec![];
        for (c, v) in columnas.iter().zip(f) {
            let vacio = v.is_null() || v.as_str().is_some_and(str::is_empty);
            marcas.push(match (vacio, motor) {
                (true, Motor::Sqlite) if c.automatica => "NULL".into(),
                (true, _) if c.automatica => "DEFAULT".into(),
                (true, Motor::Sqlite) if !exacta && c.predeterminado.is_some() => predeterminado(motor, c)?.unwrap_or_default(),
                (true, _) if !exacta && c.predeterminado.is_some() => "DEFAULT".into(),
                _ => a.poner(c, v)?,
            });
        }
        grupos.push(format!("({})", marcas.join(", ")));
    }
    let campos: Vec<_> = columnas.iter().map(|c| id(&c.nombre)).collect();
    let cola = match (repetidos, motor) {
        (Repetidos::Fallar, _) => String::new(),
        (_, Motor::Mariadb) => {
            let clave = id(&t.clave()?.nombre);
            let cambios: Vec<_> = if repetidos == Repetidos::Saltar {
                vec![format!("{clave} = {clave}")]
            } else {
                campos.iter().filter(|c| **c != clave).map(|c| format!("{c} = VALUES({c})")).collect()
            };
            let cambios = if cambios.is_empty() { format!("{clave} = {clave}") } else { cambios.join(", ") };
            format!(" ON DUPLICATE KEY UPDATE {cambios}")
        }
        _ => {
            let clave = id(&t.clave()?.nombre);
            let cambios: Vec<_> = campos.iter().filter(|c| **c != clave).map(|c| format!("{c} = excluded.{c}")).collect();
            if repetidos == Repetidos::Saltar || cambios.is_empty() {
                format!(" ON CONFLICT ({clave}) DO NOTHING")
            } else {
                format!(" ON CONFLICT ({clave}) DO UPDATE SET {}", cambios.join(", "))
            }
        }
    };
    Ok(a.fin(format!("INSERT INTO {} ({}) VALUES {}{cola}", id(&t.nombre), campos.join(", "), grupos.join(", "))))
}

/// PostgreSQL no adelanta el contador al insertar con la clave puesta.
pub fn ajustar_contador(t: &Tabla, c: &Columna) -> String {
    let (tabla, campo) = (id(&t.nombre), id(&c.nombre));
    format!(
        "SELECT setval(pg_get_serial_sequence({}, {}), COALESCE(MAX({campo}), 1), MAX({campo}) IS NOT NULL) FROM {tabla}",
        literal(Motor::Postgres, &tabla),
        literal(Motor::Postgres, &c.nombre)
    )
}

/// Todos los registros, para la copia de seguridad.
pub fn todo(motor: Motor, t: &Tabla) -> Consulta {
    let clave: Vec<_> = t.columnas.iter().filter(|c| c.clave).map(|c| propio(t, &c.nombre)).collect();
    let orden = if clave.is_empty() { String::new() } else { format!(" ORDER BY {}", clave.join(", ")) };
    Consulta::simple(format!("SELECT {} FROM {}{orden}", seleccion(motor, t), id(&t.nombre)))
}

/// Devuelve dos columnas: etiqueta y valor.
pub fn resumir(motor: Motor, t: &Tabla, r: &Resumen) -> Resultado<Consulta> {
    let texto = texto_en(motor);
    let grupo = t.columna(&r.grupo)?;
    let g = match r.periodo {
        None => propio(t, &grupo.nombre),
        Some(p) => {
            if !matches!(grupo.tipo, Tipo::Fecha | Tipo::FechaHora) {
                return Err(Error::Invalido(format!("«{}» no es una fecha.", grupo.nombre)));
            }
            // Las fechas se leen como AAAA-MM-DD en todos los motores.
            let largo = match p {
                Periodo::Dia => 10,
                Periodo::Mes => 7,
                Periodo::Anio => 4,
            };
            format!("SUBSTR(CAST({} AS {texto}), 1, {largo})", propio(t, &grupo.nombre))
        }
    };
    let v = calculo(t, r.calculo, r.campo.as_deref())?;
    // Con fechas interesan los periodos más recientes; quien llama los pone en orden.
    let orden = match (r.por_valor, r.periodo) {
        (true, _) => format!("{v} DESC, {g}"),
        (false, Some(_)) => format!("{g} DESC"),
        (false, None) => g.clone(),
    };
    let limite = if r.limite == 0 { 50 } else { r.limite.min(1000) };
    Ok(Consulta::simple(format!(
        "SELECT CAST({g} AS {texto}), CAST({v} AS {texto}) FROM {} WHERE {} IS NOT NULL GROUP BY {g} ORDER BY {orden} LIMIT {limite}",
        id(&t.nombre),
        id(&grupo.nombre)
    )))
}

pub fn obtener(motor: Motor, t: &Tabla, clave: &Value) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let c = t.clave()?;
    let marca = a.poner(c, clave)?;
    Ok(a.fin(format!("SELECT {} FROM {} WHERE {} = {marca}", seleccion(motor, t), id(&t.nombre), id(&c.nombre))))
}

/// Registro siguiente o anterior a una clave. Sin clave, el primero o el último.
pub fn vecino(motor: Motor, t: &Tabla, clave: &Value, siguiente: bool) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let c = t.clave()?;
    let campo = id(&c.nombre);
    let (signo, orden) = if siguiente { (">", "ASC") } else { ("<", "DESC") };
    let donde = if clave.is_null() { String::new() } else { format!(" WHERE {campo} {signo} {}", a.poner(c, clave)?) };
    let tabla = id(&t.nombre);
    // Con el nombre de la tabla se ordena por el campo real y no por su texto.
    Ok(a.fin(format!("SELECT {} FROM {tabla}{donde} ORDER BY {tabla}.{campo} {orden} LIMIT 1", seleccion(motor, t))))
}

pub fn insertar(motor: Motor, t: &Tabla, valores: &Fila) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let (mut campos, mut marcas) = (vec![], vec![]);
    for (nombre, valor) in valores {
        let c = t.columna(nombre)?;
        let vacio = valor.is_null() || valor.as_str().is_some_and(str::is_empty);
        // Sin valor, lo pone la base.
        if vacio && (c.automatica || c.predeterminado.is_some()) {
            continue;
        }
        campos.push(id(nombre));
        marcas.push(a.poner(c, &para_guardar(motor, c, valor)?)?);
    }
    let cuerpo = if campos.is_empty() {
        if motor == Motor::Mariadb { "() VALUES ()" } else { "DEFAULT VALUES" }.to_string()
    } else {
        format!("({}) VALUES ({})", campos.join(", "), marcas.join(", "))
    };
    Ok(a.fin(format!("INSERT INTO {} {cuerpo} RETURNING {}", id(&t.nombre), seleccion(motor, t))))
}

pub fn actualizar(motor: Motor, t: &Tabla, clave: &Value, valores: &Fila) -> Resultado<Consulta> {
    if valores.is_empty() {
        return Err(Error::Invalido("No hay cambios que guardar.".into()));
    }
    let mut a = Armador::new(motor);
    let mut cambios = vec![];
    for (nombre, valor) in valores {
        let c = t.columna(nombre)?;
        let marca = a.poner(c, &para_guardar(motor, c, valor)?)?;
        cambios.push(format!("{} = {marca}", id(nombre)));
    }
    let c = t.clave()?;
    let marca = a.poner(c, clave)?;
    let devolver =
        if motor == Motor::Mariadb { String::new() } else { format!(" RETURNING {}", seleccion(motor, t)) };
    Ok(a.fin(format!(
        "UPDATE {} SET {} WHERE {} = {marca}{devolver}",
        id(&t.nombre),
        cambios.join(", "),
        id(&c.nombre)
    )))
}

pub fn eliminar(motor: Motor, t: &Tabla, clave: &Value) -> Resultado<Consulta> {
    let mut a = Armador::new(motor);
    let c = t.clave()?;
    let marca = a.poner(c, clave)?;
    Ok(a.fin(format!("DELETE FROM {} WHERE {} = {marca}", id(&t.nombre), id(&c.nombre))))
}

/// Convierte el texto leído de la base en el JSON que recibe la interfaz.
pub fn a_json(c: &Columna, texto: Option<String>) -> Value {
    let Some(s) = texto else { return Value::Null };
    match c.tipo {
        // Fuera del rango exacto de JavaScript se conserva como texto.
        Tipo::Entero => match s.parse::<i64>() {
            Ok(n) if n.unsigned_abs() <= 9_007_199_254_740_991 => Value::from(n),
            _ => Value::String(s),
        },
        Tipo::Booleano => Value::Bool(matches!(s.as_str(), "1" | "true" | "t")),
        _ => Value::String(s),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn quince_cifras_sin_perder_ninguna() {
        let da = |s: &str| quince_cifras(s).map(|s| s.parse::<f64>().unwrap().to_string());
        assert_eq!(da("99999999999.9999").as_deref(), Some("99999999999.9999"));
        assert_eq!(da("-0.333333333333333333").as_deref(), Some("-0.333333333333333"));
        assert_eq!(da("0.000000000000000000123").as_deref(), Some("0.000000000000000000123"));
        assert_eq!(da("1.9999999999999999").as_deref(), Some("2"));
        assert_eq!(da("12345678901.23456").as_deref(), Some("12345678901.2346"));
        assert_eq!(da("123456789012345").as_deref(), Some("123456789012345"));
        assert_eq!(da("123456789012.50").as_deref(), Some("123456789012.5"));
        assert_eq!(da("1234567890123.4567"), None);
        assert_eq!(da("1234567890123456"), None);
    }

    #[test]
    fn los_campos_tienen_medida() {
        assert_eq!([medida("numeric(12,2)"), medida("DECIMAL (5)"), medida("decimal(10,2) unsigned"), medida("numeric"), medida("VARCHAR(9)"), medida("numeric(2,3)")], [Some((12, 2)), Some((5, 0)), Some((10, 2)), None, None, None]);
        let c = |nativo: &str| Columna { nombre: "total".into(), tipo: Tipo::Decimal, nativo: nativo.into(), ..Columna::default() };
        let da = |m, n: &str, v: &str| para_guardar(m, &c(n), &Value::from(v)).map(|v| v.as_str().unwrap().to_string()).map_err(|e| e.to_string());
        for m in [Motor::Sqlite, Motor::Postgres, Motor::Mariadb] {
            assert_eq!(da(m, "numeric(6,2)", "1234.565").unwrap(), "1234.57");
            assert_eq!(da(m, "numeric(6,2)", "-0.001").unwrap(), "0");
            assert_eq!(da(m, "numeric(6,2)", "9999.994").unwrap(), "9999.99");
            assert!(da(m, "numeric(6,2)", "9999.995").unwrap_err().contains("4 cifras enteras y 2 decimales"));
        }
        assert_eq!(da(Motor::Postgres, "numeric(18,4)", "0.123456").unwrap(), "0.1235");
        assert_eq!(da(Motor::Sqlite, "NUMERIC(18,4)", "0.123456").unwrap(), "0.123456");
        assert_eq!(tipo_de(Motor::Mariadb, &c("numeric(30,8)")).unwrap(), "NUMERIC(30,8)");
    }
}
