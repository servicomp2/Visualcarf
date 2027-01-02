use crate::modelo::*;
use crate::sql::{Consulta, Parametro, a_json, id, leer_predeterminado};
use sqlx::sqlite::{SqliteArguments, SqliteConnectOptions, SqlitePoolOptions, SqliteRow};
use sqlx::{AssertSqlSafe, Row, Sqlite, SqlitePool, query::Query};

pub async fn conectar(archivo: &str) -> Resultado<SqlitePool> {
    if archivo.trim().is_empty() {
        return Err(Error::Invalido("Indica el archivo de la base de datos.".into()));
    }
    let opciones = SqliteConnectOptions::new()
        .filename(archivo)
        .create_if_missing(true)
        .foreign_keys(true)
        .collation("VCARF", alfabetico)
        .busy_timeout(std::time::Duration::from_secs(5));
    Ok(SqlitePoolOptions::new()
        .max_connections(4)
        .after_connect(|c, _| {
            Box::pin(async move {
                letras::registrar(c.lock_handle().await?.as_raw_handle().as_ptr()).map_err(sqlx::Error::Configuration)
            })
        })
        .connect_with(opciones).await?)
}

/// Orden de los textos en el SQL estándar: sin mirar mayúsculas, con los acentos en su sitio y la ñ detrás de la n.
/// El de SQLite solo entiende las letras inglesas.
fn alfabetico(a: &str, b: &str) -> std::cmp::Ordering {
    fn base(c: char) -> (char, bool) {
        let l = match c {
            'á' | 'à' | 'â' | 'ä' | 'ã' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'ö' | 'õ' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            'ñ' => return ('n', true),
            _ => c,
        };
        (l, false)
    }
    let bajo = |s: &'_ str| s.chars().flat_map(char::to_lowercase).collect::<Vec<_>>();
    let (a, b) = (bajo(a), bajo(b));
    a.iter().map(|c| base(*c)).cmp(b.iter().map(|c| base(*c))).then_with(|| a.cmp(&b))
}

/// `LIKE`, `UPPER` y `LOWER` de SQLite solo conocen las letras inglesas: para él, «MÉRIDA» no es «mérida».
/// Estas las sustituyen y hacen lo mismo que en PostgreSQL y MariaDB.
mod letras {
    use libsqlite3_sys as ffi;
    use std::ffi::{CStr, c_int};

    type Funcion = unsafe extern "C" fn(*mut ffi::sqlite3_context, c_int, *mut *mut ffi::sqlite3_value);

