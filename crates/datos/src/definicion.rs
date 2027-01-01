//! Lee y retoca el CREATE TABLE que guarda SQLite. Así, al cambiar un campo se conserva lo que VisualCarf no maneja:
//! comprobaciones, ordenaciones, campos calculados...

use crate::sql::id;

#[derive(Debug, Clone, Copy, PartialEq)]
enum Que {
    Palabra,
    Nombre,
    Otro(char),
}

/// Trozos significativos del texto, sin espacios ni comentarios: qué es, dónde empieza y dónde acaba.
fn trozos(s: &str) -> Vec<(Que, usize, usize)> {
    let b = s.as_bytes();
    let mut r = vec![];
    let mut i = 0;
    while i < b.len() {
        let c = b[i];
        let desde = i;
        if c.is_ascii_whitespace() {
            i += 1;
        } else if s[i..].starts_with("--") {
            i = s[i..].find('\n').map_or(b.len(), |n| i + n + 1);
        } else if s[i..].starts_with("/*") {
            i = s[i + 2..].find("*/").map_or(b.len(), |n| i + n + 4);
        } else if matches!(c, b'"' | b'\'' | b'`' | b'[') {
            let cierre = if c == b'[' { b']' } else { c };
            i += 1;
            while i < b.len() {
                if b[i] == cierre {
                    if c != b'[' && b.get(i + 1) == Some(&cierre) {
                        i += 2;
                        continue;
                    }
                    break;
                }
                i += 1;
            }
            i = (i + 1).min(b.len());
            r.push((if c == b'\'' { Que::Otro('\'') } else { Que::Nombre }, desde, i));
        } else if c == b'_' || c >= 0x80 || c.is_ascii_alphanumeric() {
            while i < b.len() && (b[i] == b'_' || b[i] == b'$' || b[i] == b'.' && b[desde].is_ascii_digit() || b[i] >= 0x80 || b[i].is_ascii_alphanumeric()) {
                i += 1;
            }
            r.push((Que::Palabra, desde, i));
        } else {
            i += 1;
            r.push((Que::Otro(c as char), desde, i));
        }
    }
    r
}

fn limpio(s: &str) -> String {
    let dentro = |s: &str| s[1..s.len() - 1].to_string();
    match s.chars().next() {
        Some('"') if s.len() > 1 => dentro(s).replace("\"\"", "\""),
        Some('`') if s.len() > 1 => dentro(s).replace("``", "`"),
        Some('\'') if s.len() > 1 => dentro(s).replace("''", "'"),
        Some('[') if s.len() > 1 => dentro(s),
        _ => s.to_string(),
    }
}
/// SQLite no distingue mayúsculas en los nombres.
fn iguales(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase()
}

#[derive(Debug, Clone)]
pub struct Campo {
    pub nombre: String,
    pub tipo: String,
    /// Cada restricción, con su palabra inicial en mayúsculas.
    pub clausulas: Vec<(String, String)>,
}

impl Campo {
    fn leer(s: &str) -> Option<Self> {
        let t = trozos(s);
        let (_, a, b) = *t.first()?;
        let nombre = limpio(&s[a..b]);
        let mut hondo = 0;
        // Dónde empieza cada restricción.
        let mut inicios: Vec<(String, usize)> = vec![];
        let mut previa = String::new();
        let mut con_nombre = false;
        for (k, (que, a, b)) in t.iter().enumerate().skip(1) {
            let palabra = s[*a..*b].to_uppercase();
            match que {
                Que::Otro('(') => hondo += 1,
                Que::Otro(')') => hondo -= 1,
                Que::Palabra if hondo == 0 => {
                    let siguiente = t.get(k + 1).map(|(_, a, b)| s[*a..*b].to_uppercase()).unwrap_or_default();
                    let empieza = match palabra.as_str() {
                        "CONSTRAINT" | "PRIMARY" | "UNIQUE" | "CHECK" | "COLLATE" | "REFERENCES" | "GENERATED" => true,
                        "DEFAULT" => previa != "SET",
                        "NOT" => siguiente == "NULL",
                        "NULL" => !["NOT", "SET", "DEFAULT"].contains(&previa.as_str()),
                        "AS" => previa != "ALWAYS",
                        _ => false,
                    } && previa != "CONSTRAINT";
                    if empieza && con_nombre {
                        // «CONSTRAINT nombre» va unido a la que le sigue.
                        inicios.last_mut()?.0 = palabra.clone();
                        con_nombre = false;
                    } else if empieza {
                        con_nombre = palabra == "CONSTRAINT";
                        inicios.push((palabra.clone(), *a));
                    }
                }
                _ => {}
            }
            previa = palabra;
        }
        let fin = t.last()?.2;
        let tipo = s[b..inicios.first().map_or(fin, |i| i.1)].trim().to_string();
        let clausulas = inicios
            .iter()
            .enumerate()
            .map(|(k, (p, a))| (p.clone(), s[*a..inicios.get(k + 1).map_or(fin, |i| i.1)].trim().to_string()))
            .collect();
        Some(Self { nombre, tipo, clausulas })
    }

