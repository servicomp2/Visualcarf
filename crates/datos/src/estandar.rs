//! El SQL que se escribe en el código: uno solo para todos los motores. Se entiende entero, se comprueba con el esquema y
//! se vuelve a escribir para la base que se use. Así, lo que no vale en alguna se rechaza en todas.

use crate::modelo::*;
use crate::sql::{self, Consulta, Parametro, id, literal, texto_en};
use crate::{Base, Motor};
use serde::Serialize;
use serde_json::Value;

/// Resultado de una orden: registros, si es un SELECT, o cuántos cambió.
#[derive(Debug, Default, Serialize)]
pub struct Resultante {
    pub columnas: Vec<Campo>,
    pub filas: Vec<Fila>,
    pub afectados: u64,
}
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Campo {
    pub nombre: String,
    pub tipo: Tipo,
}
/// Lo que se sabe de una orden sin ejecutarla.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Ficha {
    /// Vacío si no es un SELECT.
    pub columnas: Vec<Campo>,
    /// Cuántos «?» tiene.
    pub datos: usize,
}

/// Una consulta con cientos de sumas o condiciones seguidas no cabe en la pila de un hilo corriente, y se cerraría el programa.
fn con_sitio<T: Send>(hacer: impl FnOnce() -> Resultado<T> + Send) -> Resultado<T> {
    std::thread::scope(|s| {
        let hilo = std::thread::Builder::new().stack_size(64 << 20).spawn_scoped(s, hacer);
        hilo.ok().and_then(|h| h.join().ok()).unwrap_or_else(|| malo("No se ha podido leer la consulta."))
    })
}

/// Comprueba una orden para cualquier motor.
pub fn comprobar(orden: &str, esquema: &[Tabla]) -> Resultado<Ficha> {
    con_sitio(|| {
        let (o, datos) = leer(orden)?;
        let e = Escritor::new(Motor::Sqlite, esquema, None).orden(&o)?;
        Ok(Ficha { columnas: campos(&e.1), datos })
    })
}

fn campos(c: &[Columna]) -> Vec<Campo> {
    c.iter().map(|c| Campo { nombre: c.nombre.clone(), tipo: c.tipo }).collect()
}

pub(crate) fn preparar(motor: Motor, orden: &str, esquema: &[Tabla], valores: &[Value]) -> Resultado<(Consulta, Vec<Columna>)> {
    con_sitio(|| {
        let (o, datos) = leer(orden)?;
        if datos != valores.len() {
            return malo(format!("La consulta tiene {datos} «?» y se han dado {} datos.", valores.len()));
        }
        Escritor::new(motor, esquema, Some(valores)).orden(&o)
    })
}

impl Base {
    /// Hace una orden escrita en SQL estándar. Los «?» toman los `valores`, en orden.
    pub async fn hacer(&self, orden: &str, valores: &[Value]) -> Resultado<Resultante> {
        let (consulta, columnas) = preparar(self.motor(), orden, &self.esquema().await?, valores)?;
        if columnas.is_empty() {
            return Ok(Resultante { afectados: self.ejecutar(consulta).await?, ..Resultante::default() });
        }
        let filas = self.filas(consulta, &columnas).await?;
        Ok(Resultante { columnas: campos(&columnas), filas, afectados: 0 })
    }
}

fn malo<T>(m: impl Into<String>) -> Resultado<T> {
    Err(Error::Invalido(m.into()))
}

// ---- Palabras ----

#[derive(Debug, Clone, PartialEq)]
enum Pieza {
    /// Una palabra, y si iba entre corchetes: entonces siempre es un nombre.
    Nombre(String, bool),
    /// Entre comillas dobles: un texto o un nombre, según dónde esté.
    Dobles(String),
    Numero(String),
    Texto(String),
    Signo(&'static str),
    Dato,
    Fin,
}

const SIGNOS: [&str; 18] = ["<>", "!=", "<=", ">=", "||", "(", ")", ",", ".", "*", "+", "-", "/", "%", "=", "<", ">", ";"];

fn separar(s: &str) -> Resultado<Vec<Pieza>> {
    let l: Vec<char> = s.chars().collect();
    let (mut i, mut r) = (0, vec![]);
    while i < l.len() {
        let c = l[i];
        if c.is_whitespace() {
            i += 1;
        } else if c == '-' && l.get(i + 1) == Some(&'-') {
            while i < l.len() && l[i] != '\n' {
                i += 1;
            }
        } else if c == '/' && l.get(i + 1) == Some(&'*') {
            i += 2;
            while i < l.len() && !(l[i] == '*' && l.get(i + 1) == Some(&'/')) {
                i += 1;
            }
            i += 2;
        } else if c == '\'' || c == '"' || c == '[' || c == '`' {
            let cierra = if c == '[' { ']' } else { c };
            let mut t = String::new();
            i += 1;
            loop {
                match l.get(i) {
                    None if c == '\'' => return malo("Falta la comilla simple que cierra un texto de la consulta."),
                    None => return malo("Falta cerrar un nombre entre comillas en la consulta."),
                    Some(&x) if x == cierra && c != '[' && l.get(i + 1) == Some(&cierra) => {
                        t.push(x);
                        i += 1;
                    }
                    Some(&x) if x == cierra => break,
                    Some(&x) => t.push(x),
                }
                i += 1;
            }
            i += 1;
            r.push(match c {
                '\'' => Pieza::Texto(t),
                '"' => Pieza::Dobles(t),
                _ => Pieza::Nombre(t, true),
            });
        } else if c.is_ascii_digit() || (c == '.' && l.get(i + 1).is_some_and(char::is_ascii_digit)) {
            let desde = i;
            while i < l.len() && (l[i].is_ascii_digit() || l[i] == '.') {
                i += 1;
            }
            let n: String = l[desde..i].iter().collect();
            if n.matches('.').count() > 1 || l.get(i).is_some_and(|c| c.is_alphabetic() || *c == '_') {
                return malo(format!("«{n}» no es un número."));
            }
            r.push(Pieza::Numero(n));
        } else if c.is_alphabetic() || c == '_' {
            let desde = i;
            while i < l.len() && (l[i].is_alphanumeric() || l[i] == '_') {
                i += 1;
            }
            r.push(Pieza::Nombre(l[desde..i].iter().collect(), false));
        } else if c == '?' {
            r.push(Pieza::Dato);
            i += 1;
        } else if c == '#' {
            return malo("Las fechas van entre comillas, no entre «#»: '31/12/2026'. También puedes poner «?» y dar la fecha aparte.");
        } else {
            let resto: String = l[i..l.len().min(i + 2)].iter().collect();
            let Some(s) = SIGNOS.iter().find(|s| resto.starts_with(**s)) else { return malo(format!("No se esperaba «{c}» en la consulta.")) };
            r.push(Pieza::Signo(s));
            i += s.len();
        }
    }
    r.push(Pieza::Fin);
    Ok(r)
}

// ---- Lo que se entiende ----

#[derive(Debug, Clone)]
enum Expr {
    Numero(String),
    /// Y si iba entre comillas dobles.
    Texto(String, bool),
    Logico(bool),
    Nulo,
    /// Número del «?», empezando por 0.
    Dato(usize),
    Campo(Option<String>, String),
    Op(&'static str, Box<Expr>, Box<Expr>),
    No(Box<Expr>),
    Menos(Box<Expr>),
    EsNulo(Box<Expr>, bool),
    /// `bool`: con NOT delante.
    En(Box<Expr>, Vec<Expr>, bool),
    EnConsulta(Box<Expr>, Box<Lectura>, bool),
    Entre(Box<Expr>, Box<Expr>, Box<Expr>, bool),
    Como(Box<Expr>, Box<Expr>, bool),
    Existe(Box<Lectura>),
    Sub(Box<Lectura>),
    Caso(Vec<(Expr, Expr)>, Option<Box<Expr>>),
    /// Nombre en mayúsculas, si lleva DISTINCT y sus datos. `COUNT(*)` no tiene ninguno.
    Funcion(String, bool, Vec<Expr>),
}
#[derive(Debug, Clone)]
struct Fuente {
    tabla: String,
    alias: String,
    /// INNER, LEFT, RIGHT o CROSS, y su condición. La primera no tiene.
    union: Option<(&'static str, Option<Expr>)>,
}
#[derive(Debug, Clone)]
enum Salida {
    Todo(Option<String>),
    Una(Expr, Option<String>),
}
#[derive(Debug, Clone)]
struct Parte {
    distintos: bool,
    /// TOP, que es otra forma de escribir LIMIT.
    tope: Option<Expr>,
    salidas: Vec<Salida>,
    fuentes: Vec<Fuente>,
    donde: Option<Expr>,
    grupos: Vec<Expr>,
    teniendo: Option<Expr>,
}
#[derive(Debug, Clone)]
struct Lectura {
    /// Cada una se une a la anterior; `true`: UNION ALL.
    partes: Vec<(Parte, bool)>,
    orden: Vec<(Expr, bool)>,
    limite: Option<Expr>,
    salto: Option<Expr>,
}
#[derive(Debug)]
enum Orden {
    Leer(Lectura),
    Insertar { tabla: String, campos: Vec<String>, filas: Vec<Vec<Expr>>, lectura: Option<Lectura> },
    Cambiar { tabla: String, cambios: Vec<(String, Expr)>, donde: Option<Expr> },
    Borrar { tabla: String, donde: Option<Expr> },
}

/// Palabras que no pueden ser un nombre sin comillas: terminan lo anterior.
const RESERVADAS: [&str; 45] = [
    "SELECT", "FROM", "WHERE", "GROUP", "BY", "HAVING", "ORDER", "LIMIT", "OFFSET", "UNION", "ALL", "DISTINCT", "JOIN", "INNER", "LEFT", "RIGHT", "FULL",
    "CROSS", "OUTER", "ON", "AS", "AND", "OR", "NOT", "IN", "IS", "NULL", "LIKE", "BETWEEN", "EXISTS", "CASE", "WHEN", "THEN", "ELSE", "END", "INSERT", "INTO",
    "VALUES", "UPDATE", "SET", "DELETE", "ASC", "DESC", "TRUE", "FALSE",
];
/// Cómo se llama aquí lo que cada base llama a su manera.
fn nombre_comun(f: &str) -> &str {
    match f {
        "NOW" | "GETDATE" | "SYSDATE" | "LOCALTIMESTAMP" => "CURRENT_TIMESTAMP",
        "CURDATE" => "CURRENT_DATE",
        "IFNULL" | "NVL" | "NZ" => "COALESCE",
        "LEN" | "CHAR_LENGTH" | "CHARACTER_LENGTH" => "LENGTH",
        "UCASE" => "UPPER",
        "LCASE" => "LOWER",
        "SUBSTRING" | "MID" => "SUBSTR",
        "DAYOFMONTH" => "DAY",
        "DAYOFWEEK" => "WEEKDAY",
        f => f,
    }
}
/// Medidas de tiempo, como en `DateAdd`: unidad de la base y cuántas son.
fn medida_tiempo(s: &str) -> Option<(&'static str, u32)> {
    Some(match s.to_lowercase().as_str() {
        "d" | "y" | "w" | "day" => ("DAY", 1),
        "ww" | "week" => ("DAY", 7),
        "m" | "month" => ("MONTH", 1),
        "q" | "quarter" => ("MONTH", 3),
        "yyyy" | "year" => ("MONTH", 12),
        "h" | "hour" => ("HOUR", 1),
        "n" | "minute" => ("MINUTE", 1),
        "s" | "second" => ("SECOND", 1),
        _ => return None,
    })
}
const TOTALES: [&str; 5] = ["COUNT", "SUM", "AVG", "MIN", "MAX"];
/// Cuántas expresiones pueden ir unas dentro de otras.
const FONDO: usize = 60;
/// Cuántas operaciones puede tener una orden: cada una queda dentro de la siguiente.
const OPERACIONES: usize = 1000;

struct Lector {
    l: Vec<Pieza>,
    i: usize,
    datos: usize,
    fondo: usize,
    operaciones: usize,
}

fn leer(s: &str) -> Resultado<(Orden, usize)> {
    let mut l = Lector { l: separar(s)?, i: 0, datos: 0, fondo: 0, operaciones: 0 };
    if *l.p() == Pieza::Fin {
        return malo("La consulta está vacía.");
    }
    let o = l.orden()?;
    l.signo(";");
    if *l.p() != Pieza::Fin {
        return malo(format!("En la consulta, {} está fuera de sitio.", l.que_hay()));
    }
    Ok((o, l.datos))
}

impl Lector {
    fn p(&self) -> &Pieza {
        &self.l[self.i]
    }
    fn que_hay(&self) -> String {
        match self.p() {
            Pieza::Nombre(n, _) => format!("«{n}»"),
            Pieza::Numero(n) => format!("«{n}»"),
            Pieza::Texto(t) => format!("'{t}'"),
            Pieza::Dobles(t) => format!("\"{t}\""),
            Pieza::Signo(s) => format!("«{s}»"),
            Pieza::Dato => "«?»".into(),
            Pieza::Fin => "el final".into(),
        }
    }
    fn es(&self, palabra: &str) -> bool {
        matches!(self.p(), Pieza::Nombre(n, false) if n.eq_ignore_ascii_case(palabra))
    }
    fn si(&mut self, palabra: &str) -> bool {
        let r = self.es(palabra);
        self.i += r as usize;
        r
    }
    fn signo(&mut self, s: &str) -> bool {
        let r = matches!(self.p(), Pieza::Signo(x) if *x == s);
        self.i += r as usize;
        r
    }
    fn pedir(&mut self, palabra: &str) -> Resultado<()> {
        if self.si(palabra) { Ok(()) } else { malo(format!("En la consulta falta {palabra} antes de {}.", self.que_hay())) }
    }
    fn pedir_signo(&mut self, s: &str) -> Resultado<()> {
        if self.signo(s) { Ok(()) } else { malo(format!("En la consulta falta «{s}» antes de {}.", self.que_hay())) }
    }
    /// Lo que viene puede ser un nombre.
    fn hay_nombre(&self) -> bool {
        match self.p() {
            Pieza::Nombre(n, c) => *c || !RESERVADAS.contains(&n.to_uppercase().as_str()),
            Pieza::Dobles(_) => true,
            _ => false,
        }
    }
    /// Un texto entre comillas dobles que está donde solo tiene sentido un campo: «"Precio final" > 5».
    fn como_campo(e: Expr) -> Expr {
        match e {
            Expr::Texto(t, true) if sql::leer_fecha(&t).is_none() => Expr::Campo(None, t),
            e => e,
        }
    }
    fn nombre(&mut self, que: &str) -> Resultado<String> {
        match self.p() {
            Pieza::Dobles(n) => {
                let n = n.clone();
                self.i += 1;
                Ok(n)
            }
            Pieza::Nombre(n, comillas) if *comillas || !RESERVADAS.contains(&n.to_uppercase().as_str()) => {
                let n = n.clone();
                self.i += 1;
                Ok(n)
            }
            _ => malo(format!("En la consulta falta {que} antes de {}.", self.que_hay())),
        }
    }

