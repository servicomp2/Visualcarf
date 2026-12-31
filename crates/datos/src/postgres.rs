use crate::modelo::*;
use crate::sql::{Consulta, Parametro, a_json};
use sqlx::postgres::{PgArguments, PgConnectOptions, PgPoolOptions, PgRow, PgSslMode};
use sqlx::{AssertSqlSafe, PgPool, Postgres, Row, query::Query};

pub async fn conectar(s: &Servidor) -> Resultado<PgPool> {
    if s.servidor.trim().is_empty() || s.base.trim().is_empty() || s.usuario.trim().is_empty() {
        return Err(Error::Invalido("Indica el servidor, la base de datos y el usuario.".into()));
    }
    let mut opciones = PgConnectOptions::new()
        .host(s.servidor.trim())
        .port(s.puerto)
        .database(s.base.trim())
        .username(s.usuario.trim())
        .application_name("VisualCarf")
        .ssl_mode(if s.cifrado { PgSslMode::VerifyFull } else { PgSslMode::Prefer });
    if !s.contrasena.is_empty() {
        opciones = opciones.password(&s.contrasena);
    }
    Ok(PgPoolOptions::new()
        .max_connections(4)
        .acquire_timeout(std::time::Duration::from_secs(10))
        .connect_with(opciones)
        .await?)
}

fn armar(c: Consulta) -> Query<'static, Postgres, PgArguments> {
    let mut q = sqlx::query(AssertSqlSafe(c.sql));
    for p in c.parametros {
        q = q.bind(match p {
            Parametro::Nulo => None,
            Parametro::Texto(s) => Some(s),
            Parametro::Entero(n) => Some(n.to_string()),
            Parametro::Real(n) => Some(n.to_string()),
        });
    }
    q
}

pub async fn ejecutar<'e>(p: impl sqlx::PgExecutor<'e>, c: Consulta) -> Resultado<u64> {
    Ok(armar(c).execute(p).await?.rows_affected())
}

pub async fn contar<'e>(p: impl sqlx::PgExecutor<'e>, c: Consulta) -> Resultado<i64> {
    Ok(armar(c).fetch_one(p).await?.try_get(0)?)
}

pub async fn filas<'e>(p: impl sqlx::PgExecutor<'e>, c: Consulta, columnas: &[Columna]) -> Resultado<Vec<Fila>> {
    let leer = |f: PgRow| -> Resultado<Fila> {
        columnas.iter().enumerate().map(|(i, c)| Ok((c.nombre.clone(), a_json(c, f.try_get(i)?)))).collect()
    };
    armar(c).fetch_all(p).await?.into_iter().map(leer).collect()
}

fn tipo(nativo: &str) -> Tipo {
    match nativo.split('(').next().unwrap_or("").trim() {
        "character varying" | "character" => Tipo::Texto,
        "text" => Tipo::TextoLargo,
        "smallint" | "integer" | "bigint" => Tipo::Entero,
        "numeric" | "real" | "double precision" => Tipo::Decimal,
        "boolean" => Tipo::Booleano,
        "date" => Tipo::Fecha,
        "timestamp without time zone" => Tipo::FechaHora,
        // «timestamp(3) without time zone» queda cortado en el paréntesis.
        "timestamp" if nativo.ends_with("without time zone") => Tipo::FechaHora,
        _ => Tipo::Otro,
    }
}

pub async fn esquema(p: &PgPool) -> Resultado<Vec<Tabla>> {
    let filas = sqlx::query(
        "SELECT c.relname::text AS tabla, a.attname::text AS campo,
                format_type(a.atttypid, a.atttypmod) AS nativo, a.attnotnull AS obligatoria,
                EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.oid AND i.indisprimary
                        AND a.attnum = ANY (i.indkey)) AS clave,
                (a.attidentity <> '' OR COALESCE(pg_get_expr(d.adbin, d.adrelid), '') LIKE 'nextval(%') AS automatica,
                (SELECT r.relname::text FROM pg_constraint k JOIN pg_class r ON r.oid = k.confrelid
                 WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.conkey = ARRAY[a.attnum] LIMIT 1) AS referencia
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
         LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
         WHERE c.relkind IN ('r', 'p') AND n.nspname = current_schema()
         ORDER BY c.relname, a.attnum",
    )
    .fetch_all(p)
    .await?;
    let mut tablas: Vec<Tabla> = vec![];
    for f in filas {
        let nombre: String = f.try_get("tabla")?;
        if tablas.last().is_none_or(|t| t.nombre != nombre) {
            tablas.push(Tabla { nombre, columnas: vec![] });
        }
        // Una tabla sin campos es válida en PostgreSQL.
        let Some(campo) = f.try_get::<Option<String>, _>("campo")? else { continue };
        let nativo: String = f.try_get("nativo")?;
        tablas.last_mut().unwrap().columnas.push(Columna {
            nombre: campo,
            tipo: tipo(&nativo),
            nativo,
            obligatoria: f.try_get("obligatoria")?,
            clave: f.try_get("clave")?,
            automatica: f.try_get("automatica")?,
            referencia: f.try_get("referencia")?,
        });
    }
    Ok(tablas)
}