    pub fn registrar(db: *mut ffi::sqlite3) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let todas: [(&CStr, c_int, Funcion); 4] = [(c"like", 2, like), (c"like", 3, like), (c"upper", 1, upper), (c"lower", 1, lower)];
        for (nombre, datos, f) in todas {
            // SAFETY: `db` es una conexión abierta y bloqueada por quien llama; el nombre y las funciones viven siempre.
            let r = unsafe {
                ffi::sqlite3_create_function_v2(db, nombre.as_ptr(), datos, ffi::SQLITE_UTF8 | ffi::SQLITE_DETERMINISTIC | ffi::SQLITE_INNOCUOUS, std::ptr::null_mut(), Some(f), None, None, None)
            };
            if r != ffi::SQLITE_OK {
                return Err(format!("SQLite no admite la función {nombre:?} (código {r}).").into());
            }
        }
        Ok(())
    }

    /// El dato número `i`, como texto. `None` si está vacío.
    /// SAFETY: `l` tiene que ser la lista que da SQLite, con más de `i` datos.
    unsafe fn dato(l: *mut *mut ffi::sqlite3_value, i: usize) -> Option<String> {
        unsafe {
            let v = *l.add(i);
            let p = ffi::sqlite3_value_text(v);
            if p.is_null() {
                return None;
            }
            // El largo se pide después del texto: antes podría ser el de otra forma del dato.
            let n = usize::try_from(ffi::sqlite3_value_bytes(v)).unwrap_or(0);
            Some(String::from_utf8_lossy(std::slice::from_raw_parts(p, n)).into_owned())
        }
    }
    unsafe fn cambiar(ctx: *mut ffi::sqlite3_context, l: *mut *mut ffi::sqlite3_value, f: fn(&str) -> String) {
        unsafe {
            match dato(l, 0).map(|s| f(&s)) {
                // SQLite hace su propia copia antes de volver.
                Some(s) => ffi::sqlite3_result_text64(ctx, s.as_ptr().cast(), s.len() as u64, ffi::SQLITE_TRANSIENT(), ffi::SQLITE_UTF8 as u8),
                None => ffi::sqlite3_result_null(ctx),
            }
        }
    }
    unsafe extern "C" fn upper(ctx: *mut ffi::sqlite3_context, _: c_int, l: *mut *mut ffi::sqlite3_value) {
        unsafe { cambiar(ctx, l, str::to_uppercase) }
    }
    unsafe extern "C" fn lower(ctx: *mut ffi::sqlite3_context, _: c_int, l: *mut *mut ffi::sqlite3_value) {
        unsafe { cambiar(ctx, l, str::to_lowercase) }
    }
    /// «a LIKE b ESCAPE c» llega como like(b, a, c).
    unsafe extern "C" fn like(ctx: *mut ffi::sqlite3_context, n: c_int, l: *mut *mut ffi::sqlite3_value) {
        unsafe {
            let escape = if n == 3 { dato(l, 2) } else { Some(String::new()) };
            match (dato(l, 0), dato(l, 1), escape) {
                (Some(patron), Some(s), Some(e)) => ffi::sqlite3_result_int(ctx, encaja(&patron, &s, e.chars().next()).into()),
                _ => ffi::sqlite3_result_null(ctx),
            }
        }
    }

    enum Pieza {
        Letra(char),
        Una,
        Varias,
    }
    pub fn encaja(patron: &str, s: &str, escape: Option<char>) -> bool {
        let bajar = |c: char| c.to_lowercase().next().unwrap_or(c);
        let mut p = vec![];
        let mut l = patron.chars();
        while let Some(c) = l.next() {
            p.push(match c {
                _ if Some(c) == escape => match l.next() {
                    Some(c) => Pieza::Letra(bajar(c)),
                    None => return false,
                },
                '%' => Pieza::Varias,
                '_' => Pieza::Una,
                c => Pieza::Letra(bajar(c)),
            });
        }
        let s: Vec<char> = s.chars().map(bajar).collect();
        // El último «%» visto y hasta dónde llega: si algo no encaja, abarca una letra más.
        let (mut i, mut j, mut vuelta) = (0, 0, None);
        while i < s.len() {
            match p.get(j) {
                Some(Pieza::Varias) => {
                    vuelta = Some((i, j));
                    j += 1;
                }
                Some(Pieza::Una) => (i, j) = (i + 1, j + 1),
                Some(Pieza::Letra(c)) if *c == s[i] => (i, j) = (i + 1, j + 1),
                _ => match &mut vuelta {
                    Some((desde, k)) => {
                        *desde += 1;
                        (i, j) = (*desde, *k + 1);
                    }
                    None => return false,
                },
            }
        }
        p[j..].iter().all(|x| matches!(x, Pieza::Varias))
    }
}

#[cfg(test)]
#[test]
fn like_con_acentos() {
    let si = |p: &str, s: &str| assert!(letras::encaja(p, s, Some('!')), "{s} LIKE {p}");
    let no = |p: &str, s: &str| assert!(!letras::encaja(p, s, Some('!')), "{s} NOT LIKE {p}");
    for (p, s) in [("mé%", "MÉRIDA"), ("%ÑO", "añiñaño"), ("", ""), ("%", ""), ("a_c", "aéc"), ("%a%b%", "xxaxxabx"), ("100!%", "100%"), ("%!!", "hola!"), ("%aab", "aaaab")] {
        si(p, s);
    }
    for (p, s) in [("merida", "mérida"), ("_", ""), ("a%c", "abcd"), ("100!%", "1000"), ("a", "ab"), ("ab", "a"), ("a!", "a")] {
        no(p, s);
    }
}

fn armar(c: Consulta) -> Query<'static, Sqlite, SqliteArguments> {
    let mut q = sqlx::query(AssertSqlSafe(c.sql));
    for p in c.parametros {
        q = match p {
            Parametro::Nulo => q.bind(None::<String>),
            Parametro::Texto(s) => q.bind(s),
            Parametro::Entero(n) => q.bind(n),
            Parametro::Real(n) => q.bind(n),
        };
    }
    q
}

pub async fn ejecutar<'e>(p: impl sqlx::SqliteExecutor<'e>, c: Consulta) -> Resultado<u64> {
    Ok(armar(c).execute(p).await?.rows_affected())
}

pub async fn contar<'e>(p: impl sqlx::SqliteExecutor<'e>, c: Consulta) -> Resultado<i64> {
    Ok(armar(c).fetch_one(p).await?.try_get(0)?)
}

pub async fn filas<'e>(p: impl sqlx::SqliteExecutor<'e>, c: Consulta, columnas: &[Columna]) -> Resultado<Vec<Fila>> {
    let leer = |f: SqliteRow| -> Resultado<Fila> {
        columnas.iter().enumerate().map(|(i, c)| Ok((c.nombre.clone(), a_json(c, f.try_get(i)?)))).collect()
    };
    armar(c).fetch_all(p).await?.into_iter().map(leer).collect()
}