    fn orden(&mut self) -> Resultado<Orden> {
        if self.es("SELECT") {
            return Ok(Orden::Leer(self.lectura()?));
        }
        if self.si("INSERT") {
            self.pedir("INTO")?;
            let tabla = self.nombre("la tabla")?;
            if !matches!(self.p(), Pieza::Signo("(")) {
                return malo(format!("Después de INSERT INTO {tabla} van los campos entre paréntesis."));
            }
            self.pedir_signo("(")?;
            let mut campos = vec![self.nombre("un campo")?];
            while self.signo(",") {
                campos.push(self.nombre("un campo")?);
            }
            self.pedir_signo(")")?;
            if self.es("SELECT") {
                let lectura = Some(self.lectura()?);
                return Ok(Orden::Insertar { tabla, campos, filas: vec![], lectura });
            }
            self.pedir("VALUES")?;
            let mut filas = vec![];
            loop {
                self.pedir_signo("(")?;
                filas.push(self.lista()?);
                self.pedir_signo(")")?;
                if !self.signo(",") {
                    return Ok(Orden::Insertar { tabla, campos, filas, lectura: None });
                }
            }
        }
        if self.si("UPDATE") {
            let tabla = self.nombre("la tabla")?;
            self.pedir("SET")?;
            let mut cambios = vec![];
            loop {
                let campo = self.nombre("un campo")?;
                self.pedir_signo("=")?;
                cambios.push((campo, self.expresion()?));
                if !self.signo(",") {
                    break;
                }
            }
            return Ok(Orden::Cambiar { tabla, cambios, donde: self.donde()? });
        }
        if self.si("DELETE") {
            self.pedir("FROM")?;
            return Ok(Orden::Borrar { tabla: self.nombre("la tabla")?, donde: self.donde()? });
        }
        malo(format!("Una consulta empieza por SELECT, INSERT, UPDATE o DELETE, y aquí hay {}.", self.que_hay()))
    }

    fn donde(&mut self) -> Resultado<Option<Expr>> {
        if self.si("WHERE") { Ok(Some(self.expresion()?)) } else { Ok(None) }
    }

    fn lectura(&mut self) -> Resultado<Lectura> {
        self.bajar()?;
        let mut partes = vec![(self.parte()?, false)];
        while self.si("UNION") {
            let todo = self.si("ALL");
            partes.push((self.parte()?, todo));
        }
        let (mut orden, mut limite, mut salto) = (vec![], None, None);
        if self.si("ORDER") {
            self.pedir("BY")?;
            loop {
                let e = Self::como_campo(self.expresion()?);
                let baja = self.si("DESC") || (self.si("ASC") && false);
                orden.push((e, baja));
                if !self.signo(",") {
                    break;
                }
            }
        }
        if self.si("LIMIT") {
            limite = Some(self.simple()?);
            if self.signo(",") {
                // «LIMIT desde, cuántos».
                salto = limite.replace(self.simple()?);
            } else if self.si("OFFSET") {
                salto = Some(self.simple()?);
            }
        }
        if let Some(t) = partes.iter_mut().find_map(|(p, _)| p.tope.take()) {
            if partes.len() > 1 || limite.is_some() {
                return malo("TOP no se puede usar junto con UNION o LIMIT. Escribe LIMIT y el número al final de la consulta.");
            }
            limite = Some(t);
        }
        self.fondo -= 1;
        Ok(Lectura { partes, orden, limite, salto })
    }

    fn parte(&mut self) -> Resultado<Parte> {
        self.pedir("SELECT")?;
        let distintos = self.si("DISTINCT");
        let mut tope = None;
        if self.es("TOP") && matches!(self.l.get(self.i + 1), Some(Pieza::Numero(_))) {
            self.i += 1;
            tope = Some(self.simple()?);
        }
        let mut salidas = vec![];
        loop {
            if self.signo("*") {
                salidas.push(Salida::Todo(None));
            } else if let (Pieza::Nombre(n, _) | Pieza::Dobles(n), Some(Pieza::Signo(".")), Some(Pieza::Signo("*"))) = (self.p(), self.l.get(self.i + 1), self.l.get(self.i + 2)) {
                salidas.push(Salida::Todo(Some(n.clone())));
                self.i += 3;
            } else {
                let e = Self::como_campo(self.expresion()?);
                let alias = if self.si("AS") || self.hay_nombre() {
                    Some(self.nombre("el nombre de la columna")?)
                } else {
                    None
                };
                salidas.push(Salida::Una(e, alias));
            }
            if !self.signo(",") {
                break;
            }
        }
        let mut fuentes: Vec<Fuente> = vec![];
        if self.si("FROM") {
            fuentes.push(self.fuente()?);
            loop {
                // «FROM a, b» es lo mismo que unirlas todas con todas y elegir después con WHERE.
                if self.signo(",") {
                    let mut f = self.fuente()?;
                    f.union = Some(("CROSS", None));
                    fuentes.push(f);
                    continue;
                }
                let union = match () {
                    _ if self.es("FULL") => return malo("FULL JOIN no vale en todas las bases. Usa LEFT JOIN y UNION."),
                    _ if self.si("LEFT") => "LEFT",
                    _ if self.si("RIGHT") => "RIGHT",
                    _ if self.si("CROSS") => "CROSS",
                    _ if self.si("INNER") || self.es("JOIN") => "INNER",
                    _ => break,
                };
                if matches!(union, "LEFT" | "RIGHT") {
                    self.si("OUTER");
                }
                self.pedir("JOIN")?;
                let mut f = self.fuente()?;
                let mut con = None;
                if union != "CROSS" {
                    self.pedir("ON")?;
                    con = Some(self.expresion()?);
                }
                f.union = Some((union, con));
                fuentes.push(f);
            }
        }
        let donde = self.donde()?;
        let mut grupos = vec![];
        if self.si("GROUP") {
            self.pedir("BY")?;
            grupos = self.lista()?.into_iter().map(Self::como_campo).collect();
        }
        let teniendo = if self.si("HAVING") { Some(self.expresion()?) } else { None };
        Ok(Parte { distintos, tope, salidas, fuentes, donde, grupos, teniendo })
    }

    fn fuente(&mut self) -> Resultado<Fuente> {
        if matches!(self.p(), Pieza::Signo("(")) {
            return malo("Después de FROM y JOIN va el nombre de una tabla. Si necesitas una consulta, guárdala en la base y usa su nombre.");
        }
        let tabla = self.nombre("la tabla")?;
        let con_alias = self.si("AS") || self.hay_nombre();
        let alias = if con_alias { self.nombre("el otro nombre de la tabla")? } else { tabla.clone() };
        Ok(Fuente { tabla, alias, union: None })
    }

    fn lista(&mut self) -> Resultado<Vec<Expr>> {
        let mut r = vec![self.expresion()?];
        while self.signo(",") {
            r.push(self.expresion()?);
        }
        Ok(r)
    }

    // ---- Expresiones ----

