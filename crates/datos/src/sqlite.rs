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
    Ok(SqlitePoolOptions::new().max_connections(4).connect_with(opciones).await?)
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
