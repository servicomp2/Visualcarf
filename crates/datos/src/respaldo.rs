//! Copia de seguridad en un solo archivo, igual para todos los motores: una copia hecha en
//! SQLite se puede restaurar en PostgreSQL.

use crate::sql::{self, Consulta};
use crate::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;

const MARCA: &[u8] = b"VCARF-RESPALDO-1\n";
/// Lo máximo que se acepta al descomprimir: 2 GB.
const MAXIMO: usize = 2 << 30;

#[derive(Serialize, Deserialize)]
pub(crate) struct Contenido {
    /// De qué motor viene: los tipos propios de uno no existen en otro.
    #[serde(default)]
    motor: Option<Motor>,
    pub tablas: Vec<TablaGuardada>,
}

#[derive(Serialize, Deserialize)]
pub(crate) struct TablaGuardada {
    #[serde(flatten)]
    pub tabla: Tabla,
    /// Solo los valores, en el orden de las columnas.
    pub filas: Vec<Vec<Value>>,
}

#[derive(Debug, Serialize)]
pub struct Resumen {
    pub tablas: usize,
    pub registros: usize,
}

fn dañado() -> Error {
    Error::Invalido("El archivo no es una copia de seguridad válida o está dañado.".into())
}

pub async fn crear(base: &Base) -> Resultado<(Vec<u8>, Resumen)> {
    // Dentro de una transacción, la copia es de un solo instante aunque otros sigan trabajando.
    let b = base.iniciar().await?;
    let r = leer(&b).await;
    b.deshacer().await?;
    let contenido = r?;
    let resumen = Resumen { tablas: contenido.tablas.len(), registros: contenido.tablas.iter().map(|t| t.filas.len()).sum() };
    let json = serde_json::to_vec(&contenido).map_err(|_| dañado())?;
    let mut salida = MARCA.to_vec();
    salida.extend(miniz_oxide::deflate::compress_to_vec_zlib(&json, 6));
    Ok((salida, resumen))
}

pub(crate) async fn leer(b: &Base) -> Resultado<Contenido> {
    if b.motor() == Motor::Postgres {
        b.ejecutar_directo("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ").await?;
    }
    let mut tablas = vec![];
    for tabla in b.estructura_guardable().await? {
        let filas = b.filas(sql::todo(b.motor(), &tabla), &tabla.columnas).await?;
        let filas = filas.into_iter().map(|mut f| tabla.columnas.iter().map(|c| f.remove(&c.nombre).unwrap_or_default()).collect()).collect();
        tablas.push(TablaGuardada { tabla, filas });
    }
    Ok(Contenido { motor: Some(b.motor()), tablas })
}

/// Cambia todos los datos por los de la copia. Si algo falla, todo queda como estaba.
pub async fn restaurar(base: &Base, archivo: &[u8]) -> Resultado<Resumen> {
    let comprimido = archivo.strip_prefix(MARCA).ok_or_else(dañado)?;
    let json = miniz_oxide::inflate::decompress_to_vec_zlib_with_limit(comprimido, MAXIMO).map_err(|_| dañado())?;
    let copia: Contenido = serde_json::from_slice(&json).map_err(|_| dañado())?;
    let copia_de = copia.motor;
    let mut copia = en_orden(copia.tablas)?;

    let mut actuales = base.esquema_completo().await?;
    for g in &copia {
        if !actuales.iter().any(|t| t.nombre == g.tabla.nombre) {
            let t = adaptar(&g.tabla, copia_de, base.motor());
            base.ejecutar(sql::crear_tabla(base.motor(), &t, &actuales)?).await?;
            for i in t.indices.iter().filter(|i| !i.especial) {
                base.ejecutar(sql::crear_indice(base.motor(), &t, i)?).await?;
            }
            actuales = base.esquema_completo().await?;
        }
    }
    // Los tipos son los de esta base, que puede no ser del mismo motor que la copia.
    for g in &mut copia {
        let actual = actuales.iter().find(|t| t.nombre == g.tabla.nombre).ok_or_else(dañado)?;
        for c in &mut g.tabla.columnas {
            *c = actual.columna(&c.nombre)?.clone();
        }
        if g.filas.iter().any(|f| f.len() != g.tabla.columnas.len()) {
            return Err(dañado());
        }
    }
    let resumen = Resumen { tablas: copia.len(), registros: copia.iter().map(|t| t.filas.len()).sum() };
    let b = base.iniciar().await?;
    match escribir(&b, copia).await {
        Ok(()) => b.confirmar().await?,
        Err(e) => {
            b.deshacer().await?;
            return Err(e);
        }
    }
    Ok(resumen)
}

