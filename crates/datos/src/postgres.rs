use crate::modelo::*;
use crate::sql::{Consulta, Parametro, a_json, leer_predeterminado};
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
        "SELECT c.relname::text AS tabla, c.relkind IN ('v', 'm') AS vista, a.attname::text AS campo,
                format_type(a.atttypid, a.atttypmod) AS nativo, a.attnotnull AS obligatoria,
                EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.oid AND i.indisprimary
                        AND a.attnum = ANY (i.indkey)) AS clave,
                (a.attidentity <> '' OR COALESCE(pg_get_expr(d.adbin, d.adrelid), '') LIKE 'nextval(%') AS automatica,
                pg_get_expr(d.adbin, d.adrelid) AS predeterminado, f.tabla AS referencia, f.accion AS al_borrar
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
         LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
         LEFT JOIN LATERAL (SELECT r.relname::text AS tabla, k.confdeltype::text AS accion FROM pg_constraint k JOIN pg_class r ON r.oid = k.confrelid
                 WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.conkey = ARRAY[a.attnum] LIMIT 1) f ON true
         WHERE c.relkind IN ('r', 'p', 'v', 'm') AND n.nspname = current_schema()
         ORDER BY c.relname, a.attnum",
    )
    .fetch_all(p)
    .await?;
    let mut tablas: Vec<Tabla> = vec![];
    for f in filas {
        let nombre: String = f.try_get("tabla")?;
        if tablas.last().is_none_or(|t| t.nombre != nombre) {
            tablas.push(Tabla { nombre, vista: f.try_get("vista")?, ..Tabla::default() });
        }
        // Una tabla sin campos es válida en PostgreSQL.
        let Some(campo) = f.try_get::<Option<String>, _>("campo")? else { continue };
        let nativo: String = f.try_get("nativo")?;
        let tipo = tipo(&nativo);
        let automatica = f.try_get("automatica")?;
        tablas.last_mut().unwrap().columnas.push(Columna {
            nombre: campo,
            tipo,
            nativo,
            obligatoria: f.try_get("obligatoria")?,
            clave: f.try_get("clave")?,
            automatica,
            referencia: f.try_get("referencia")?,
            al_borrar: f.try_get::<Option<String>, _>("al_borrar")?.map(|a| al_borrar(&a)).unwrap_or_default(),
            predeterminado: if automatica { None } else { leer_predeterminado(Motor::Postgres, tipo, f.try_get("predeterminado")?) },
        });
    }
    Ok(tablas)
}

/// Índices de cada tabla, sin el de la clave.
pub async fn indices(p: &PgPool) -> Resultado<Vec<(String, Indice)>> {
    let filas: Vec<(String, String, bool, bool, bool, Option<String>)> = sqlx::query_as(
        "SELECT t.relname::text, x.relname::text, i.indisunique,
                EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = x.oid AND k.contype = 'u' AND k.conrelid = t.oid),
                i.indpred IS NOT NULL OR i.indexprs IS NOT NULL, a.attname::text
         FROM pg_index i
         JOIN pg_class t ON t.oid = i.indrelid
         JOIN pg_class x ON x.oid = i.indexrelid
         JOIN pg_namespace n ON n.oid = t.relnamespace
         CROSS JOIN LATERAL unnest(i.indkey::int2[]) WITH ORDINALITY AS k(campo, orden)
         LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.campo AND k.campo > 0
         WHERE n.nspname = current_schema() AND NOT i.indisprimary AND k.orden <= i.indnkeyatts
         ORDER BY t.relname, x.relname, k.orden",
    )
    .fetch_all(p)
    .await?;
    let mut r: Vec<(String, Indice)> = vec![];
    for (tabla, nombre, unico, restriccion, especial, campo) in filas {
        agrupar(&mut r, tabla, Indice { nombre, unico, restriccion, especial, columnas: vec![] }, campo);
    }
    Ok(r)
}

/// Una celda tal como la escribe PostgreSQL.
pub fn celda(f: &PgRow, i: usize) -> Resultado<Option<String>> {
    use sqlx::ValueRef;
    let v = f.try_get_raw(i)?;
    if v.is_null() {
        return Ok(None);
    }
    v.as_str().map(|s| Some(s.to_string())).map_err(|e| Error::Sql(sqlx::Error::Decode(e)))
}