    pub fn quitar(&mut self, clase: &str) {
        self.clausulas.retain(|(c, _)| c != clase);
    }

    pub fn poner(&mut self, clase: &str, texto: String) {
        self.quitar(clase);
        self.clausulas.push((clase.into(), texto));
    }

    fn escribir(&self) -> String {
        let mut s = id(&self.nombre);
        for parte in std::iter::once(&self.tipo).chain(self.clausulas.iter().map(|(_, t)| t)).filter(|p| !p.is_empty()) {
            s.push(' ');
            s.push_str(parte);
        }
        s
    }
}

#[derive(Debug, Clone)]
pub enum Parte {
    Campo(Campo),
    /// Restricción de toda la tabla.
    Regla(String),
}

#[derive(Debug, Clone)]
pub struct Definicion {
    pub partes: Vec<Parte>,
    /// WITHOUT ROWID, STRICT...
    opciones: String,
}

impl Definicion {
    pub fn leer(sql: &str) -> Option<Self> {
        let t = trozos(sql);
        let abre = t.iter().position(|(q, ..)| *q == Que::Otro('('))?;
        let (mut hondo, mut desde, mut textos, mut cierra) = (0, t[abre].2, vec![], None);
        for (q, a, b) in &t[abre..] {
            match q {
                Que::Otro('(') => hondo += 1,
                Que::Otro(')') => {
                    hondo -= 1;
                    if hondo == 0 {
                        textos.push(&sql[desde..*a]);
                        cierra = Some(*b);
                        break;
                    }
                }
                Que::Otro(',') if hondo == 1 => {
                    textos.push(&sql[desde..*a]);
                    desde = *b;
                }
                _ => {}
            }
        }
        let partes = textos
            .into_iter()
            .map(|s| {
                let (q, a, b) = *trozos(s).first()?;
                let regla = q == Que::Palabra && ["CONSTRAINT", "PRIMARY", "UNIQUE", "CHECK", "FOREIGN"].contains(&s[a..b].to_uppercase().as_str());
                // Un comentario de línea al final se comería lo que va detrás.
                Some(if regla { Parte::Regla(format!("{}\n", s.trim())) } else { Parte::Campo(Campo::leer(s)?) })
            })
            .collect::<Option<Vec<_>>>()?;
        Some(Self { partes, opciones: sql[cierra?..].trim().to_string() })
    }

    pub fn escribir(&self, nombre: &str) -> String {
        let partes: Vec<_> = self
            .partes
            .iter()
            .map(|p| match p {
                Parte::Campo(c) => c.escribir(),
                Parte::Regla(r) => r.clone(),
            })
            .collect();
        format!("CREATE TABLE {} (\n  {}\n) {}", id(nombre), partes.join(",\n  "), self.opciones).trim().to_string()
    }

    pub fn campo(&mut self, nombre: &str) -> Option<&mut Campo> {
        self.partes.iter_mut().find_map(|p| match p {
            Parte::Campo(c) if iguales(&c.nombre, nombre) => Some(c),
            _ => None,
        })
    }

    pub fn quitar_campo(&mut self, nombre: &str) {
        self.partes.retain(|p| !matches!(p, Parte::Campo(c) if iguales(&c.nombre, nombre)));
    }

