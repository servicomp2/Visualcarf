use crate::modelo::*;
use crate::sql::{Consulta, Parametro, a_json};
use sqlx::mysql::{MySqlArguments, MySqlConnectOptions, MySqlPoolOptions, MySqlRow, MySqlSslMode};
use sqlx::{AssertSqlSafe, Executor, MySql, MySqlPool, Row, query::Query};

pub async fn conectar(s: &Servidor) -> Resultado<MySqlPool> {
    if s.servidor.trim().is_empty() || s.base.trim().is_empty() || s.usuario.trim().is_empty() {
        return Err(Error::Invalido("Indica el servidor, la base de datos y el usuario.".into()));
    }
    let mut opciones = MySqlConnectOptions::new()
        .host(s.servidor.trim())
        .port(s.puerto)
        .database(s.base.trim())
        .username(s.usuario.trim())
        .ssl_mode(if s.cifrado { MySqlSslMode::VerifyIdentity } else { MySqlSslMode::Preferred });
    if !s.contrasena.is_empty() {
        opciones = opciones.password(&s.contrasena);
    }
    let pool = MySqlPoolOptions::new()
        .max_connections(4)
        .acquire_timeout(std::time::Duration::from_secs(10))
        // Comillas dobles para los nombres, como en los demás motores, y error en lugar de recortar valores.
        .after_connect(|c, _| {
            Box::pin(async move {
                c.execute("SET SESSION sql_mode = CONCAT(@@sql_mode, ',ANSI_QUOTES,STRICT_ALL_TABLES')").await?;
                Ok(())
            })
        })
        .connect_with(opciones)
        .await?;
    let version: String = sqlx::query_scalar("SELECT CAST(VERSION() AS CHAR)").fetch_one(&pool).await?;
    if !admitida(&version) {
        pool.close().await;
        return Err(Error::Invalido(format!("Se necesita MariaDB 10.5 o posterior. El servidor es: {version}.")));
    }
    Ok(pool)
}

fn admitida(version: &str) -> bool {
    let mut n = version.split(['.', '-']).map(|p| p.parse::<u32>().unwrap_or(0));
    version.contains("MariaDB") && (n.next().unwrap_or(0), n.next().unwrap_or(0)) >= (10, 5)
}

fn armar(c: Consulta) -> Query<'static, MySql, MySqlArguments> {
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

pub async fn ejecutar<'e>(p: impl sqlx::MySqlExecutor<'e>, c: Consulta) -> Resultado<u64> {
    Ok(armar(c).execute(p).await?.rows_affected())
}

pub async fn contar<'e>(p: impl sqlx::MySqlExecutor<'e>, c: Consulta) -> Resultado<i64> {
    Ok(armar(c).fetch_one(p).await?.try_get(0)?)
}

pub async fn filas<'e>(p: impl sqlx::MySqlExecutor<'e>, c: Consulta, columnas: &[Columna]) -> Resultado<Vec<Fila>> {
    let leer = |f: MySqlRow| -> Resultado<Fila> {
        columnas.iter().enumerate().map(|(i, c)| Ok((c.nombre.clone(), a_json(c, f.try_get(i)?)))).collect()
    };
    armar(c).fetch_all(p).await?.into_iter().map(leer).collect()
}

/// Nombres de las relaciones en las que participa un campo.
pub async fn relaciones(p: &MySqlPool, tabla: &str, columna: &str) -> Resultado<Vec<String>> {
    Ok(sqlx::query_scalar(
        "SELECT CAST(CONSTRAINT_NAME AS CHAR) FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL",
    )
    .bind(tabla)
    .bind(columna)
    .fetch_all(p)
    .await?)
}

fn tipo(nativo: &str) -> Tipo {
    match nativo.split(['(', ' ']).next().unwrap_or("") {
        "tinyint" if nativo.starts_with("tinyint(1)") => Tipo::Booleano,
        "varchar" | "char" => Tipo::Texto,
        "text" | "tinytext" | "mediumtext" | "longtext" => Tipo::TextoLargo,
        "tinyint" | "smallint" | "mediumint" | "int" | "bigint" => Tipo::Entero,
        "decimal" | "float" | "double" => Tipo::Decimal,
        "date" => Tipo::Fecha,
        "datetime" | "timestamp" => Tipo::FechaHora,
        _ => Tipo::Otro,
    }
}

pub async fn esquema(p: &MySqlPool) -> Resultado<Vec<Tabla>> {
    let filas = sqlx::query(
        "SELECT CAST(c.TABLE_NAME AS CHAR) AS tabla, CAST(c.COLUMN_NAME AS CHAR) AS campo,
                CAST(c.COLUMN_TYPE AS CHAR) AS nativo, CAST(c.IS_NULLABLE AS CHAR) AS nulo,
                CAST(c.COLUMN_KEY AS CHAR) AS llave, CAST(c.EXTRA AS CHAR) AS extra,
                (SELECT CAST(k.REFERENCED_TABLE_NAME AS CHAR) FROM information_schema.KEY_COLUMN_USAGE k
                 WHERE k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME
                   AND k.COLUMN_NAME = c.COLUMN_NAME AND k.REFERENCED_TABLE_NAME IS NOT NULL LIMIT 1) AS referencia
         FROM information_schema.COLUMNS c
         JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
         WHERE c.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE'
         ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION",
    )
    .fetch_all(p)
    .await?;
    let mut tablas: Vec<Tabla> = vec![];
    for f in filas {
        let nombre: String = f.try_get("tabla")?;
        if tablas.last().is_none_or(|t| t.nombre != nombre) {
            tablas.push(Tabla { nombre, columnas: vec![] });
        }
        let nativo: String = f.try_get("nativo")?;
        tablas.last_mut().unwrap().columnas.push(Columna {
            nombre: f.try_get("campo")?,
            tipo: tipo(&nativo),
            nativo,
            obligatoria: f.try_get::<String, _>("nulo")? == "NO",
            clave: f.try_get::<String, _>("llave")? == "PRI",
            automatica: f.try_get::<String, _>("extra")?.contains("auto_increment"),
            referencia: f.try_get("referencia")?,
        });
    }
    Ok(tablas)
}