async fn escribir(b: &Base, copia: Vec<TablaGuardada>) -> Resultado<()> {
    // MariaDB comprueba las relaciones registro a registro: una tabla relacionada consigo misma no se dejaría vaciar.
    let maria = b.motor() == Motor::Mariadb;
    if maria {
        b.ejecutar_directo("SET SESSION FOREIGN_KEY_CHECKS = 0").await?;
    }
    let mut vaciado = Ok(());
    for g in copia.iter().rev() {
        vaciado = b.ejecutar(Consulta::simple(format!("DELETE FROM {}", sql::id(&g.tabla.nombre)))).await.map(|_| ());
        if vaciado.is_err() {
            break;
        }
    }
    if maria {
        b.ejecutar_directo("SET SESSION FOREIGN_KEY_CHECKS = 1").await?;
    }
    vaciado?;
    for g in copia {
        let t = &g.tabla;
        let columnas: Vec<&Columna> = t.columnas.iter().collect();
        for parte in por_dependencia(t, g.filas)?.chunks(tanda(columnas.len())) {
            b.ejecutar(sql::insertar_varias(b.motor(), t, &columnas, parte, sql::Repetidos::Fallar, true)?).await?;
        }
        b.ajustar_contador(t).await?;
    }
    Ok(())
}

/// Registros por orden, sin pasar del máximo de parámetros de ningún motor.
pub(crate) fn tanda(columnas: usize) -> usize {
    (30_000 / columnas.max(1)).clamp(1, 500)
}

/// Lo que es propio de un motor se sustituye al pasar a otro.
pub(crate) fn adaptar(t: &Tabla, de: Option<Motor>, a: Motor) -> Tabla {
    let mut t = t.clone();
    // El nombre de un índice creado por la base puede estar reservado.
    for i in t.indices.iter_mut().filter(|i| i.restriccion || de != Some(a)) {
        i.nombre = sql::nombre_indice(&t.nombre, &i.columnas, i.unico);
    }
    if de != Some(a) {
        for c in &mut t.columnas {
            if c.tipo == Tipo::Otro {
                c.tipo = if c.clave || c.referencia.is_some() { Tipo::Texto } else { Tipo::TextoLargo };
            }
            if matches!(c.predeterminado, Some(Predeterminado::Expresion { .. })) {
                c.predeterminado = None;
            }
        }
        let largos: Vec<String> = t.columnas.iter().filter(|c| c.tipo == Tipo::TextoLargo).map(|c| c.nombre.clone()).collect();
        if a == Motor::Mariadb {
            t.indices.retain(|i| !i.columnas.iter().any(|c| largos.contains(c)));
        }
    }
    t
}

/// Primero las tablas de las que dependen otras.
pub(crate) fn en_orden(mut faltan: Vec<TablaGuardada>) -> Resultado<Vec<TablaGuardada>> {
    let mut listas: Vec<TablaGuardada> = vec![];
    while !faltan.is_empty() {
        let pendientes: HashSet<_> = faltan.iter().map(|t| t.tabla.nombre.clone()).collect();
        let libre = |t: &TablaGuardada| {
            t.tabla.columnas.iter().filter_map(|c| c.referencia.as_ref()).all(|r| *r == t.tabla.nombre || !pendientes.contains(r))
        };
        let i = faltan.iter().position(libre).ok_or_else(|| {
            Error::Invalido("Hay tablas que se relacionan entre sí en círculo y no se pueden restaurar.".into())
        })?;
        listas.push(faltan.remove(i));
    }
    Ok(listas)
}

/// En una tabla relacionada consigo misma, cada registro va después del que nombra.
pub(crate) fn por_dependencia(t: &Tabla, filas: Vec<Vec<Value>>) -> Resultado<Vec<Vec<Value>>> {
    let propias: Vec<usize> = (0..t.columnas.len()).filter(|i| t.columnas[*i].referencia.as_ref() == Some(&t.nombre)).collect();
    let Some(clave) = t.columnas.iter().position(|c| c.clave).filter(|_| !propias.is_empty()) else { return Ok(filas) };
    let (mut listas, mut faltan) = (vec![], filas);
    let mut puestas: HashSet<String> = HashSet::new();
    while !faltan.is_empty() {
        let antes = faltan.len();
        let (si, no): (Vec<_>, Vec<_>) = faltan
            .into_iter()
            .partition(|f| propias.iter().all(|i| f[*i].is_null() || f[*i] == f[clave] || puestas.contains(&f[*i].to_string())));
        puestas.extend(si.iter().map(|f| f[clave].to_string()));
        listas.extend(si);
        faltan = no;
        if faltan.len() == antes {
            return Err(Error::Invalido(format!("Hay registros de «{}» que se relacionan entre sí en círculo.", t.nombre)));
        }
    }
    Ok(listas)
}