    fn bajar(&mut self) -> Resultado<()> {
        self.fondo += 1;
        if self.fondo > FONDO { malo("La consulta tiene demasiadas partes unas dentro de otras.") } else { Ok(()) }
    }
    fn contar(&mut self) -> Resultado<()> {
        self.operaciones += 1;
        if self.operaciones > OPERACIONES { malo("La consulta tiene demasiadas operaciones. Divídela en varias.") } else { Ok(()) }
    }
    fn expresion(&mut self) -> Resultado<Expr> {
        self.bajar()?;
        let mut a = self.y()?;
        while self.si("OR") {
            self.contar()?;
            a = Expr::Op("OR", a.into(), self.y()?.into());
        }
        self.fondo -= 1;
        Ok(a)
    }
    fn y(&mut self) -> Resultado<Expr> {
        let mut a = self.no()?;
        while self.si("AND") {
            self.contar()?;
            a = Expr::Op("AND", a.into(), self.no()?.into());
        }
        Ok(a)
    }
    fn no(&mut self) -> Resultado<Expr> {
        if self.si("NOT") {
            self.bajar()?;
            let e = self.no()?;
            self.fondo -= 1;
            return Ok(Expr::No(e.into()));
        }
        self.comparacion()
    }
    fn comparacion(&mut self) -> Resultado<Expr> {
        let mut a = self.suma()?;
        let compara = matches!(self.p(), Pieza::Signo("=" | "<>" | "!=" | "<" | "<=" | ">" | ">=")) || ["IS", "NOT", "IN", "BETWEEN", "LIKE"].iter().any(|p| self.es(p));
        if compara {
            a = Self::como_campo(a);
        }
        if self.si("IS") {
            let no = self.si("NOT");
            self.pedir("NULL")?;
            return Ok(Expr::EsNulo(a.into(), no));
        }
        let no = self.si("NOT");
        if self.si("IN") {
            self.pedir_signo("(")?;
            let r = if self.es("SELECT") { Expr::EnConsulta(a.into(), self.lectura()?.into(), no) } else { Expr::En(a.into(), self.lista()?, no) };
            self.pedir_signo(")")?;
            return Ok(r);
        }
        if self.si("BETWEEN") {
            let desde = self.suma()?;
            self.pedir("AND")?;
            return Ok(Expr::Entre(a.into(), desde.into(), self.suma()?.into(), no));
        }
        if self.si("LIKE") {
            return Ok(Expr::Como(a.into(), self.suma()?.into(), no));
        }
        if no {
            return malo(format!("Después de NOT va IN, LIKE o BETWEEN, y aquí hay {}.", self.que_hay()));
        }
        for (s, op) in [("=", "="), ("<>", "<>"), ("!=", "<>"), ("<=", "<="), (">=", ">="), ("<", "<"), (">", ">")] {
            if self.signo(s) {
                return Ok(Expr::Op(op, a.into(), self.suma()?.into()));
            }
        }
        Ok(a)
    }
    fn suma(&mut self) -> Resultado<Expr> {
        let mut a = self.producto()?;
        'mas: loop {
            for s in ["+", "-", "||"] {
                if self.signo(s) {
                    self.contar()?;
                    a = Expr::Op(s, a.into(), self.producto()?.into());
                    continue 'mas;
                }
            }
            return Ok(a);
        }
    }
    fn producto(&mut self) -> Resultado<Expr> {
        let mut a = self.con_signo()?;
        'mas: loop {
            for s in ["*", "/", "%"] {
                if self.signo(s) {
                    self.contar()?;
                    a = Expr::Op(s, a.into(), self.con_signo()?.into());
                    continue 'mas;
                }
            }
            return Ok(a);
        }
    }
    fn con_signo(&mut self) -> Resultado<Expr> {
        if self.signo("-") {
            return Ok(Expr::Menos(self.simple()?.into()));
        }
        self.signo("+");
        self.simple()
    }
    fn simple(&mut self) -> Resultado<Expr> {
        let p = self.p().clone();
        self.i += 1;
        Ok(match p {
            Pieza::Numero(n) => Expr::Numero(n),
            Pieza::Texto(t) => Expr::Texto(t, false),
            Pieza::Dobles(t) => {
                if self.signo(".") { Expr::Campo(Some(t), self.nombre("el campo")?) } else { Expr::Texto(t, true) }
            }
            Pieza::Dato => {
                self.datos += 1;
                Expr::Dato(self.datos - 1)
            }
            Pieza::Signo("(") => {
                let e = if self.es("SELECT") { Expr::Sub(self.lectura()?.into()) } else { self.expresion()? };
                self.pedir_signo(")")?;
                e
            }
            Pieza::Nombre(n, comillas) => {
                let m = n.to_uppercase();
                match m.as_str() {
                    _ if comillas => {}
                    "NULL" => return Ok(Expr::Nulo),
                    "TRUE" => return Ok(Expr::Logico(true)),
                    "FALSE" => return Ok(Expr::Logico(false)),
                    "CURRENT_DATE" | "CURRENT_TIMESTAMP" => {
                        if self.signo("(") {
                            self.pedir_signo(")")?;
                        }
                        return Ok(Expr::Funcion(m, false, vec![]));
                    }
                    "EXISTS" => {
                        self.pedir_signo("(")?;
                        let c = self.lectura()?;
                        self.pedir_signo(")")?;
                        return Ok(Expr::Existe(c.into()));
                    }
                    "CASE" => return self.caso(),
                    _ => {}
                }
                if !comillas && self.signo("(") {
                    let distintos = self.si("DISTINCT");
                    let datos = if (m == "COUNT" && self.signo("*")) || matches!(self.p(), Pieza::Signo(")")) { vec![] } else { self.lista()? };
                    self.pedir_signo(")")?;
                    return Self::funcion(&m, distintos, datos);
                }
                if !comillas && RESERVADAS.contains(&m.as_str()) {
                    self.i -= 1;
                    return malo(format!("En la consulta falta algo antes de {}.", self.que_hay()));
                }
                if self.signo(".") { Expr::Campo(Some(n), self.nombre("el campo")?) } else { Expr::Campo(None, n) }
            }
            _ => {
                self.i -= 1;
                return malo(format!("En la consulta falta algo antes de {}.", self.que_hay()));
            }
        })
    }
    /// Cada base llama a algunas cosas a su manera: aquí quedan todas igual.
    fn funcion(f: &str, distintos: bool, mut l: Vec<Expr>) -> Resultado<Expr> {
        let numero = |n: &str| Expr::Numero(n.into());
        let f = match (nombre_comun(f), l.len()) {
            ("DATE", 0) => "CURRENT_DATE",
            ("IIF" | "IF", 3) => {
                let (otro, v) = (l.pop().unwrap(), l.pop().unwrap());
                return Ok(Expr::Caso(vec![(l.pop().unwrap(), v)], Some(otro.into())));
            }
            ("ISNULL", 1) => return Ok(Expr::EsNulo(Self::como_campo(l.pop().unwrap()).into(), false)),
            ("ISNULL", 2) => "COALESCE",
            ("LEFT", 2) => {
                l.insert(1, numero("1"));
                "SUBSTR"
            }
            // «DATEDIFF(hasta, desde)»: los días que hay, como en MariaDB.
            ("DATEDIFF", 2) => {
                l.reverse();
                l.insert(0, Expr::Texto("d".into(), false));
                "DATEDIFF"
            }
            (f, _) => f,
        };
        match f {
            "DATEADD" | "DATEDIFF" => {
                // La medida puede ir sin comillas: DATEADD(month, 1, fecha).
                if let Some(Expr::Campo(None, n)) = l.first().cloned() {
                    l[0] = Expr::Texto(n, false);
                }
            }
            // En estas, un primer dato fijo es normal. En las demás no: será un campo.
            "CONCAT" | "COALESCE" => {}
            _ => {
                if let Some(a) = l.first_mut() {
                    *a = Self::como_campo(a.clone());
                }
            }
        }
        Ok(Expr::Funcion(f.into(), distintos, l))
    }
    fn caso(&mut self) -> Resultado<Expr> {
        let que = if self.es("WHEN") { None } else { Some(self.expresion()?) };
        let mut r = vec![];
        while self.si("WHEN") {
            let mut c = self.expresion()?;
            if let Some(q) = &que {
                if contiene_dato(q) {
                    return malo("Entre CASE y WHEN no puede haber un «?». Escribe CASE WHEN con la condición entera.");
                }
                c = Expr::Op("=", q.clone().into(), c.into());
            }
            self.pedir("THEN")?;
            r.push((c, self.expresion()?));
        }
        if r.is_empty() {
            return malo("Después de CASE falta WHEN.");
        }
        let otro = if self.si("ELSE") { Some(self.expresion()?.into()) } else { None };
        self.pedir("END")?;
        Ok(Expr::Caso(r, otro))
    }
}

fn contiene_dato(e: &Expr) -> bool {
    let c = contiene_dato;
    match e {
        Expr::Dato(_) => true,
        Expr::Op(_, a, b) | Expr::Como(a, b, _) => c(a) || c(b),
        Expr::No(a) | Expr::Menos(a) | Expr::EsNulo(a, _) => c(a),
        Expr::En(a, l, _) => c(a) || l.iter().any(c),
        Expr::Entre(a, b, d, _) => c(a) || c(b) || c(d),
        Expr::Caso(l, o) => l.iter().any(|(a, b)| c(a) || c(b)) || o.as_deref().is_some_and(c),
        Expr::Funcion(_, _, l) => l.iter().any(c),
        // Una consulta de dentro: por si acaso.
        Expr::EnConsulta(..) | Expr::Existe(_) | Expr::Sub(_) => true,
        _ => false,
    }
}

// ---- Escribirlo para cada motor ----

/// Tablas que se ven desde una consulta.
struct Ambito<'a> {
    fuentes: Vec<(String, &'a Tabla)>,
    /// Se está dentro de un SUM, un COUNT…
    en_total: bool,
    /// Aquí no puede haber totales.
    sin_totales: bool,
    con_totales: bool,
    /// Campos usados fuera de los totales.
    sueltos: Vec<(String, String)>,
}

struct Escritor<'a> {
    motor: Motor,
    esquema: &'a [Tabla],
    /// Sin valores, solo se comprueba.
    valores: Option<&'a [Value]>,
    parametros: Vec<Parametro>,
    ambitos: Vec<Ambito<'a>>,
    /// Tabla que se está cambiando: no se puede leer a la vez.
    destino: Option<String>,
    /// La consulta siguiente va detrás de IN: en MariaDB, sus textos salen en minúsculas.
    en_minusculas: bool,
}

/// Una expresión ya escrita y el campo al que se parece. Sin él, vale con cualquier cosa.
type Escrita = (String, Option<Columna>);

fn de_tipo(motor: Motor, tipo: Tipo, nombre: &str) -> Columna {
    let nativo = match (motor, tipo) {
        (Motor::Postgres, Tipo::Decimal) => "numeric",
        (Motor::Postgres, Tipo::Texto | Tipo::TextoLargo) => "text",
        (m, t) => sql::tipo_sql(m, t).unwrap_or("text"),
    };
    Columna { nombre: nombre.into(), tipo, nativo: nativo.into(), ..Columna::default() }
}

#[derive(PartialEq, Clone, Copy)]
enum Clase {
    Texto,
    Numero,
    Logico,
    Fecha,
    Otra,
}
fn clase(t: Tipo) -> Clase {
    match t {
        Tipo::Texto | Tipo::TextoLargo => Clase::Texto,
        Tipo::Entero | Tipo::Decimal => Clase::Numero,
        Tipo::Booleano => Clase::Logico,
        Tipo::Fecha | Tipo::FechaHora => Clase::Fecha,
        Tipo::Otro => Clase::Otra,
    }
}
fn encajan(a: &Option<Columna>, b: &Option<Columna>) -> bool {
    match (a, b) {
        (Some(a), Some(b)) => clase(a.tipo) == clase(b.tipo) || a.tipo == Tipo::Otro || b.tipo == Tipo::Otro,
        _ => true,
    }
}
fn es_clase(a: &Option<Columna>, c: Clase) -> bool {
    a.as_ref().is_none_or(|a| clase(a.tipo) == c || a.tipo == Tipo::Otro)
}
fn describir(c: &Option<Columna>) -> String {
    let Some(c) = c else { return "un dato".into() };
    let que = match clase(c.tipo) {
        Clase::Texto => "un texto",
        Clase::Numero => "un número",
        Clase::Logico => "un sí o no",
        Clase::Fecha => "una fecha",
        Clase::Otra => "un dato propio de la base",
    };
    if c.nombre.is_empty() { que.into() } else { format!("«{}», que es {que}", c.nombre) }
}
fn buscar<'t, T>(lista: &'t [T], nombre: &str, de: impl Fn(&T) -> &str) -> Option<&'t T> {
    let bajo = nombre.to_lowercase();
    lista.iter().find(|t| de(t) == nombre).or_else(|| lista.iter().find(|t| de(t).to_lowercase() == bajo))
}
fn campo_de<'t>(t: &'t Tabla, nombre: &str) -> Resultado<&'t Columna> {
    buscar(&t.columnas, nombre, |c| &c.nombre).ok_or_else(|| Error::Invalido(format!("La tabla «{}» no tiene el campo «{nombre}».", t.nombre)))
}

