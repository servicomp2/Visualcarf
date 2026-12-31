use crate::modelo::*;
use crate::sql::{Consulta, Parametro, a_json, id};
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
        .busy_timeout(std::time::Duration::from_secs(5));
    Ok(SqlitePoolOptions::new().max_connections(4).connect_with(opciones).await?)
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
    let nombres: Vec<(String, String)> = sqlx::query_as(
        "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name",
    )
    .fetch_all(p)
    .await?;
    let mut tablas = vec![];
    for (nombre, creacion) in nombres {
        let relaciones: Vec<(String, String)> =
            sqlx::query_as("SELECT \"from\", \"table\" FROM pragma_foreign_key_list(?1)")
                .bind(&nombre)
                .fetch_all(p)
                .await?;
        let filas = sqlx::query(AssertSqlSafe(format!("PRAGMA table_info({})", id(&nombre)))).fetch_all(p).await?;
        let claves = filas.iter().filter(|f| f.get::<i64, _>("pk") > 0).count();
        let sin_rowid = creacion.to_uppercase().contains("WITHOUT ROWID");
        let columnas = filas
            .iter()
            .map(|f| {
                let campo: String = f.get("name");
                let nativo: String = f.get("type");
                let clave = f.get::<i64, _>("pk") > 0;
                Columna {
                    tipo: tipo(&nativo),
                    obligatoria: f.get::<i64, _>("notnull") != 0,
                    clave,
                    // En SQLite, INTEGER PRIMARY KEY se numera solo.
                    automatica: clave && claves == 1 && !sin_rowid && nativo.eq_ignore_ascii_case("INTEGER"),
                    referencia: relaciones.iter().find(|(de, _)| *de == campo).map(|(_, a)| a.clone()),
                    nombre: campo,
                    nativo,
                }
            })
            .collect();
        tablas.push(Tabla { nombre, columnas });
    }
    Ok(tablas)
}
