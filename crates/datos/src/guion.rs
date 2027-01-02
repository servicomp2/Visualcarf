//! Órdenes SQL escritas a mano, de una en una o muchas seguidas.

use crate::*;
use futures_util::StreamExt;
use serde::Serialize;
use sqlx::{AssertSqlSafe, Column as _, Either, Executor, Row, SqlSafeStr, Statement};
use std::time::Instant;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Clase {
    Lectura,
    Cambio,
    /// Borra estructura o todos los registros de una tabla.
    Peligro,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Orden {
    pub sql: String,
    pub clase: Clase,
}

#[derive(Debug, Default, Serialize)]
pub struct Respuesta {
    pub sql: String,
    pub columnas: Vec<String>,
    pub filas: Vec<Vec<Option<String>>>,
    /// Hay más filas de las que se enseñan.
    pub mas: bool,
    /// Sin columnas: registros afectados.
    pub afectados: u64,
    pub milisegundos: u64,
}

fn es_letra(b: u8) -> bool {
    b == b'_' || b >= 0x80 || b.is_ascii_alphanumeric()
}

/// Separa las órdenes de un texto. El punto y coma de un texto, un comentario o un procedimiento no cuenta.
pub fn separar(motor: Motor, s: &str) -> Vec<Orden> {
    let b = s.as_bytes();
    let mut r = vec![];
    let mut fin = ";".to_string();
    let (mut i, mut desde) = (0, 0);
    let mut palabras: Vec<String> = vec![];
    let mut hondo = 0i32;
    let mut cerrar = |desde: usize, hasta: usize, palabras: &mut Vec<String>| {
        if !palabras.is_empty() {
            r.push(Orden { sql: s[desde..hasta].trim().to_string(), clase: clasificar(motor, palabras) });
        }
        palabras.clear();
    };
    while i < b.len() {
        let resto = &s[i..];
        let c = b[i];
        // MariaDB: «DELIMITER //» en su propia línea.
        if motor == Motor::Mariadb && palabras.is_empty() && resto.len() > 10 && resto.is_char_boundary(10) && resto[..10].eq_ignore_ascii_case("DELIMITER ") {
            let linea = resto.lines().next().unwrap_or("");
            if !linea[10..].trim().is_empty() {
                fin = linea[10..].trim().to_string();
            }
            i += linea.len();
            desde = i;
            continue;
        }
        if resto.starts_with(&fin) && (hondo <= 0 || fin != ";") {
            cerrar(desde, i, &mut palabras);
            i += fin.len();
            desde = i;
            hondo = 0;
        } else if resto.starts_with("--") || (c == b'#' && motor == Motor::Mariadb) {
            i += resto.find('\n').unwrap_or(resto.len());
        } else if resto.starts_with("/*") {
            let mut dentro = 0;
            while i < b.len() {
                if b[i..].starts_with(b"/*") && (dentro == 0 || motor == Motor::Postgres) {
                    dentro += 1;
                    i += 2;
                } else if b[i..].starts_with(b"*/") {
                    dentro -= 1;
                    i += 2;
                    if dentro == 0 {
                        break;
                    }
                } else {
                    i += 1;
                }
            }
        } else if matches!(c, b'\'' | b'"' | b'`') || (c == b'[' && motor == Motor::Sqlite) {
            let cierre = if c == b'[' { b']' } else { c };
            // En MariaDB, y en los textos E'...' de PostgreSQL, la barra inversa protege la letra siguiente.
            let barra = c == b'\'' && (motor == Motor::Mariadb || (motor == Motor::Postgres && i > 0 && matches!(b[i - 1], b'e' | b'E') && (i < 2 || !es_letra(b[i - 2]))));
            i += 1;
            while i < b.len() && b[i] != cierre {
                i += if barra && b[i] == b'\\' { 2 } else { 1 };
            }
            i = (i + 1).min(b.len());
            palabras.push("'".into());
        } else if c == b'$' && motor == Motor::Postgres && (i == 0 || !es_letra(b[i - 1])) {
            let largo = b[i + 1..].iter().take_while(|x| es_letra(**x)).count();
            if b.get(i + 1 + largo) == Some(&b'$') && !b[i + 1].is_ascii_digit() {
                let marca = &s[i..i + largo + 2];
                i = s[i + marca.len()..].find(marca).map_or(b.len(), |n| i + n + 2 * marca.len());
                palabras.push("'".into());
            } else {
                i += 1;
            }
        } else if es_letra(c) {
            let a = i;
            while i < b.len() && es_letra(b[i]) {
                i += 1;
            }
            let p = s[a..i].to_uppercase();
            let con_cuerpo = motor != Motor::Postgres
                && palabras.first().is_some_and(|p| p == "CREATE")
                && palabras.iter().take(12).any(|p| ["TRIGGER", "PROCEDURE", "FUNCTION", "EVENT"].contains(&p.as_str()));
            if con_cuerpo {
                match p.as_str() {
                    "BEGIN" | "CASE" if palabras.last().is_none_or(|u| u != "END") => hondo += 1,
                    "END" => {
                        let sigue: String = s[i..].trim_start().bytes().take_while(|b| es_letra(*b)).map(|b| (b as char).to_ascii_uppercase()).collect();
                        if !["IF", "LOOP", "WHILE", "REPEAT", "FOR"].contains(&sigue.as_str()) {
                            hondo -= 1;
                        }
                    }
                    _ => {}
                }
            }
            palabras.push(p);
        } else {
            if matches!(c, b'=' | b'(') {
                palabras.push((c as char).to_string());
            }
            i += 1;
            while i < b.len() && !s.is_char_boundary(i) {
                i += 1;
            }
        }
        i = i.min(b.len());
        while !s.is_char_boundary(i) {
            i += 1;
        }
    }
    cerrar(desde, b.len(), &mut palabras);
    r
}

fn clasificar(motor: Motor, p: &[String]) -> Clase {
    let tiene = |q: &str| p.iter().any(|x| x == q);
    let sin_parentesis = p.iter().find(|x| *x != "(").map(String::as_str).unwrap_or("");
    let escribe = ["INSERT", "UPDATE", "DELETE", "MERGE", "REPLACE"].iter().any(|q| tiene(q));
    match sin_parentesis {
        "SELECT" | "VALUES" | "TABLE" if !tiene("INTO") => Clase::Lectura,
        "SHOW" | "DESCRIBE" | "DESC" => Clase::Lectura,
        "EXPLAIN" if !(tiene("ANALYZE") && escribe) => Clase::Lectura,
        "WITH" if !escribe => Clase::Lectura,
        "PRAGMA" if motor == Motor::Sqlite && !tiene("=") => Clase::Lectura,
        "DROP" | "TRUNCATE" => Clase::Peligro,
        "ALTER" if tiene("DROP") => Clase::Peligro,
        "DELETE" | "UPDATE" | "WITH" if (tiene("DELETE") || tiene("UPDATE")) && !tiene("WHERE") => Clase::Peligro,
        _ => Clase::Cambio,
    }
}

/// Lo que el SQL común deja al de cada base: la estructura, el mantenimiento y las transacciones.
const PROPIAS: [&str; 24] = [
    "CREATE", "ALTER", "DROP", "TRUNCATE", "PRAGMA", "VACUUM", "ANALYZE", "REINDEX", "OPTIMIZE", "EXPLAIN", "SHOW", "DESCRIBE", "DESC", "WITH", "BEGIN", "START",
    "COMMIT", "ROLLBACK", "SET", "USE", "GRANT", "REVOKE", "REPLACE", "CALL",
];

/// Estas órdenes llevan su propia transacción o no admiten ninguna.
fn va_suelta(sql: &str) -> bool {
    let p: Vec<String> = sql.split(|c: char| !c.is_alphanumeric() && c != '_').filter(|p| !p.is_empty()).take(6).map(str::to_uppercase).collect();
    let primera = p.first().map(String::as_str).unwrap_or("");
    ["BEGIN", "START", "COMMIT", "ROLLBACK", "SAVEPOINT", "RELEASE", "END", "VACUUM", "PRAGMA", "ATTACH", "DETACH", "REINDEX", "SET", "USE", "LOCK"].contains(&primera)
        || p.iter().any(|x| x == "CONCURRENTLY")
        || (["CREATE", "DROP", "ALTER"].contains(&primera) && p.get(1).is_some_and(|x| ["DATABASE", "TABLESPACE", "SYSTEM"].contains(&x.as_str())))
}

/// Hace una orden sobre una conexión propia y recoge lo que devuelva.
macro_rules! pedir {
    ($con:expr, $m:ident, $sql:expr, $maximo:expr) => {{
        let antes = Instant::now();
        let mut r = Respuesta { sql: $sql.to_string(), ..Respuesta::default() };
        {
            let mut lineas = sqlx::raw_sql(AssertSqlSafe($sql.to_string())).fetch_many(&mut $con);
            while let Some(x) = lineas.next().await {
                match x? {
                    Either::Left(q) => r.afectados += q.rows_affected(),
                    Either::Right(f) => {
                        if r.columnas.is_empty() {
                            r.columnas = f.columns().iter().map(|c| c.name().to_string()).collect();
                        }
                        if r.filas.len() == $maximo {
                            r.mas = true;
                            break;
                        }
                        r.filas.push((0..f.columns().len()).map(|i| $m::celda(&f, i)).collect::<Resultado<_>>()?);
                    }
                }
            }
        }
        r.milisegundos = antes.elapsed().as_millis() as u64;
        r
    }};
}

impl Base {
    async fn traducir(&self, ordenes: &[Orden]) -> Resultado<(Vec<Orden>, Vec<Vec<Columna>>)> {
        let esquema = self.esquema().await?;
        let (mut hechas, mut salen) = (vec![], vec![]);
        for (i, o) in ordenes.iter().enumerate() {
            let primera: String = o.sql.trim_start().chars().take_while(|c| c.is_alphabetic()).collect::<String>().to_uppercase();
            let r = if PROPIAS.contains(&primera.as_str()) {
                Err(Error::Invalido(format!("{primera} se escribe de otra manera en cada base. Para usarla, desmarca «El mismo SQL en todas las bases».")))
            } else {
                crate::estandar::preparar(self.motor(), &o.sql, &esquema, &[])
            };
            let (c, columnas) = r.map_err(|e| if ordenes.len() > 1 { Error::Invalido(format!("Orden {} de {}: {e}", i + 1, ordenes.len())) } else { e })?;
            hechas.push(Orden { sql: c.sql, clase: o.clase });
            salen.push(columnas);
        }
        Ok((hechas, salen))
    }
    /// Dice qué falla en unas órdenes del SQL común, sin hacerlas.
    pub async fn revisar_comun(&self, ordenes: &[Orden]) -> Resultado<()> {
        self.traducir(ordenes).await.map(|_| ())
    }

    /// Como `hacer_guion`, con órdenes escritas en el SQL común: dan lo mismo en todas las bases.
    pub async fn hacer_comun(&self, ordenes: &[Orden], maximo: usize) -> Resultado<Vec<Respuesta>> {
        let (hechas, salen) = self.traducir(ordenes).await?;
        let mut r = self.hacer_guion(&hechas, maximo).await?;
        for ((r, o), columnas) in r.iter_mut().zip(ordenes).zip(salen) {
            r.sql = o.sql.clone();
            r.columnas = columnas.iter().map(|c| c.nombre.clone()).collect();
            for (v, c) in r.filas.iter_mut().flat_map(|f| f.iter_mut().zip(&columnas)) {
                let Some(s) = v else { continue };
                match c.tipo {
                    Tipo::Booleano => *s = if matches!(s.as_str(), "1" | "true" | "t") { "Sí" } else { "No" }.into(),
                    // «10.5000» y «10.5» son lo mismo: cada base lo escribe a su manera.
                    Tipo::Decimal if s.contains('.') && !s.contains(['e', 'E']) => s.truncate(s.trim_end_matches('0').trim_end_matches('.').len()),
                    _ => {}
                }
            }
        }
        Ok(r)
    }

    /// Hace varias órdenes en una conexión aparte, que después se cierra: lo que cambie en ella no afecta a las demás.
    /// Las lecturas no pueden modificar nada aunque lo intenten. Los cambios se hacen todos o ninguno, salvo los que no lo
    /// admiten y, en MariaDB, los de estructura.
    pub async fn hacer_guion(&self, ordenes: &[Orden], maximo: usize) -> Resultado<Vec<Respuesta>> {
        let lectura = ordenes.iter().all(|o| o.clase == Clase::Lectura);
        let juntas = !lectura && !ordenes.iter().any(|o| va_suelta(&o.sql));
        let (empezar, acabar) = match (self.motor(), lectura) {
            (Motor::Sqlite, true) => (Some("PRAGMA query_only = ON"), None),
            (Motor::Postgres, true) => (Some("BEGIN READ ONLY"), Some("ROLLBACK")),
            (Motor::Mariadb, true) => (Some("START TRANSACTION READ ONLY"), Some("ROLLBACK")),
            (Motor::Sqlite, _) if juntas => (Some("BEGIN IMMEDIATE"), Some("COMMIT")),
            _ if juntas => (Some("BEGIN"), Some("COMMIT")),
            _ => (None, None),
        };
        en_motor!(Grupo, &self.grupo, m, p => {
            let mut con = p.acquire().await?.detach();
            let r: Resultado<Vec<Respuesta>> = async {
                if let Some(o) = empezar {
                    sqlx::raw_sql(o).execute(&mut con).await?;
                }
                let mut todas = vec![];
                for (i, o) in ordenes.iter().enumerate() {
                    let hecha: Resultado<Respuesta> = async {
                        let mut r = pedir!(con, m, o.sql, maximo);
                        // Sin filas no llegan los nombres de las columnas.
                        if o.clase == Clase::Lectura && r.columnas.is_empty() {
                            if let Ok(s) = con.prepare(AssertSqlSafe(o.sql.clone()).into_sql_str()).await {
                                r.columnas = s.columns().iter().map(|c| c.name().to_string()).collect();
                            }
                        }
                        Ok(r)
                    }
                    .await;
                    match hecha {
                        Ok(r) => todas.push(r),
                        Err(e) if ordenes.len() > 1 => {
                            let trozo: String = o.sql.chars().take(80).collect();
                            return Err(Error::Invalido(format!("Orden {} de {}, «{trozo}»: {e}", i + 1, ordenes.len())));
                        }
                        Err(e) => return Err(e),
                    }
                }
                if let Some(o) = acabar {
                    sqlx::raw_sql(o).execute(&mut con).await?;
                }
                Ok(todas)
            }
            .await;
            use sqlx::Connection;
            // Cerrarla deshace lo que quedara a medias.
            let cerrada = con.close().await;
            let r = r?;
            if !lectura {
                cerrada?;
            }
            Ok(r)
        })
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn separa_y_clasifica() {
        let de = |m, s: &str| separar(m, s).into_iter().map(|o| (o.sql, o.clase)).collect::<Vec<_>>();
        let solo = |m, s: &str| de(m, s).len();
        assert_eq!(
            de(Motor::Sqlite, "-- uno; dos\nSELECT 'a;b', \"c;d\", [e;f] /* ; */;\n\n;update t set a=1;delete from t where x='ñ'; drop table t"),
            [
                ("-- uno; dos\nSELECT 'a;b', \"c;d\", [e;f] /* ; */".to_string(), Clase::Lectura),
                ("update t set a=1".into(), Clase::Peligro),
                ("delete from t where x='ñ'".into(), Clase::Cambio),
                ("drop table t".into(), Clase::Peligro),
            ]
        );
        let disparador = "CREATE TRIGGER x AFTER INSERT ON t BEGIN UPDATE t SET a = CASE WHEN 1 THEN 2 END; DELETE FROM u; END; SELECT 1";
        assert_eq!(solo(Motor::Sqlite, disparador), 2);
        let rutina = "CREATE PROCEDURE p() BEGIN IF 1 THEN SELECT 1; END IF; SELECT 'x\\';'; END; SELECT 2";
        assert_eq!(solo(Motor::Mariadb, rutina), 2);
        assert_eq!(solo(Motor::Mariadb, "DELIMITER //\nCREATE TRIGGER a BEFORE INSERT ON t FOR EACH ROW BEGIN SET @a = 1; END//\nDELIMITER ;\nSELECT 1; # fin;\nSELECT 2"), 3);
        assert_eq!(solo(Motor::Postgres, "CREATE FUNCTION f() RETURNS int AS $x$ BEGIN; RETURN 1; END $x$ LANGUAGE plpgsql; SELECT E'a\\';', $$;$$, $1"), 2);
        assert_eq!(solo(Motor::Postgres, "/* a /* b; */ c; */ SELECT 1"), 1);
        for (s, c) in [
            ("WITH a AS (SELECT 1) SELECT * FROM a", Clase::Lectura),
            ("WITH a AS (DELETE FROM t RETURNING *) SELECT * FROM a", Clase::Peligro),
            ("EXPLAIN ANALYZE DELETE FROM t WHERE a = 1", Clase::Cambio),
            ("SELECT * INTO b FROM a", Clase::Cambio),
            ("(SELECT 1)", Clase::Lectura),
            ("INSERT INTO t VALUES (1)", Clase::Cambio),
            ("ALTER TABLE t DROP COLUMN a", Clase::Peligro),
        ] {
            assert_eq!(de(Motor::Postgres, s)[0].1, c, "{s}");
        }
        assert!(de(Motor::Postgres, " ;; -- nada").is_empty());
    }
}