impl<'a> Escritor<'a> {
    fn new(motor: Motor, esquema: &'a [Tabla], valores: Option<&'a [Value]>) -> Self {
        Self { motor, esquema, valores, parametros: vec![], ambitos: vec![], destino: None, en_minusculas: false }
    }
    fn tipo(&self, t: Tipo) -> Option<Columna> {
        Some(de_tipo(self.motor, t, ""))
    }
    fn tabla(&self, nombre: &str) -> Resultado<&'a Tabla> {
        buscar(self.esquema, nombre, |t| &t.nombre).ok_or_else(|| Error::Invalido(format!("La tabla «{nombre}» no existe.")))
    }
    fn ambito(&mut self) -> &mut Ambito<'a> {
        self.ambitos.last_mut().expect("siempre hay una consulta")
    }

    fn orden(mut self, o: &Orden) -> Resultado<(Consulta, Vec<Columna>)> {
        let (sql, columnas) = match o {
            Orden::Leer(l) => self.lectura(l, true)?,
            Orden::Insertar { tabla, campos, filas, lectura } => (self.insertar(tabla, campos, filas, lectura.as_ref())?, vec![]),
            Orden::Cambiar { tabla, cambios, donde } => {
                let t = self.para_cambiar(tabla)?;
                let mut partes: Vec<(String, String)> = vec![];
                for (n, e) in cambios {
                    let c = campo_de(t, n)?;
                    if partes.iter().any(|(o, _)| *o == c.nombre) {
                        return malo(format!("El campo «{}» se cambia dos veces.", c.nombre));
                    }
                    self.ambito().sueltos.clear();
                    let v = self.para(c, e)?;
                    // MariaDB vería aquí el valor ya cambiado y las demás, el anterior.
                    let usados = std::mem::take(&mut self.ambito().sueltos);
                    if let Some((o, _)) = partes.iter().find(|(o, _)| usados.iter().any(|(_, u)| u == o)) {
                        return malo(format!("«{}» se calcula con «{o}», que se cambia antes en la misma orden. Pon antes «{}».", c.nombre, c.nombre));
                    }
                    partes.push((c.nombre.clone(), v));
                }
                let cambios: Vec<_> = partes.iter().map(|(n, v)| format!("{} = {v}", id(n))).collect();
                (format!("UPDATE {} SET {}{}", id(&t.nombre), cambios.join(", "), self.donde(donde.as_ref())?), vec![])
            }
            Orden::Borrar { tabla, donde } => {
                let t = self.para_cambiar(tabla)?;
                (format!("DELETE FROM {}{}", id(&t.nombre), self.donde(donde.as_ref())?), vec![])
            }
        };
        Ok((Consulta { sql, parametros: self.parametros }, columnas))
    }

    fn para_cambiar(&mut self, tabla: &str) -> Resultado<&'a Tabla> {
        let t = self.tabla(tabla)?;
        if t.vista {
            return malo(format!("«{}» es una consulta: sus registros no se pueden cambiar.", t.nombre));
        }
        self.destino = Some(t.nombre.clone());
        self.ambitos.push(Ambito { fuentes: vec![(t.nombre.clone(), t)], en_total: false, sin_totales: true, con_totales: false, sueltos: vec![] });
        Ok(t)
    }

    /// Una expresión que se guarda en un campo.
    fn para(&mut self, c: &Columna, e: &Expr) -> Resultado<String> {
        if matches!(e, Expr::Nulo) && (c.obligatoria || c.clave) {
            return malo(format!("El campo «{}» es obligatorio: no puede quedar vacío.", c.nombre));
        }
        let c = Columna { nativo: if c.nativo.is_empty() { de_tipo(self.motor, c.tipo, "").nativo } else { c.nativo.clone() }, ..c.clone() };
        let (s, t) = self.expresion(e, Some(&c))?;
        if !encajan(&Some(c.clone()), &t) {
            return malo(format!("No se puede guardar {} en {}.", describir(&t), describir(&Some(c))));
        }
        // Los servidores aplican solos la medida del campo; en SQLite hay que hacerlo aquí.
        if self.motor == Motor::Sqlite
            && c.tipo == Tipo::Decimal
            && !matches!(e, Expr::Nulo)
            && let Some((n, d)) = sql::medida(&c.nativo)
        {
            let s = if (n, d) == sql::MEDIDA { s } else { format!("ROUND(({s}) * 1.0000000000000004, {d})") };
            // `json` con algo que no lo es detiene la orden: no hay otra forma de dar un error dentro de una expresión.
            return Ok(format!("CASE WHEN ABS({s}) >= 1e{} THEN json('no cabe') ELSE {s} END", (n - d).min(15)));
        }
        Ok(s)
    }

    fn insertar(&mut self, tabla: &str, campos: &[String], filas: &[Vec<Expr>], lectura: Option<&Lectura>) -> Resultado<String> {
        let t = self.para_cambiar(tabla)?;
        // Los valores no pueden citar los campos de la propia tabla.
        self.ambito().fuentes.clear();
        let mut columnas: Vec<&Columna> = vec![];
        for n in campos {
            let c = campo_de(t, n)?;
            if columnas.iter().any(|o| o.nombre == c.nombre) {
                return malo(format!("El campo «{}» está dos veces.", c.nombre));
            }
            columnas.push(c);
        }
        if let Some(c) = t.columnas.iter().find(|c| (c.obligatoria || c.clave) && !c.automatica && c.predeterminado.is_none() && !columnas.iter().any(|o| o.nombre == c.nombre)) {
            return malo(format!("Falta el campo «{}», que es obligatorio en «{}».", c.nombre, t.nombre));
        }
        let nombres: Vec<_> = columnas.iter().map(|c| id(&c.nombre)).collect();
        let cabeza = format!("INSERT INTO {} ({})", id(&t.nombre), nombres.join(", "));
        if let Some(l) = lectura {
            self.ambitos.clear();
            self.destino = None;
            let (s, salen) = self.lectura(l, false)?;
            if salen.len() != columnas.len() {
                return malo(format!("Hay {} campos y la consulta da {} columnas.", columnas.len(), salen.len()));
            }
            for (c, s) in columnas.iter().zip(&salen) {
                let (c, s) = (Some((*c).clone()), Some(s.clone()));
                if !encajan(&c, &s) {
                    return malo(format!("No se puede guardar {} en {}.", describir(&s), describir(&c)));
                }
            }
            return Ok(format!("{cabeza} {s}"));
        }
        let mut grupos = vec![];
        for f in filas {
            if f.len() != columnas.len() {
                return malo(format!("Hay {} campos y {} valores.", columnas.len(), f.len()));
            }
            let v = columnas.iter().zip(f).map(|(c, e)| self.para(c, e)).collect::<Resultado<Vec<_>>>()?;
            grupos.push(format!("({})", v.join(", ")));
        }
        Ok(format!("{cabeza} VALUES {}", grupos.join(", ")))
    }

    fn condicion(&mut self, e: &Expr, donde: &str) -> Resultado<String> {
        let (s, t) = self.expresion(e, None)?;
        if t.as_ref().is_none_or(|t| t.tipo != Tipo::Booleano) {
            return malo(format!("Lo que va en {donde} tiene que ser una condición, como saldo > 0."));
        }
        Ok(s)
    }
    fn donde(&mut self, e: Option<&Expr>) -> Resultado<String> {
        let Some(e) = e else { return Ok(String::new()) };
        let antes = std::mem::replace(&mut self.ambito().sin_totales, true);
        let s = self.condicion(e, "WHERE")?;
        self.ambito().sin_totales = antes;
        Ok(format!(" WHERE {s}"))
    }

    // ---- SELECT ----

    /// `fuera`: es la consulta entera, y sus columnas se leen como texto.
    fn lectura(&mut self, l: &Lectura, fuera: bool) -> Resultado<(String, Vec<Columna>)> {
        let bajar = std::mem::take(&mut self.en_minusculas);
        // Con DISTINCT o UNION solo se puede ordenar por lo que sale, y por su valor, no por su texto.
        let envuelta = l.partes.len() > 1 || (l.partes[0].0.distintos && (fuera || !l.orden.is_empty()));
        if !envuelta {
            let (s, columnas) = self.parte(&l.partes[0].0, fuera, Some(l), bajar)?;
            return Ok((s, columnas));
        }
        let mut s = String::new();
        let mut columnas: Vec<Columna> = vec![];
        for (i, (p, todo)) in l.partes.iter().enumerate() {
            let (texto, suyas) = self.parte(p, false, None, bajar)?;
            if i == 0 {
                columnas = suyas;
            } else {
                if suyas.len() != columnas.len() {
                    return malo("Las consultas que se unen con UNION deben dar el mismo número de columnas.");
                }
                for (a, b) in columnas.iter_mut().zip(suyas) {
                    if !encajan(&Some(a.clone()), &Some(b.clone())) {
                        return malo(format!("En UNION, la columna «{}» es de tipos distintos en cada consulta.", a.nombre));
                    }
                    if b.tipo == Tipo::Decimal || b.tipo == Tipo::FechaHora {
                        a.tipo = b.tipo;
                    }
                }
                s.push_str(if *todo { " UNION ALL " } else { " UNION " });
            }
            s.push_str(&texto);
        }
        let salen: Vec<_> = columnas.iter().map(|c| self.sale(&format!("q.{}", id(&c.nombre)), fuera)).collect();
        let mut orden = vec![];
        for (e, baja) in &l.orden {
            let c = match e {
                Expr::Numero(n) => n.parse::<usize>().ok().and_then(|n| columnas.get(n.wrapping_sub(1))),
                Expr::Campo(None, n) => buscar(&columnas, n, |c| &c.nombre),
                _ => None,
            };
            let Some(c) = c else { return malo("Con DISTINCT o UNION solo se puede ordenar por las columnas que salen, con su nombre.") };
            orden.push(self.ordenar(&format!("q.{}", id(&c.nombre)), c.tipo, *baja));
        }
        let orden = if orden.is_empty() { String::new() } else { format!(" ORDER BY {}", orden.join(", ")) };
        let limite = self.limite(l)?;
        Ok((format!("SELECT {} FROM ({s}) AS q{orden}{limite}", salen.join(", ")), columnas))
    }
    fn sale(&self, s: &str, fuera: bool) -> String {
        if fuera { format!("CAST({s} AS {})", texto_en(self.motor)) } else { s.into() }
    }
    /// El orden del diccionario español. En PostgreSQL, el de la base: no todas las instalaciones tienen otro.
    fn alfabetico(&self, s: &str) -> String {
        match self.motor {
            Motor::Sqlite => format!("{s} COLLATE VCARF"),
            Motor::Mariadb => format!("CONVERT({s} USING utf8mb4) COLLATE utf8mb4_spanish_ci"),
            Motor::Postgres => s.into(),
        }
    }
    /// Un dato que se agrupa o se busca repetido: «Ana», «ANA» y «aná» son tres en todos los motores.
    fn distinto(&self, s: String, tipo: Tipo) -> String {
        if self.motor == Motor::Mariadb && clase(tipo) == Clase::Texto { sql::tal_cual(&s) } else { s }
    }
    /// Los vacíos van primero, y las mayúsculas no cuentan, en todos los motores.
    fn ordenar(&self, s: &str, tipo: Tipo, baja: bool) -> String {
        let s = if clase(tipo) == Clase::Texto { self.alfabetico(s) } else { s.into() };
        let nulos = match (self.motor == Motor::Postgres, baja) {
            (true, false) => " NULLS FIRST",
            (true, true) => " NULLS LAST",
            _ => "",
        };
        format!("{s}{}{nulos}", if baja { " DESC" } else { "" })
    }
    fn limite(&self, l: &Lectura) -> Resultado<String> {
        let numero = |e: &Expr, que: &str| -> Resultado<u32> {
            let v = match e {
                Expr::Numero(n) => n.clone(),
                Expr::Dato(i) => match self.valores.map(|v| &v[*i]) {
                    None => return Ok(1),
                    Some(Value::String(s)) => s.clone(),
                    Some(v) => v.to_string(),
                },
                _ => String::new(),
            };
            v.trim().parse().map_err(|_| Error::Invalido(format!("Después de {que} va un número entero.")))
        };
        let mut s = String::new();
        if let Some(e) = &l.limite {
            s = format!(" LIMIT {}", numero(e, "LIMIT")?);
        }
        if let Some(e) = &l.salto {
            s.push_str(&format!(" OFFSET {}", numero(e, "OFFSET")?));
        }
        Ok(s)
    }

    /// Un SELECT. Con `cola`, lleva también su orden y su límite.
    fn parte(&mut self, p: &Parte, fuera: bool, cola: Option<&Lectura>, bajar: bool) -> Resultado<(String, Vec<Columna>)> {
        let mut fuentes: Vec<(String, &'a Tabla)> = vec![];
        for f in &p.fuentes {
            let t = self.tabla(&f.tabla)?;
            if self.destino.as_ref() == Some(&t.nombre) {
                return malo(format!("No se puede leer «{}» dentro de la orden que la cambia: no vale en todas las bases.", t.nombre));
            }
            if fuentes.iter().any(|(a, _)| a.to_lowercase() == f.alias.to_lowercase()) {
                return malo(format!("«{}» está dos veces: dale otro nombre a una, como en {} AS otra.", f.alias, f.tabla));
            }
            fuentes.push((f.alias.clone(), t));
        }
        self.ambitos.push(Ambito { fuentes: vec![], en_total: false, sin_totales: false, con_totales: false, sueltos: vec![] });

        // Las columnas se escriben antes que FROM, pero ven ya todas las tablas.
        self.ambito().fuentes = fuentes.clone();
        let (mut salen, mut columnas): (Vec<String>, Vec<Columna>) = (vec![], vec![]);
        let mut sueltos = vec![];
        for s in &p.salidas {
            match s {
                Salida::Todo(de) => {
                    let suyas: Vec<_> = match de {
                        Some(n) => vec![buscar(&fuentes, n, |f| &f.0).ok_or_else(|| Error::Invalido(format!("«{n}» no está entre las tablas de la consulta.")))?.clone()],
                        None => fuentes.clone(),
                    };
                    if suyas.is_empty() {
                        return malo("Con «*» hace falta FROM y una tabla.");
                    }
                    for (alias, t) in suyas {
                        for c in &t.columnas {
                            let e = format!("{}.{}", id(&alias), id(&c.nombre));
                            sueltos.push((e.clone(), vec![(e.clone(), c.nombre.clone())]));
                            salen.push(e);
                            columnas.push(Columna { nombre: c.nombre.clone(), tipo: c.tipo, nativo: c.nativo.clone(), ..Columna::default() });
                        }
                    }
                }
                Salida::Una(e, alias) => {
                    self.ambito().sueltos.clear();
                    let (s, t) = self.expresion(e, None)?;
                    let usados = std::mem::take(&mut self.ambito().sueltos);
                    sueltos.push((s.clone(), usados));
                    let nombre = match (alias, e) {
                        (Some(a), _) => a.clone(),
                        (None, Expr::Campo(..)) => t.as_ref().map(|t| t.nombre.clone()).unwrap_or_default(),
                        (None, _) => format!("columna{}", salen.len() + 1),
                    };
                    columnas.push(Columna { nombre, ..t.unwrap_or_else(|| de_tipo(self.motor, Tipo::Texto, "")) });
                    salen.push(s);
                }
            }
        }
        for (i, c) in columnas.iter().enumerate() {
            if columnas[..i].iter().any(|o| o.nombre.to_lowercase() == c.nombre.to_lowercase()) {
                return malo(format!("Hay dos columnas que se llaman «{}». Dale otro nombre a una con AS.", c.nombre));
            }
        }
        let lista: Vec<_> = salen.iter().zip(&columnas).map(|(s, c)| match clase(c.tipo) {
            _ if fuera => self.sale(s, true),
            // Detrás de IN, los textos se comparan sin mirar mayúsculas.
            Clase::Texto if bajar => format!("{} AS {}", sql::en_minusculas(s), id(&c.nombre)),
            // Sin orden propio, es una parte de un DISTINCT o un UNION.
            _ if cola.is_none() => format!("{} AS {}", self.distinto(s.clone(), c.tipo), id(&c.nombre)),
            _ => format!("{s} AS {}", id(&c.nombre)),
        }).collect();
        let mut s = format!("SELECT {}{}", if p.distintos { "DISTINCT " } else { "" }, lista.join(", "));

        for (i, f) in p.fuentes.iter().enumerate() {
            let t = fuentes[i].1;
            let nombre = format!("{} AS {}", id(&t.nombre), id(&f.alias));
            match &f.union {
                None => s.push_str(&format!(" FROM {nombre}")),
                Some((_, None)) => s.push_str(&format!(" CROSS JOIN {nombre}")),
                Some((union, Some(e))) => {
                    // Cada unión solo ve las tablas que ya han salido.
                    self.ambito().fuentes = fuentes[..=i].to_vec();
                    let antes = std::mem::replace(&mut self.ambito().sin_totales, true);
                    let c = self.condicion(e, "ON")?;
                    self.ambito().sin_totales = antes;
                    s.push_str(&format!(" {union} JOIN {nombre} ON {c}"));
                }
            }
        }
        self.ambito().fuentes = fuentes;
        s.push_str(&self.donde(p.donde.as_ref())?);
        let (mut grupos, mut escritos) = (vec![], vec![]);
        if !p.grupos.is_empty() {
            self.ambito().sin_totales = true;
            for g in &p.grupos {
                if matches!(g, Expr::Numero(_)) || contiene_dato(g) {
                    return malo("En GROUP BY van campos o cálculos con ellos.");
                }
                let (s, c) = self.expresion(g, None)?;
                escritos.push(c.map_or(s.clone(), |c| self.distinto(s.clone(), c.tipo)));
                grupos.push(s);
            }
            self.ambito().sin_totales = false;
            s.push_str(&format!(" GROUP BY {}", escritos.join(", ")));
        }
        self.ambito().sueltos.clear();
        if let Some(h) = &p.teniendo {
            let c = self.condicion(h, "HAVING")?;
            let usados = std::mem::take(&mut self.ambito().sueltos);
            sueltos.push((c.clone(), usados));
            s.push_str(&format!(" HAVING {c}"));
        }
        if let Some(l) = cola {
            let mut orden = vec![];
            for (e, baja) in &l.orden {
                // Por el número o el nombre de una columna que sale, o por cualquier otra cosa.
                let cual = match e {
                    Expr::Numero(n) => Some(n.parse::<usize>().ok().filter(|n| (1..=p.salidas.len()).contains(n)).ok_or_else(|| Error::Invalido(format!("No hay una columna {n} por la que ordenar.")))? - 1),
                    Expr::Campo(None, n) => p.salidas.iter().position(|s| matches!(s, Salida::Una(_, Some(a)) if a.to_lowercase() == n.to_lowercase())),
                    _ => None,
                };
                let e = match cual.map(|i| &p.salidas[i]) {
                    Some(Salida::Una(e, _)) => e,
                    Some(Salida::Todo(_)) => return malo("Para ordenar, escribe el nombre del campo."),
                    None => e,
                };
                self.ambito().sueltos.clear();
                let (s, t) = self.expresion(e, None)?;
                let usados = std::mem::take(&mut self.ambito().sueltos);
                sueltos.push((s.clone(), usados));
                orden.push(self.ordenar(&s, t.map_or(Tipo::Otro, |t| t.tipo), *baja));
            }
            if !orden.is_empty() {
                s.push_str(&format!(" ORDER BY {}", orden.join(", ")));
            }
            s.push_str(&self.limite(l)?);
        }
        let a = self.ambitos.pop().expect("la de esta consulta");
        if a.con_totales || !grupos.is_empty() {
            for (e, usados) in &sueltos {
                if grupos.contains(e) {
                    continue;
                }
                if let Some((_, n)) = usados.iter().find(|(u, _)| !grupos.contains(u)) {
                    return malo(format!("«{n}» tiene que estar en GROUP BY o dentro de un total, como SUM o MAX."));
                }
            }
        } else if p.teniendo.is_some() {
            return malo("HAVING es para condiciones con totales, como SUM(total) > 100. Para las demás, usa WHERE.");
        }
        Ok((s, columnas))
    }

    // ---- Expresiones ----

    fn campo(&mut self, de: Option<&str>, n: &str) -> Resultado<Escrita> {
        // Una consulta de dentro ve también las tablas de las de fuera.
        for k in (0..self.ambitos.len()).rev() {
            let a = &self.ambitos[k];
            let mut hallados = vec![];
            for (alias, t) in &a.fuentes {
                if de.is_some_and(|d| d.to_lowercase() != alias.to_lowercase()) {
                    continue;
                }
                match buscar(&t.columnas, n, |c| &c.nombre) {
                    Some(c) => hallados.push((alias.clone(), c)),
                    None if de.is_some() => return malo(format!("La tabla «{}» no tiene el campo «{n}».", t.nombre)),
                    None => {}
                }
            }
            if hallados.len() > 1 {
                return malo(format!("El campo «{n}» está en varias tablas: escribe delante la suya, como en {}.{n}.", hallados[0].0));
            }
            if let Some((alias, c)) = hallados.pop() {
                let s = format!("{}.{}", id(&alias), id(&c.nombre));
                let c = Columna { nombre: c.nombre.clone(), tipo: c.tipo, nativo: c.nativo.clone(), ..Columna::default() };
                let a = &mut self.ambitos[k];
                if !a.en_total {
                    a.sueltos.push((s.clone(), c.nombre.clone()));
                }
                return Ok((s, Some(c)));
            }
        }
        match de {
            Some(d) => malo(format!("«{d}» no está entre las tablas de la consulta.")),
            None => {
                let tablas: Vec<_> = self.ambitos.iter().flat_map(|a| &a.fuentes).map(|(_, t)| format!("«{}»", t.nombre)).collect();
                if tablas.is_empty() {
                    return malo(format!("«{n}» no se puede usar aquí. Si es un texto, va entre comillas simples: '{n}'."));
                }
                malo(format!("El campo «{n}» no existe en {}. Si es un texto, va entre comillas simples: '{n}'.", tablas.join(" ni en ")))
            }
        }
    }

    /// Un valor suelto, con la forma que tiene el campo con el que se usa.
    fn valor(&mut self, v: &Value, como: Option<&Columna>, dato: Option<usize>) -> Resultado<Escrita> {
        let propio = match v {
            Value::Number(_) => Some(Tipo::Decimal),
            Value::Bool(_) => Some(Tipo::Booleano),
            _ => None,
        };
        let mut c = match (como, propio) {
            (Some(c), _) => c.clone(),
            (None, Some(t)) => de_tipo(self.motor, t, ""),
            (None, None) => de_tipo(self.motor, Tipo::Texto, ""),
        };
        if c.nombre.is_empty() {
            c.nombre = dato.map_or("El valor".into(), |i| format!("dato {}", i + 1));
        }
        if matches!(v, Value::Array(_) | Value::Object(_)) {
            return malo("Una lista de datos solo se puede usar con IN (?).");
        }
        // Una fecha con hora frente a un campo sin ella: se compara entera, salvo que sean las doce de la noche.
        let mut v = v.clone();
        if let (Tipo::Fecha, Value::String(s)) = (c.tipo, &v)
            && let Some((dia, Some(hora))) = sql::leer_fecha(s)
        {
            if hora.trim_matches(['0', ':', '.']).is_empty() {
                v = Value::String(dia);
            } else if c.obligatoria || c.clave || !c.nombre.is_empty() {
                c = Columna { nombre: c.nombre, ..de_tipo(self.motor, Tipo::FechaHora, "") };
            }
        }
        let salida = Some(Columna { nombre: String::new(), ..c.clone() });
        if dato.is_none() {
            let s = sql::valor_literal(self.motor, &c, &v)?;
            return Ok((if self.motor == Motor::Postgres { format!("CAST({s} AS {})", c.nativo) } else { s }, salida));
        }
        self.parametros.push(sql::convertir(self.motor, &c, &v)?);
        let n = self.parametros.len();
        Ok((
            match self.motor {
                Motor::Sqlite => format!("?{n}"),
                Motor::Postgres => format!("CAST(${n}::text AS {})", c.nativo),
                Motor::Mariadb => "?".into(),
            },
            salida,
        ))
    }
    fn dato(&self, i: usize) -> Value {
        self.valores.map_or(Value::Null, |v| v[i].clone())
    }

    /// Toma la forma de aquello con lo que se usa: «?», 'texto' y NULL.
    fn flexible(e: &Expr) -> bool {
        matches!(e, Expr::Dato(_) | Expr::Texto(..) | Expr::Nulo)
    }
    /// El tipo de una expresión, sin escribirla.
    fn mirar(&mut self, e: &Expr) -> Resultado<Option<Columna>> {
        Ok(match e {
            Expr::Dato(_) | Expr::Nulo => None,
            Expr::Texto(..) => self.tipo(Tipo::Texto),
            Expr::Numero(n) => self.tipo(if n.contains('.') { Tipo::Decimal } else { Tipo::Entero }),
            Expr::Campo(de, n) => {
                let antes: Vec<usize> = self.ambitos.iter().map(|a| a.sueltos.len()).collect();
                let r = self.campo(de.as_deref(), n)?.1;
                self.ambitos.iter_mut().zip(antes).for_each(|(a, n)| a.sueltos.truncate(n));
                r
            }
            Expr::Menos(a) => self.mirar(a)?,
            Expr::Op("||", ..) => self.tipo(Tipo::Texto),
            Expr::Op("/", ..) => self.tipo(Tipo::Decimal),
            Expr::Op("+" | "-" | "*" | "%", a, b) => {
                // Cada lado se mira una sola vez: en una suma larga, más veces serían demasiadas.
                let (x, y) = (self.mirar(a)?.map(|c| c.tipo), self.mirar(b)?.map(|c| c.tipo));
                let fecha = |t: &Option<Tipo>| t.is_some_and(|t| clase(t) == Clase::Fecha);
                self.tipo(match (fecha(&x), fecha(&y)) {
                    (true, true) => Tipo::Entero,
                    (true, _) if !self.parece_fecha(b) => x.unwrap_or(Tipo::Fecha),
                    (_, true) if !self.parece_fecha(a) => y.unwrap_or(Tipo::Fecha),
                    (false, false) if x != Some(Tipo::Entero) || y != Some(Tipo::Entero) => Tipo::Decimal,
                    _ => Tipo::Entero,
                })
            }
            Expr::Caso(l, otro) => {
                for x in l.iter().map(|(_, r)| r).chain(otro.as_deref()) {
                    if !Self::flexible(x) {
                        return self.mirar(x);
                    }
                }
                self.tipo(Tipo::Texto)
            }
            Expr::Funcion(f, _, l) => match f.as_str() {
                "COUNT" | "LENGTH" | "YEAR" | "MONTH" | "DAY" | "HOUR" | "MINUTE" | "SECOND" | "WEEKDAY" | "DATEDIFF" => self.tipo(Tipo::Entero),
                "AVG" | "ROUND" => self.tipo(Tipo::Decimal),
                "CURRENT_DATE" | "DATE" => self.tipo(Tipo::Fecha),
                "DATEADD" if l.len() == 3 => {
                    let (unidad, _) = Self::medida_de(&l[0], f)?;
                    let con_hora = ["HOUR", "MINUTE", "SECOND"].contains(&unidad) || self.tiene_hora(&l[2])?;
                    self.tipo(if con_hora { Tipo::FechaHora } else { Tipo::Fecha })
                }
                "CURRENT_TIMESTAMP" => self.tipo(Tipo::FechaHora),
                "SUM" | "MIN" | "MAX" | "ABS" | "COALESCE" | "NULLIF" => match l.iter().find(|x| !Self::flexible(x)) {
                    Some(x) => self.mirar(x)?.map(|c| Columna { nombre: String::new(), ..c }),
                    None => self.tipo(Tipo::Texto),
                },
                _ => self.tipo(Tipo::Texto),
            },
            Expr::Sub(l) => {
                let (n, antes): (usize, Vec<usize>) = (self.parametros.len(), self.ambitos.iter().map(|a| a.sueltos.len()).collect());
                let c = self.lectura(l, false)?.1;
                self.parametros.truncate(n);
                self.ambitos.iter_mut().zip(antes).for_each(|(a, n)| a.sueltos.truncate(n));
                c.into_iter().next()
            }
            _ => self.tipo(Tipo::Booleano),
        })
    }
    fn es_fecha(&mut self, e: &Expr) -> Resultado<bool> {
        Ok(!Self::flexible(e) && self.mirar(e)?.is_some_and(|c| clase(c.tipo) == Clase::Fecha))
    }
    fn con_fechas(&mut self, a: &Expr, b: &Expr) -> Resultado<bool> {
        Ok(self.es_fecha(a)? || self.es_fecha(b)?)
    }
    /// Un texto o un «?» que se lee como fecha.
    fn parece_fecha(&self, e: &Expr) -> bool {
        match e {
            Expr::Texto(t, _) => sql::leer_fecha(t).is_some(),
            Expr::Dato(i) => self.dato(*i).as_str().is_some_and(|t| sql::leer_fecha(t).is_some()),
            _ => false,
        }
    }
    /// Si una fecha, sea un campo, un texto o un «?», lleva hora.
    fn tiene_hora(&mut self, e: &Expr) -> Resultado<bool> {
        let suelto = match e {
            Expr::Texto(t, _) => Some(t.clone()),
            Expr::Dato(i) => Some(self.dato(*i).as_str().unwrap_or_default().to_string()),
            _ => None,
        };
        Ok(match suelto {
            Some(t) => sql::leer_fecha(&t).is_some_and(|(_, h)| h.is_some()),
            None => self.mirar(e)?.is_some_and(|c| c.tipo == Tipo::FechaHora),
        })
    }
    fn medida_de(e: &Expr, f: &str) -> Resultado<(&'static str, u32)> {
        let m = if let Expr::Texto(t, _) = e { medida_tiempo(t) } else { None };
        m.ok_or_else(|| Error::Invalido(format!("{f} empieza por la medida: 'd' (días), 'm' (meses), 'yyyy' (años), 'h' (horas), 'n' (minutos) o 's' (segundos).")))
    }
    /// Una fecha ya escrita, con hora o sin ella según se pida.
    fn fecha(&mut self, e: &Expr, f: &str, con_hora: bool) -> Resultado<String> {
        let tipo = if con_hora { Tipo::FechaHora } else { Tipo::Fecha };
        // Un texto con hora no cabe en una fecha sola: primero se lee entero.
        let pedido = de_tipo(self.motor, if self.tiene_hora(e)? { Tipo::FechaHora } else { tipo }, "");
        let (s, c) = self.expresion(e, Some(&pedido))?;
        if !es_clase(&c, Clase::Fecha) {
            return malo(format!("{f} necesita una fecha, y hay {}.", describir(&c)));
        }
        Ok(match (self.motor, con_hora) {
            (Motor::Sqlite, false) => format!("date({s})"),
            (Motor::Sqlite, true) => format!("datetime({s})"),
            (Motor::Mariadb, true) => format!("CAST({s} AS DATETIME)"),
            (Motor::Postgres, true) => format!("CAST({s} AS TIMESTAMP)"),
            (_, false) => format!("CAST({s} AS DATE)"),
        })
    }
    fn entero(&mut self, e: &Expr, f: &str) -> Resultado<String> {
        let (s, _) = self.numero(e, f)?;
        Ok(match self.motor {
            Motor::Sqlite => format!("CAST(ROUND({s}) AS INTEGER)"),
            Motor::Postgres => format!("CAST(ROUND(CAST({s} AS NUMERIC)) AS INTEGER)"),
            Motor::Mariadb => format!("CAST(ROUND({s}) AS SIGNED)"),
        })
    }
    /// La fecha, tanto tiempo después. El 31 de enero más un mes es el último día de febrero, en todas.
    fn sumar_tiempo(&mut self, (unidad, veces): (&'static str, u32), cuanto: &Expr, e: &Expr, resta: bool) -> Resultado<Escrita> {
        let con_hora = ["HOUR", "MINUTE", "SECOND"].contains(&unidad) || self.tiene_hora(e)?;
        let f = self.fecha(e, "DATEADD", con_hora)?;
        let n = self.entero(cuanto, "DATEADD")?;
        let n = format!("({n} * {}{veces})", if resta { "-" } else { "" });
        let s = match self.motor {
            Motor::Sqlite => format!("{}({f}, {n} || ' {}s', 'floor')", if con_hora { "datetime" } else { "date" }, unidad.to_lowercase()),
            Motor::Mariadb => format!("DATE_ADD({f}, INTERVAL {n} {unidad})"),
            Motor::Postgres => {
                let que = match unidad {
                    "DAY" => "days",
                    "MONTH" => "months",
                    "HOUR" => "hours",
                    "MINUTE" => "mins",
                    _ => "secs",
                };
                format!("CAST({f} + make_interval({que} => {n}) AS {})", if con_hora { "TIMESTAMP" } else { "DATE" })
            }
        };
        Ok((s, self.tipo(if con_hora { Tipo::FechaHora } else { Tipo::Fecha })))
    }
    /// El tiempo que hay entre dos fechas, contado como `DateDiff`.
    fn diferencia(&mut self, (unidad, veces): (&'static str, u32), a: &Expr, b: &Expr) -> Resultado<Escrita> {
        let horas = match unidad {
            "HOUR" => Some(3600),
            "MINUTE" => Some(60),
            "SECOND" => Some(1),
            _ => None,
        };
        let tipo = self.tipo(Tipo::Entero);
        // Cada parte se escribe en su orden: en MariaDB los «?» se dan por el sitio en que están.
        if let Some(segundos) = horas {
            let x = self.fecha(a, "DATEDIFF", true)?;
            let y = self.fecha(b, "DATEDIFF", true)?;
            let s = match self.motor {
                Motor::Sqlite => format!("((0 - CAST(strftime('%s', {x}) AS INTEGER) + CAST(strftime('%s', {y}) AS INTEGER)) / {segundos})"),
                Motor::Postgres => format!("CAST(TRUNC(EXTRACT(EPOCH FROM (0 * INTERVAL '1 second' - ({x} - {y}))) / {segundos}) AS BIGINT)"),
                Motor::Mariadb => format!("TIMESTAMPDIFF({unidad}, {x}, {y})"),
            };
            return Ok((s, tipo));
        }
        let x = self.fecha(a, "DATEDIFF", false)?;
        let y = self.fecha(b, "DATEDIFF", false)?;
        if unidad == "DAY" {
            let dias = match self.motor {
                Motor::Sqlite => format!("CAST(0 - julianday({x}) + julianday({y}) AS INTEGER)"),
                Motor::Postgres => format!("(0 - ({x} - {y}))"),
                Motor::Mariadb => format!("(0 - DATEDIFF({x}, {y}))"),
            };
            // «DIV» quita los decimales; «/» entre enteros ya lo hace en los demás.
            let s = match (veces, self.motor) {
                (1, _) => dias,
                (n, Motor::Mariadb) => format!("({dias} DIV {n})"),
                (n, _) => format!("({dias} / {n})"),
            };
            return Ok((s, tipo));
        }
        // Meses desde el año 0, y de ahí trimestres o años.
        let meses = |f: &str| match self.motor {
            Motor::Sqlite => format!("(CAST(strftime('%Y%m', {f}) AS INTEGER) / 100 * 12 + CAST(strftime('%Y%m', {f}) AS INTEGER) % 100 - 1)"),
            Motor::Postgres => format!("CAST(EXTRACT(YEAR FROM {f}) * 12 + EXTRACT(MONTH FROM {f}) - 1 AS INTEGER)"),
            // Aquí la fecha solo se puede escribir una vez.
            Motor::Mariadb => format!("(PERIOD_DIFF(EXTRACT(YEAR_MONTH FROM {f}), 197001) + 23640)"),
        };
        let cada = |f: &str| match self.motor {
            _ if veces == 1 => meses(f),
            Motor::Mariadb => format!("({} DIV {veces})", meses(f)),
            _ => format!("({} / {veces})", meses(f)),
        };
        Ok((format!("(0 - {} + {})", cada(&x), cada(&y)), tipo))
    }

    /// Con qué forma se compara un campo: los números, con decimales; los textos, sin límite de largo.
    fn holgada(&self, c: Option<Columna>) -> Option<Columna> {
        c.map(|c| match clase(c.tipo) {
            Clase::Numero => de_tipo(self.motor, Tipo::Decimal, &c.nombre),
            Clase::Texto => de_tipo(self.motor, Tipo::Texto, &c.nombre),
            _ => Columna { nativo: if c.nativo.is_empty() { de_tipo(self.motor, c.tipo, "").nativo } else { c.nativo.clone() }, ..c },
        })
    }
    fn como(&mut self, e: &Expr) -> Resultado<Option<Columna>> {
        let c = if Self::flexible(e) { None } else { self.mirar(e)? };
        Ok(self.holgada(c))
    }

    /// Los textos se comparan sin mirar mayúsculas, como en los bloques.
    /// `con_hora`: se mezclan fechas con hora y sin ella.
    /// `iguales`: se mira si son iguales, y no cuál va antes.
    fn igualado(&self, s: String, c: &Option<Columna>, con_hora: bool, iguales: bool) -> String {
        let texto = c.as_ref().is_some_and(|c| clase(c.tipo) == Clase::Texto);
        match self.motor {
            // SQLite guarda las fechas como texto: a las que no llevan hora hay que ponérsela.
            Motor::Sqlite if con_hora && c.as_ref().is_some_and(|c| c.tipo == Tipo::Fecha) => format!("datetime({s})"),
            Motor::Postgres if texto => format!("LOWER({s})"),
            Motor::Sqlite if texto => format!("{s} COLLATE VCARF"),
            Motor::Mariadb if texto && iguales => sql::en_minusculas(&s),
            _ => s,
        }
    }
    fn mezcla_horas(l: &[&Option<Columna>]) -> bool {
        let hay = |t| l.iter().any(|c| c.as_ref().is_some_and(|c| c.tipo == t));
        hay(Tipo::Fecha) && hay(Tipo::FechaHora)
    }
    fn hay_campo(&self, n: &str) -> bool {
        self.ambitos.iter().flat_map(|a| &a.fuentes).any(|(_, t)| buscar(&t.columnas, n, |c| &c.nombre).is_some())
    }
    /// Los días que van de `b` a `a`.
    fn restar_fechas(&mut self, a: &Expr, b: &Expr) -> Resultado<Escrita> {
        let (s, c) = self.diferencia(("DAY", 1), a, b)?;
        Ok((format!("(0 - {s})"), c))
    }
    fn como_texto(&self, (s, c): Escrita) -> String {
        if c.as_ref().is_some_and(|c| clase(c.tipo) == Clase::Texto) { s } else { format!("CAST({s} AS {})", texto_en(self.motor)) }
    }
    /// SQLite calcula en binario: 0.1 + 0.2 no le da 0.3. Con diez decimales, el resultado vuelve a ser el exacto.
    /// Los servidores ya calculan con decimales.
    fn exacto(&self, s: String) -> String {
        if self.motor == Motor::Sqlite { format!("ROUND({s}, 10)") } else { s }
    }
    fn numero(&mut self, e: &Expr, donde: &str) -> Resultado<Escrita> {
        let pedido = de_tipo(self.motor, Tipo::Decimal, "");
        let (s, c) = self.expresion(e, Some(&pedido))?;
        if !es_clase(&c, Clase::Numero) {
            return malo(format!("En {donde} hace falta un número, y hay {}.", describir(&c)));
        }
        Ok((s, c))
    }

    fn expresion(&mut self, e: &Expr, como: Option<&Columna>) -> Resultado<Escrita> {
        let logico = self.tipo(Tipo::Booleano);
        let no = |si: bool| if si { "NOT " } else { "" };
        Ok(match e {
            Expr::Numero(n) => match (como, n.as_str()) {
                // «activo = 1» se admite, aunque PostgreSQL no lo entienda.
                (Some(c), "0" | "1") if c.tipo == Tipo::Booleano => (if n == "1" { "TRUE" } else { "FALSE" }.into(), logico),
                _ => (n.clone(), self.tipo(if n.contains('.') { Tipo::Decimal } else { Tipo::Entero })),
            },
            Expr::Logico(b) => (if *b { "TRUE" } else { "FALSE" }.into(), logico),
            Expr::Nulo => ("NULL".into(), None),
            Expr::Texto(t, dobles) => match como {
                _ if *dobles && self.hay_campo(t) => {
                    return malo(format!("\"{t}\" también es el nombre de un campo. Si es un texto, escríbelo entre comillas simples: '{t}'. Si es el campo, entre corchetes: [{t}]."));
                }
                Some(c) if clase(c.tipo) == Clase::Fecha || c.tipo == Tipo::Otro => self.valor(&Value::String(t.clone()), como, None)?,
                _ => self.valor(&Value::String(t.clone()), None, None)?,
            },
            Expr::Dato(i) => {
                let v = self.dato(*i);
                let (s, c) = self.valor(&v, como, Some(*i))?;
                // Al comprobar no se sabe qué será: vale para todo.
                (s, if self.valores.is_none() && como.is_none() { None } else { c })
            }
            Expr::Campo(de, n) => self.campo(de.as_deref(), n)?,
            Expr::No(a) => (format!("NOT ({})", self.condicion(a, "NOT")?), logico),
            Expr::Menos(a) => {
                let (s, c) = self.numero(a, "un cálculo")?;
                (format!("-({s})"), c.map(|c| Columna { nombre: String::new(), ..c }))
            }
            Expr::Op(op @ ("AND" | "OR"), a, b) => {
                let a = self.condicion(a, op)?;
                (format!("({a} {op} {})", self.condicion(b, op)?), logico)
            }
            Expr::Op("||", a, b) => {
                let a = self.expresion(a, None)?;
                let a = self.como_texto(a);
                let b = self.expresion(b, None)?;
                let b = self.como_texto(b);
                // Con un dato vacío, el resto del texto no se pierde.
                let (a, b) = (format!("COALESCE({a}, '')"), format!("COALESCE({b}, '')"));
                (if self.motor == Motor::Mariadb { format!("CONCAT({a}, {b})") } else { format!("({a} || {b})") }, self.tipo(Tipo::Texto))
            }
            Expr::Op(op @ ("+" | "-"), x, y) if self.con_fechas(x, y)? => match (self.es_fecha(x)? || self.parece_fecha(x), self.es_fecha(y)? || self.parece_fecha(y)) {
                // «vence - CURRENT_DATE» son días; «vence - 30» y «vence + 30», fechas.
                (true, true) if *op == "-" => self.restar_fechas(x, y)?,
                (true, false) => self.sumar_tiempo(("DAY", 1), y, x, *op == "-")?,
                (false, true) if *op == "+" => self.sumar_tiempo(("DAY", 1), x, y, false)?,
                _ => return malo("A una fecha se le suman o restan días, y dos fechas se pueden restar. Para meses u horas está DATEADD."),
            },
            Expr::Op(op @ ("+" | "-" | "*" | "/" | "%"), x, y) => {
                for z in [x, y] {
                    if self.es_fecha(z)? {
                        return malo("Una fecha no se puede multiplicar ni dividir.");
                    }
                }
                let (a, ca) = self.numero(x, "un cálculo")?;
                let (b, cb) = self.numero(y, "un cálculo")?;
                let entero = [&ca, &cb].iter().all(|c| c.as_ref().is_some_and(|c| c.tipo == Tipo::Entero));
                match *op {
                    // Siempre con decimales, y vacío al dividir entre cero.
                    "/" => {
                        let real = if self.motor == Motor::Sqlite { "REAL" } else { "DECIMAL(30,10)" };
                        (self.exacto(format!("(CAST({a} AS {real}) / NULLIF({b}, 0))")), self.tipo(Tipo::Decimal))
                    }
                    "%" if !entero => return malo("El resto de una división, «%», necesita dos números enteros."),
                    "%" => (format!("({a} % NULLIF({b}, 0))"), self.tipo(Tipo::Entero)),
                    _ if entero => (format!("({a} {op} {b})"), self.tipo(Tipo::Entero)),
                    _ => (self.exacto(format!("({a} {op} {b})")), self.tipo(Tipo::Decimal)),
                }
            }
            Expr::Op(op, a, b) => {
                if matches!(**a, Expr::Nulo) || matches!(**b, Expr::Nulo) {
                    return malo("Para saber si un campo está vacío, escribe IS NULL o IS NOT NULL.");
                }
                let (ca, cb) = (self.como(a)?, self.como(b)?);
                let x = self.expresion(a, cb.as_ref())?;
                let y = self.expresion(b, ca.as_ref())?;
                if !encajan(&x.1, &y.1) {
                    return malo(format!("No se puede comparar {} con {}.", describir(&x.1), describir(&y.1)));
                }
                let con_hora = Self::mezcla_horas(&[&x.1, &y.1]);
                let iguales = matches!(*op, "=" | "<>" | "!=");
                let (x, y) = (self.igualado(x.0, &x.1, con_hora, iguales), self.igualado(y.0, &y.1, con_hora, iguales));
                (format!("({x} {op} {y})"), logico)
            }
            Expr::EsNulo(a, no) => (format!("({} IS {}NULL)", self.expresion(a, None)?.0, if *no { "NOT " } else { "" }), logico),
            Expr::En(a, l, n) => {
                let c = self.como(a)?;
                let x = self.expresion(a, None)?;
                let mut v: Vec<Escrita> = vec![];
                for e in l {
                    let varios = match e {
                        Expr::Dato(i) => match self.dato(*i) {
                            Value::Array(l) => Some((*i, l)),
                            _ => None,
                        },
                        _ => None,
                    };
                    let nuevos = match varios {
                        Some((i, l)) => l.iter().map(|x| self.valor(x, c.as_ref(), Some(i))).collect::<Resultado<Vec<_>>>()?,
                        None => vec![self.expresion(e, c.as_ref())?],
                    };
                    for y in nuevos {
                        if !encajan(&x.1, &y.1) {
                            return malo(format!("No se puede comparar {} con {}.", describir(&x.1), describir(&y.1)));
                        }
                        v.push(y);
                    }
                }
                if v.is_empty() {
                    // Una lista sin nada: no está en ella.
                    return Ok((if *n { "(1 = 1)" } else { "(1 = 0)" }.into(), logico));
                }
                let con_hora = Self::mezcla_horas(&v.iter().map(|y| &y.1).chain([&x.1]).collect::<Vec<_>>());
                // En SQLite, la forma de comparar los textos la pone el de la izquierda.
                let v: Vec<_> = v.into_iter().map(|y| if self.motor == Motor::Sqlite && !es_clase(&y.1, Clase::Fecha) { y.0 } else { self.igualado(y.0, &y.1, con_hora, true) }).collect();
                (format!("({} {}IN ({}))", self.igualado(x.0, &x.1, con_hora, true), no(*n), v.join(", ")), logico)
            }
            Expr::EnConsulta(a, l, n) => {
                let x = self.expresion(a, None)?;
                if l.limite.is_some() {
                    return malo("Dentro de IN no se puede usar LIMIT: no vale en todas las bases.");
                }
                self.en_minusculas = self.motor == Motor::Mariadb;
                let (s, c) = self.lectura(l, false)?;
                if c.len() != 1 {
                    return malo("La consulta que va dentro de IN debe dar una sola columna.");
                }
                let c = Some(c[0].clone());
                if !encajan(&x.1, &c) {
                    return malo(format!("No se puede comparar {} con {}.", describir(&x.1), describir(&c)));
                }
                let texto = self.motor == Motor::Postgres && es_clase(&c, Clase::Texto);
                let s = if texto { format!("SELECT LOWER(v) FROM ({s}) AS q(v)") } else { s };
                let con_hora = Self::mezcla_horas(&[&x.1, &c]);
                let s = if con_hora && self.motor == Motor::Sqlite { format!("SELECT datetime(v) FROM (SELECT NULL AS v WHERE 0 UNION ALL {s})") } else { s };
                (format!("({} {}IN ({s}))", self.igualado(x.0, &x.1, con_hora, true), no(*n)), logico)
            }
            Expr::Entre(a, b, d, n) => {
                let c = self.como(a)?;
                let x = self.expresion(a, None)?;
                let mut v: Vec<Escrita> = vec![];
                for e in [b, d] {
                    let y = self.expresion(e, c.as_ref())?;
                    if !encajan(&x.1, &y.1) {
                        return malo(format!("No se puede comparar {} con {}.", describir(&x.1), describir(&y.1)));
                    }
                    v.push(y);
                }
                let con_hora = Self::mezcla_horas(&[&x.1, &v[0].1, &v[1].1]);
                let v: Vec<_> = v.into_iter().map(|y| self.igualado(y.0, &y.1, con_hora, false)).collect();
                (format!("({} {}BETWEEN {} AND {})", self.igualado(x.0, &x.1, con_hora, false), no(*n), v[0], v[1]), logico)
            }
            Expr::Como(a, b, n) => {
                let x = self.expresion(a, None)?;
                let x = self.como_texto(x);
                let texto = de_tipo(self.motor, Tipo::Texto, "");
                // «!» es la marca de escape: la barra inversa no significa lo mismo en todas.
                let y = match &**b {
                    Expr::Texto(t, _) => literal(self.motor, &t.replace('!', "!!")),
                    Expr::Dato(i) => {
                        let v = match self.dato(*i) {
                            Value::String(s) => Value::String(s.replace('!', "!!")),
                            v => v,
                        };
                        self.valor(&v, Some(&texto), Some(*i))?.0
                    }
                    e => {
                        let y = self.expresion(e, Some(&texto))?;
                        format!("REPLACE({}, '!', '!!')", self.como_texto(y))
                    }
                };
                let (x, op, y) = match self.motor {
                    Motor::Sqlite => (x, "LIKE", y),
                    Motor::Postgres => (x, "ILIKE", y),
                    Motor::Mariadb => (sql::en_minusculas(&x), "LIKE", format!("LOWER({y})")),
                };
                (format!("({x} {}{op} {y} ESCAPE '!')", no(*n)), logico)
            }
            Expr::Existe(l) => (format!("EXISTS ({})", self.lectura(l, false)?.0), logico),
            Expr::Sub(l) => {
                let (s, c) = self.lectura(l, false)?;
                if c.len() != 1 {
                    return malo("Una consulta entre paréntesis debe dar una sola columna.");
                }
                (format!("({s})"), c.into_iter().next().map(|c| Columna { nombre: String::new(), ..c }))
            }
            Expr::Caso(l, otro) => {
                let c = self.como(e)?;
                let c = match como {
                    Some(k) if c.as_ref().is_none_or(|c| clase(c.tipo) == Clase::Texto) => Some(k.clone()),
                    _ => c.map(|c| Columna { nombre: String::new(), ..c }),
                };
                let mut s = "CASE".to_string();
                let una = |yo: &mut Self, e: &Expr| -> Resultado<String> {
                    let (s, t) = yo.expresion(e, c.as_ref())?;
                    if encajan(&c, &t) { Ok(s) } else { malo("Los valores de un CASE deben ser todos del mismo tipo.") }
                };
                for (si, v) in l {
                    let si = self.condicion(si, "WHEN")?;
                    s.push_str(&format!(" WHEN {si} THEN {}", una(self, v)?));
                }
                if let Some(o) = otro {
                    s.push_str(&format!(" ELSE {}", una(self, o)?));
                }
                (format!("({s} END)"), c)
            }
            Expr::Funcion(f, distintos, l) => self.funcion(f, *distintos, l)?,
        })
    }

    fn funcion(&mut self, f: &str, distintos: bool, l: &[Expr]) -> Resultado<Escrita> {
        let (min, max, uso) = match f {
            "COUNT" => (0, 1, "COUNT(*) o COUNT(campo)"),
            "SUM" | "AVG" | "MIN" | "MAX" | "ABS" => (1, 1, "con un solo dato entre paréntesis"),
            "UPPER" | "LOWER" | "LENGTH" | "TRIM" | "YEAR" | "MONTH" | "DAY" | "HOUR" | "MINUTE" | "SECOND" | "WEEKDAY" | "DATE" => (1, 1, "con un solo dato entre paréntesis"),
            "ROUND" => (1, 2, "ROUND(número, decimales)"),
            "SUBSTR" => (2, 3, "SUBSTR(texto, desde, cuántas)"),
            "RIGHT" => (2, 2, "RIGHT(texto, cuántas)"),
            "DATEADD" => (3, 3, "DATEADD('m', cuántos, fecha)"),
            "DATEDIFF" => (3, 3, "DATEDIFF('d', desde, hasta)"),
            "REPLACE" => (3, 3, "REPLACE(texto, buscado, nuevo)"),
            "CONCAT" => (1, 50, "CONCAT(textos)"),
            "COALESCE" => (2, 50, "COALESCE(dato, otro si está vacío)"),
            "NULLIF" => (2, 2, "NULLIF(dato, valor)"),
            "CURRENT_DATE" | "CURRENT_TIMESTAMP" => (0, 0, "sin paréntesis"),
            _ => {
                let otra = match f {
                    "DATETIME" => "CURRENT_TIMESTAMP",
                    "DATE_ADD" | "DATE_SUB" | "ADDDATE" | "SUBDATE" => "DATEADD('m', 1, fecha)",
                    "TIMESTAMPDIFF" | "JULIANDAY" | "AGE" => "DATEDIFF('d', desde, hasta)",
                    "ISNULL" => "COALESCE",
                    "LEFT" => "SUBSTR",
                    "IIF" | "IF" | "DECODE" => "CASE WHEN",
                    "GROUP_CONCAT" | "STRING_AGG" => return malo(format!("{f} no vale en todas las bases. Lee los registros y únelos en el código.")),
                    _ => return malo(format!("«{f}» no es una función que valga en todas las bases. Hay COUNT, SUM, AVG, MIN, MAX, ROUND, ABS, UPPER, LOWER, LENGTH, TRIM, SUBSTR, REPLACE, CONCAT, RIGHT, COALESCE, NULLIF, YEAR, MONTH, DAY, HOUR, MINUTE, SECOND, WEEKDAY, DATE, DATEADD, DATEDIFF, CURRENT_DATE y CURRENT_TIMESTAMP.")),
                };
                return malo(format!("{f} no vale en todas las bases. Usa {otra}."));
            }
        };
        if l.len() < min || l.len() > max {
            return malo(format!("{f} se usa así: {uso}."));
        }
        let es_total = TOTALES.contains(&f);
        if distintos && !es_total {
            return malo(format!("DISTINCT no se puede usar dentro de {f}."));
        }
        if es_total {
            let a = self.ambito();
            if a.en_total {
                return malo(format!("{f} no puede ir dentro de otro total."));
            }
            if a.sin_totales {
                return malo(format!("{f} no se puede usar aquí. Las condiciones con totales van en HAVING."));
            }
            a.con_totales = true;
            a.en_total = true;
            let r = self.total(f, distintos, l);
            self.ambito().en_total = false;
            return r;
        }
        let texto = de_tipo(self.motor, Tipo::Texto, "");
        let t = |yo: &mut Self, e: &Expr| -> Resultado<String> {
            let x = yo.expresion(e, Some(&texto))?;
            Ok(yo.como_texto(x))
        };
        let de_texto = self.tipo(Tipo::Texto);
        Ok(match f {
            "CURRENT_DATE" | "CURRENT_TIMESTAMP" => {
                let tipo = if f == "CURRENT_DATE" { Tipo::Fecha } else { Tipo::FechaHora };
                let c = Columna { predeterminado: Some(Predeterminado::Ahora), ..de_tipo(self.motor, tipo, "") };
                (sql::predeterminado(self.motor, &c)?.unwrap_or_default(), self.tipo(tipo))
            }
            "UPPER" | "LOWER" | "TRIM" => (format!("{f}({})", t(self, &l[0])?), de_texto),
            "LENGTH" => (format!("{}({})", if self.motor == Motor::Mariadb { "CHAR_LENGTH" } else { "LENGTH" }, t(self, &l[0])?), self.tipo(Tipo::Entero)),
            "REPLACE" => {
                let a = t(self, &l[0])?;
                let b = t(self, &l[1])?;
                (format!("REPLACE({a}, {b}, {})", t(self, &l[2])?), de_texto)
            }
            "CONCAT" => {
                let mut v = vec![];
                for e in l {
                    v.push(format!("COALESCE({}, '')", t(self, e)?));
                }
                (if self.motor == Motor::Mariadb { format!("CONCAT({})", v.join(", ")) } else { format!("({})", v.join(" || ")) }, de_texto)
            }
            "RIGHT" => {
                let s = t(self, &l[0])?;
                let n = self.entero(&l[1], f)?;
                // En SQLite, -0 sería el texto entero.
                (if self.motor == Motor::Sqlite { format!("SUBSTR({s}, -{n}, {n})") } else { format!("RIGHT({s}, {n})") }, de_texto)
            }
            "DATEADD" => self.sumar_tiempo(Self::medida_de(&l[0], f)?, &l[1], &l[2], false)?,
            "DATEDIFF" => self.diferencia(Self::medida_de(&l[0], f)?, &l[1], &l[2])?,
            "DATE" => (self.fecha(&l[0], f, false)?, self.tipo(Tipo::Fecha)),
            "SUBSTR" => {
                let mut v = vec![t(self, &l[0])?];
                for e in &l[1..] {
                    let (s, _) = self.numero(e, "SUBSTR")?;
                    v.push(if self.motor == Motor::Postgres { format!("CAST({s} AS INTEGER)") } else { s });
                }
                (format!("SUBSTR({})", v.join(", ")), de_texto)
            }
            "ABS" => {
                let (s, c) = self.numero(&l[0], f)?;
                (format!("ABS({s})"), c.map(|c| Columna { nombre: String::new(), ..c }))
            }
            "ROUND" => {
                let (s, _) = self.numero(&l[0], f)?;
                let n = match l.get(1) {
                    None => "0".to_string(),
                    Some(Expr::Numero(n)) if n.parse::<u8>().is_ok_and(|n| n <= 10) => n.clone(),
                    _ => return malo("Los decimales de ROUND son un número del 0 al 10."),
                };
                let s = if self.motor == Motor::Postgres { format!("CAST({s} AS NUMERIC)") } else { s };
                // 1,005 se guarda en binario un poco por debajo: se empuja menos de lo que vale su cifra 15.
                let s = if self.motor == Motor::Sqlite { format!("({s}) * 1.0000000000000004") } else { s };
                (format!("ROUND({s}, {n})"), self.tipo(Tipo::Decimal))
            }
            "YEAR" | "MONTH" | "DAY" | "HOUR" | "MINUTE" | "SECOND" | "WEEKDAY" => {
                let s = self.fecha(&l[0], f, true)?;
                let (letra, maria, postgres) = match f {
                    "YEAR" => ("%Y", f, f),
                    "MONTH" => ("%m", f, f),
                    "DAY" => ("%d", f, f),
                    "HOUR" => ("%H", f, f),
                    "MINUTE" => ("%M", f, f),
                    "SECOND" => ("%S", f, f),
                    _ => ("%w", "DAYOFWEEK", "DOW"),
                };
                let s = match self.motor {
                    Motor::Mariadb => format!("{maria}({s})"),
                    // EXTRACT da los segundos con decimales.
                    Motor::Postgres => format!("CAST(TRUNC(EXTRACT({postgres} FROM {s})) AS INTEGER)"),
                    Motor::Sqlite => format!("CAST(strftime('{letra}', {s}) AS INTEGER)"),
                };
                // El domingo es el 1, como en `Weekday`. MariaDB ya lo cuenta así.
                let s = if f == "WEEKDAY" && self.motor != Motor::Mariadb { format!("({s} + 1)") } else { s };
                (s, self.tipo(Tipo::Entero))
            }
            // COALESCE y NULLIF: todos sus datos son del mismo tipo.
            _ => {
                let c = self.mirar(&Expr::Funcion(f.into(), false, l.to_vec()))?;
                let pedido = self.holgada(c.clone());
                let mut v = vec![];
                for e in l {
                    let (s, t) = self.expresion(e, pedido.as_ref())?;
                    if !encajan(&c, &t) {
                        return malo(format!("En {f} todos los datos deben ser del mismo tipo."));
                    }
                    v.push(s);
                }
                let tipo = if c.as_ref().is_some_and(|c| c.tipo == Tipo::Entero) && l.iter().any(|e| matches!(e, Expr::Dato(_))) { self.tipo(Tipo::Decimal) } else { c };
                if f == "NULLIF" && es_clase(&tipo, Clase::Texto) && tipo.is_some() {
                    v = v.into_iter().map(|s| self.distinto(s, Tipo::Texto)).collect();
                }
                (format!("{f}({})", v.join(", ")), tipo)
            }
        })
    }

    fn total(&mut self, f: &str, distintos: bool, l: &[Expr]) -> Resultado<Escrita> {
        let d = if distintos { "DISTINCT " } else { "" };
        let Some(e) = l.first() else {
            return if distintos { malo("Escribe qué campo se cuenta: COUNT(DISTINCT campo).") } else { Ok(("COUNT(*)".into(), self.tipo(Tipo::Entero))) };
        };
        if f == "SUM" || f == "AVG" {
            let (s, c) = self.numero(e, f)?;
            let entero = f == "SUM" && c.as_ref().is_some_and(|c| c.tipo == Tipo::Entero);
            let total = format!("{f}({d}{s})");
            return Ok(if entero { (total, self.tipo(Tipo::Entero)) } else { (self.exacto(total), self.tipo(Tipo::Decimal)) });
        }
        let (s, c) = self.expresion(e, None)?;
        if f == "COUNT" {
            let s = if distintos { c.map_or(s.clone(), |c| self.distinto(s, c.tipo)) } else { s };
            return Ok((format!("COUNT({d}{s})"), self.tipo(Tipo::Entero)));
        }
        if c.as_ref().is_some_and(|c| matches!(clase(c.tipo), Clase::Logico | Clase::Otra)) {
            return malo(format!("{f} necesita un número, una fecha o un texto."));
        }
        let s = if es_clase(&c, Clase::Texto) && c.is_some() { self.alfabetico(&s) } else { s };
        Ok((format!("{f}({d}{s})"), c.map(|c| Columna { nombre: String::new(), ..c })))
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn esquema() -> Vec<Tabla> {
        let c = |n: &str, tipo| Columna { nombre: n.into(), tipo, ..Columna::default() };
        let id = Columna { clave: true, automatica: true, ..c("id", Tipo::Entero) };
        vec![
            Tabla {
                nombre: "Clientes".into(),
                columnas: vec![id.clone(), Columna { obligatoria: true, ..c("nombre", Tipo::Texto) }, c("saldo", Tipo::Decimal), c("activo", Tipo::Booleano), c("alta", Tipo::Fecha)],
                ..Tabla::default()
            },
            Tabla { nombre: "ventas".into(), columnas: vec![id, c("cliente", Tipo::Entero), c("total", Tipo::Decimal)], ..Tabla::default() },
            Tabla { nombre: "resumen".into(), columnas: vec![c("x", Tipo::Entero)], vista: true, ..Tabla::default() },
        ]
    }
    fn falla(s: &str) -> String {
        comprobar(s, &esquema()).expect_err(s).to_string()
    }

    #[test]
    fn explica_los_errores() {
        for (orden, motivo) in [
            ("SELECT nombr FROM clientes", "El campo «nombr» no existe en «Clientes». Si es un texto"),
            ("SELECT * FROM cliente", "La tabla «cliente» no existe."),
            ("SELECT nombre FROM clientes WHERE saldo > 'mucho'", "No se puede comparar «saldo», que es un número con un texto."),
            ("SELECT nombre FROM clientes WHERE alta > 'ayer'", "«alta» debe ser una fecha válida."),
            ("SELECT nombre FROM clientes WHERE saldo = NULL", "IS NULL"),
            ("SELECT id FROM clientes JOIN ventas ON cliente = clientes.id", "está en varias tablas"),
            ("SELECT nombre, SUM(saldo) FROM clientes", "«nombre» tiene que estar en GROUP BY"),
            ("SELECT nombre FROM clientes WHERE SUM(saldo) > 1", "HAVING"),
            ("SELECT TOP 5 * FROM clientes LIMIT 3", "TOP"),
            ("SELECT DATE_ADD(alta, 1) FROM clientes", "DATEADD"),
            ("SELECT DATEADD('x', 1, alta) FROM clientes", "'m' (meses)"),
            ("SELECT alta * 2 FROM clientes", "no se puede multiplicar"),
            ("SELECT alta + alta FROM clientes", "se pueden restar"),
            ("SELECT nombre FROM clientes WHERE alta > #2026-01-01#", "van entre comillas"),
            ("SELECT nombre FROM clientes WHERE alta = \"31/02/2026\"", "fecha válida"),
            ("SELECT nombre FROM clientes WHERE nombre = \"saldo\"", "[saldo]"),
            ("SELECT \"Ana\" FROM clientes", "El campo «Ana» no existe"),
            ("SELECT * FROM clientes, ventas", "dos columnas que se llaman «id»"),
            ("SELECT nombre FROM clientes FULL JOIN ventas ON cliente = 1", "FULL JOIN"),
            ("DROP TABLE clientes", "empieza por SELECT"),
            ("SELECT 1; DELETE FROM clientes", "fuera de sitio"),
            ("INSERT INTO clientes (saldo) VALUES (1)", "Falta el campo «nombre»"),
            ("INSERT INTO clientes (nombre, saldo) VALUES ('a')", "2 campos y 1 valores"),
            ("UPDATE resumen SET x = 1", "es una consulta"),
            ("UPDATE clientes SET nombre = NULL", "obligatorio"),
            ("UPDATE clientes SET saldo = saldo + 1, alta = '2026-01-01', saldo = 2", "dos veces"),
            ("DELETE FROM ventas WHERE total > (SELECT AVG(total) FROM ventas)", "dentro de la orden que la cambia"),
            ("SELECT nombre FROM clientes WHERE saldo", "tiene que ser una condición"),
            ("SELECT 'a FROM clientes", "comilla simple"),
            ("", "vacía"),
        ] {
            let m = falla(orden);
            assert!(m.contains(motivo), "{orden}\n  {m}");
        }
        assert!(falla(&format!("SELECT {}1{}", "(".repeat(5000), ")".repeat(5000))).contains("demasiadas"));
        assert!(falla(&format!("SELECT {}TRUE", "NOT ".repeat(5000))).contains("demasiadas"));
        assert!(falla(&format!("SELECT 1{}", " + 1".repeat(5000))).contains("demasiadas"));
        comprobar(&format!("SELECT 1{} AS s", " + 1".repeat(900)), &esquema()).unwrap();
    }

    #[test]
    fn describe_lo_que_sale() {
        let f = comprobar("SELECT c.nombre, COUNT(*) AS n, SUM(v.total) AS total FROM clientes c LEFT JOIN ventas v ON v.cliente = c.id WHERE c.saldo > ? AND c.activo = 1 GROUP BY c.nombre HAVING COUNT(*) > ? ORDER BY total DESC LIMIT 5", &esquema()).unwrap();
        assert_eq!(f.datos, 2);
        let campo = |n: &str, tipo| Campo { nombre: n.into(), tipo };
        assert_eq!(f.columnas, [campo("nombre", Tipo::Texto), campo("n", Tipo::Entero), campo("total", Tipo::Decimal)]);
        assert_eq!(comprobar("DELETE FROM ventas WHERE id = ?", &esquema()).unwrap(), Ficha { columnas: vec![], datos: 1 });
    }

    #[test]
    fn un_valor_no_puede_colar_ordenes() {
        let malo = Value::String("x' OR '1'='1".into());
        for motor in [Motor::Sqlite, Motor::Postgres, Motor::Mariadb] {
            let (c, _) = preparar(motor, "SELECT id FROM clientes WHERE nombre = ?", &esquema(), std::slice::from_ref(&malo)).unwrap();
            assert!(!c.sql.contains("'1'"), "{}", c.sql);
            assert_eq!(c.parametros, [Parametro::Texto("x' OR '1'='1".into())]);
        }
    }
}
