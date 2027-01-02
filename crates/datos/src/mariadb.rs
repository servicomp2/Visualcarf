use crate::modelo::*;
use crate::sql::{Consulta, Parametro, a_json, leer_predeterminado};
use std::collections::HashMap;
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
        // Qué puede salir junto a un total lo comprueba VisualCarf: MariaDB rechazaría agrupar por el texto exacto.
        .after_connect(|c, _| {
            Box::pin(async move {
                c.execute("SET SESSION sql_mode = CONCAT(REPLACE(@@sql_mode, 'ONLY_FULL_GROUP_BY', ''), ',ANSI_QUOTES,STRICT_ALL_TABLES')").await?;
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
    // Consultas sencillas que se juntan aquí: cruzar information_schema dentro del servidor tarda cientos de veces más.
    let clases: HashMap<String, String> = sqlx::query_as(
        "SELECT CAST(TABLE_NAME AS CHAR), CAST(TABLE_TYPE AS CHAR) FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE IN ('BASE TABLE', 'VIEW')",
    )
    .fetch_all(p)
    .await?
    .into_iter()
    .collect();
    let acciones: HashMap<(String, String), String> = sqlx::query_as::<_, (String, String, String)>(
        "SELECT CAST(TABLE_NAME AS CHAR), CAST(CONSTRAINT_NAME AS CHAR), CAST(DELETE_RULE AS CHAR)
         FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()",
    )
    .fetch_all(p)
    .await?
    .into_iter()
    .map(|(t, r, a)| ((t, r), a))
    .collect();
    let mut relaciones: HashMap<(String, String), (String, AlBorrar)> = HashMap::new();
    for (tabla, campo, relacion, otra) in sqlx::query_as::<_, (String, String, String, String)>(
        "SELECT CAST(TABLE_NAME AS CHAR), CAST(COLUMN_NAME AS CHAR), CAST(CONSTRAINT_NAME AS CHAR), CAST(REFERENCED_TABLE_NAME AS CHAR)
         FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL",
    )
    .fetch_all(p)
    .await?
    {
        let accion = acciones.get(&(tabla.clone(), relacion)).map(|a| al_borrar(a)).unwrap_or_default();
        relaciones.entry((tabla, campo)).or_insert((otra, accion));
    }
    let filas = sqlx::query(
        "SELECT CAST(TABLE_NAME AS CHAR) AS tabla, CAST(COLUMN_DEFAULT AS CHAR) AS predeterminado, CAST(COLUMN_NAME AS CHAR) AS campo,
                CAST(COLUMN_TYPE AS CHAR) AS nativo, CAST(IS_NULLABLE AS CHAR) AS nulo, CAST(COLUMN_KEY AS CHAR) AS llave, CAST(EXTRA AS CHAR) AS extra
         FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION",
    )
    .fetch_all(p)
    .await?;
    let mut tablas: Vec<Tabla> = vec![];
    for f in filas {
        let nombre: String = f.try_get("tabla")?;
        let Some(clase) = clases.get(&nombre) else { continue };
        let campo: String = f.try_get("campo")?;
        let relacion = relaciones.remove(&(nombre.clone(), campo.clone()));
        if tablas.last().is_none_or(|t| t.nombre != nombre) {
            tablas.push(Tabla { nombre, vista: clase == "VIEW", ..Tabla::default() });
        }
        let nativo: String = f.try_get("nativo")?;
        tablas.last_mut().unwrap().columnas.push(Columna {
            nombre: campo,
            predeterminado: leer_predeterminado(Motor::Mariadb, tipo(&nativo), f.try_get("predeterminado")?),
            al_borrar: relacion.as_ref().map(|r| r.1).unwrap_or_default(),
            tipo: tipo(&nativo),
            nativo,
            obligatoria: f.try_get::<String, _>("nulo")? == "NO",
            clave: f.try_get::<String, _>("llave")? == "PRI",
            automatica: f.try_get::<String, _>("extra")?.contains("auto_increment"),
            referencia: relacion.map(|r| r.0),
        });
    }
    Ok(tablas)
}

/// Índices de cada tabla, sin el de la clave.
pub async fn indices(p: &MySqlPool) -> Resultado<Vec<(String, Indice)>> {
    let filas: Vec<(String, String, i64, Option<String>)> = sqlx::query_as(
        "SELECT CAST(TABLE_NAME AS CHAR), CAST(INDEX_NAME AS CHAR), CAST(NON_UNIQUE AS SIGNED), CAST(COLUMN_NAME AS CHAR)
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE() AND INDEX_NAME <> 'PRIMARY'
         ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX",
    )
    .fetch_all(p)
    .await?;
    let mut r: Vec<(String, Indice)> = vec![];
    for (tabla, nombre, repite, campo) in filas {
        agrupar(&mut r, tabla, Indice { nombre, unico: repite == 0, ..Indice::default() }, campo);
    }
    Ok(r)
}

/// Lo que MODIFY COLUMN borraría si no se repite: la ordenación de los textos y el comentario.
pub async fn detalles(p: &MySqlPool, tabla: &str, columna: &str) -> Resultado<(Option<String>, Option<String>, String)> {
    Ok(sqlx::query_as(
        "SELECT CAST(CHARACTER_SET_NAME AS CHAR), CAST(COLLATION_NAME AS CHAR), CAST(COLUMN_COMMENT AS CHAR)
         FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
    )
    .bind(tabla)
    .bind(columna)
    .fetch_one(p)
    .await?)
}

/// Una celda como texto. Lo que no lo es se resume.
pub fn celda(f: &MySqlRow, i: usize) -> Resultado<Option<String>> {
    let v: Option<Vec<u8>> = f.try_get_unchecked(i)?;
    Ok(v.map(crate::modelo::como_texto))
}