fn tipo(nativo: &str) -> Tipo {
    let n = nativo.to_uppercase();
    let tiene = |partes: &[&str]| partes.iter().any(|p| n.contains(p));
    // Así describe SQLite las columnas calculadas de una vista.
    if n == "NUM" {
        return Tipo::Decimal;
    }
    if tiene(&["BOOL"]) {
        Tipo::Booleano
    } else if tiene(&["DATETIME", "TIMESTAMP"]) {
        Tipo::FechaHora
    } else if n == "DATE" {
        Tipo::Fecha
    } else if tiene(&["INT"]) {
        Tipo::Entero
    } else if tiene(&["CHAR"]) {
        Tipo::Texto
    } else if tiene(&["TEXT", "CLOB"]) {
        Tipo::TextoLargo
    } else if tiene(&["REAL", "FLOA", "DOUB", "NUMERIC", "DECIMAL"]) {
        Tipo::Decimal
    } else {
        Tipo::Otro
    }
}

pub async fn esquema(p: &SqlitePool) -> Resultado<Vec<Tabla>> {
    let nombres: Vec<(String, String, bool)> = sqlx::query_as(
        "SELECT name, sql, type = 'view' FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name",
    )
    .fetch_all(p)
    .await?;
    let mut tablas = vec![];
    for (nombre, creacion, vista) in nombres {
        let relaciones: Vec<(String, String, String)> =
            sqlx::query_as("SELECT \"from\", \"table\", on_delete FROM pragma_foreign_key_list(?1)")
                .bind(&nombre)
                .fetch_all(p)
                .await?;
        let filas = sqlx::query(AssertSqlSafe(format!("PRAGMA table_info({})", id(&nombre)))).fetch_all(p).await;
        let filas = match filas {
            // Una vista que usa algo que ya no existe no debe impedir trabajar con lo demás.
            Err(_) if vista => continue,
            f => f?,
        };
        let anotados = if vista { crate::consultas::tipos_anotados(&creacion) } else { vec![] };
        let claves = filas.iter().filter(|f| f.get::<i64, _>("pk") > 0).count();
        let sin_rowid = creacion.to_uppercase().contains("WITHOUT ROWID");
        let columnas = filas
            .iter()
            .enumerate()
            .map(|(i, f)| {
                let campo: String = f.get("name");
                let nativo: String = f.get("type");
                let clave = f.get::<i64, _>("pk") > 0;
                let tipo = anotados.get(i).copied().unwrap_or_else(|| tipo(&nativo));
                let relacion = relaciones.iter().find(|(de, ..)| *de == campo);
                Columna {
                    tipo,
                    obligatoria: f.get::<i64, _>("notnull") != 0,
                    clave,
                    // En SQLite, INTEGER PRIMARY KEY se numera solo.
                    automatica: clave && claves == 1 && !sin_rowid && nativo.eq_ignore_ascii_case("INTEGER"),
                    referencia: relacion.map(|(_, a, _)| a.clone()),
                    al_borrar: relacion.map(|(.., b)| al_borrar(b)).unwrap_or_default(),
                    predeterminado: leer_predeterminado(Motor::Sqlite, tipo, f.get("dflt_value")),
                    nombre: campo,
                    nativo,
                }
            })
            .collect();
        tablas.push(Tabla { nombre, columnas, vista, indices: vec![] });
    }
    Ok(tablas)
}

/// Índices de cada tabla, sin el de la clave.
pub async fn indices(p: &SqlitePool) -> Resultado<Vec<(String, Indice)>> {
    let filas: Vec<(String, String, bool, String, bool, Option<String>)> = sqlx::query_as(
        "SELECT m.name, l.name, l.\"unique\", l.origin, l.partial, i.name
         FROM sqlite_master m JOIN pragma_index_list(m.name) l JOIN pragma_index_info(l.name) i
         WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND l.origin <> 'pk'
         ORDER BY m.name, l.name, i.seqno",
    )
    .fetch_all(p)
    .await?;
    let mut r: Vec<(String, Indice)> = vec![];
    for (tabla, nombre, unico, origen, parcial, campo) in filas {
        agrupar(&mut r, tabla, Indice { nombre, unico, restriccion: origen == "u", especial: parcial, columnas: vec![] }, campo);
    }
    Ok(r)
}

/// Una celda como texto. Lo que no lo es se resume.
pub fn celda(f: &SqliteRow, i: usize) -> Resultado<Option<String>> {
    let v: Option<Vec<u8>> = f.try_get_unchecked(i)?;
    Ok(v.map(crate::modelo::como_texto))
}