    /// Campos entre los primeros paréntesis de una regla de la clase indicada.
    fn campos_de(regla: &str, clase: &str) -> Option<Vec<String>> {
        let t = trozos(regla);
        let mut i = 0;
        if regla[t[0].1..t[0].2].eq_ignore_ascii_case("CONSTRAINT") {
            i = 2;
        }
        let (_, a, b) = t.get(i)?;
        if !regla[*a..*b].eq_ignore_ascii_case(clase) {
            return None;
        }
        let abre = t.iter().position(|(q, ..)| *q == Que::Otro('('))?;
        let cierra = t.iter().position(|(q, ..)| *q == Que::Otro(')'))?;
        Some(t[abre..cierra].iter().filter(|(q, ..)| matches!(q, Que::Palabra | Que::Nombre)).map(|(_, a, b)| limpio(&regla[*a..*b])).collect())
    }

    fn quitar_regla(&mut self, clase: &str, campos: &[String]) {
        self.partes.retain(|p| match p {
            Parte::Regla(r) => !Self::campos_de(r, clase).is_some_and(|c| c.len() == campos.len() && c.iter().all(|c| campos.iter().any(|o| iguales(o, c)))),
            Parte::Campo(_) => true,
        });
    }

    pub fn quitar_relacion(&mut self, campo: &str) {
        self.quitar_regla("FOREIGN", &[campo.to_string()]);
        if let Some(c) = self.campo(campo) {
            c.quitar("REFERENCES");
        }
    }

    pub fn quitar_unico(&mut self, campos: &[String]) {
        self.quitar_regla("UNIQUE", campos);
        if let [uno] = campos
            && let Some(c) = self.campo(uno)
        {
            c.quitar("UNIQUE");
        }
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    const SQL: &str = "CREATE TABLE \"Mis cosas\" (
      id INTEGER CONSTRAINT pk PRIMARY KEY AUTOINCREMENT, -- la clave, con coma
      [el nombre] VARCHAR(20) NOT NULL DEFAULT 'a,b) --' COLLATE NOCASE UNIQUE,
      precio NUMERIC(18, 4) CHECK (precio > 0 AND precio <> 5) DEFAULT (1 + 2),
      grupo INT REFERENCES grupos(id) ON DELETE SET NULL ON UPDATE SET DEFAULT NOT DEFERRABLE INITIALLY DEFERRED NOT NULL,
      doble AS (precio * 2) STORED, suelto, nulo TEXT DEFAULT NULL NULL,
      CONSTRAINT dos UNIQUE (precio, \"grupo\"), FOREIGN KEY (precio) REFERENCES otra (id) /* , */
    ) STRICT";

    #[test]
    fn conserva_lo_que_no_toca() {
        let mut d = Definicion::leer(SQL).unwrap();
        assert_eq!(d.partes.len(), 9);
        let clases = |c: &Campo| c.clausulas.iter().map(|(k, _)| k.clone()).collect::<Vec<_>>();
        let id = d.campo("ID").unwrap().clone();
        assert_eq!((id.tipo.as_str(), clases(&id)), ("INTEGER", vec!["PRIMARY".to_string()]));
        assert!(id.clausulas[0].1.starts_with("CONSTRAINT pk PRIMARY KEY"));
        let n = d.campo("el nombre").unwrap().clone();
        assert_eq!((n.tipo.as_str(), clases(&n)), ("VARCHAR(20)", ["NOT", "DEFAULT", "COLLATE", "UNIQUE"].map(String::from).to_vec()));
        assert_eq!(n.clausulas[1].1, "DEFAULT 'a,b) --'");
        assert_eq!(clases(d.campo("grupo").unwrap()), ["REFERENCES", "NOT"]);
        assert_eq!(clases(d.campo("doble").unwrap()), ["AS"]);
        assert_eq!(clases(d.campo("nulo").unwrap()), ["DEFAULT", "NULL"]);
        assert_eq!(d.campo("suelto").unwrap().tipo, "");
        d.quitar_relacion("grupo");
        d.quitar_relacion("precio");
        d.quitar_unico(&["grupo".into(), "precio".into()]);
        d.campo("precio").unwrap().poner("DEFAULT", "DEFAULT 7".into());
        d.quitar_campo("suelto");
        let s = d.escribir("x");
        assert!(!s.contains("REFERENCES") && !s.contains("dos") && !s.contains("suelto"), "{s}");
        assert!(s.contains("CHECK (precio > 0 AND precio <> 5) DEFAULT 7") && s.ends_with("STRICT"), "{s}");
        // Lo escrito se vuelve a leer igual.
        assert_eq!(Definicion::leer(&s).unwrap().escribir("x"), s);
    }
}
