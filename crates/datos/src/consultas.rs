//! Consultas hechas sin escribir código. Se guardan en la base como vistas, así que formularios, gráficos e informes las leen
//! como una tabla más.

use crate::sql::{self, Armador, Consulta, comparar_con, id, literal, texto_en};
use crate::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::future::Future;

const TABLA: &str = "vcarf_consultas";
/// Comentario con el que se recuerda en SQLite el tipo de cada columna de una vista, que no lo guarda.
const MARCA: &str = "/*vcarf:";

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Guardada {
    pub nombre: String,
    pub fuentes: Vec<Fuente>,
    pub campos: Vec<Salida>,
    pub filtros: Vec<FiltroDe>,
    /// Basta con que se cumpla uno de los filtros.
    pub alguna: bool,
    pub orden: Vec<Orden>,
    /// 0: todos.
    pub limite: u32,
    pub distintos: bool,
    /// Crece con cada cambio: una aplicación antigua no pisa la consulta de una más nueva.
    pub version: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Fuente {
    /// Distingue dos veces la misma tabla.
    pub id: String,
    pub tabla: String,
    /// Cómo se une a una de las anteriores. La primera no lo lleva.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub union: Option<Union>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Union {
    pub campo: String,
    pub con: String,
    pub con_campo: String,
    /// Conserva los registros de las anteriores aunque aquí no haya pareja.
    #[serde(default)]
    pub todos: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Salida {
    pub de: String,
    /// Vacío solo al contar registros.
    #[serde(default)]
    pub campo: String,
    pub nombre: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total: Option<Calculo>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub periodo: Option<Periodo>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FiltroDe {
    pub de: String,
    #[serde(default)]
    pub campo: String,
    /// Filtra por el total de cada grupo.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total: Option<Calculo>,
    pub operador: Operador,
    #[serde(default)]
    pub valor: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Orden {
    /// Nombre de una de las columnas del resultado.
    pub nombre: String,
    #[serde(default)]
    pub descendente: bool,
}

/// Lo que da una consulta sin guardarla.
#[derive(Debug, Serialize)]
pub struct Vistazo {
    pub columnas: Vec<Columna>,
    pub filas: Vec<Fila>,
}

fn malo<T>(m: impl Into<String>) -> Resultado<T> {
    Err(Error::Invalido(m.into()))
}

impl Guardada {
    pub fn usa(&self, tabla: &str) -> bool {
        self.fuentes.iter().any(|f| f.tabla == tabla)
    }

    fn usa_campo(&self, tabla: &str, campo: &str) -> bool {
        let suya = |de: &str| self.fuentes.iter().any(|f| f.id == de && f.tabla == tabla);
        self.campos.iter().any(|c| c.campo == campo && suya(&c.de))
            || self.filtros.iter().any(|c| c.campo == campo && suya(&c.de))
            || self.fuentes.iter().any(|f| f.union.as_ref().is_some_and(|u| (u.campo == campo && f.tabla == tabla) || (u.con_campo == campo && suya(&u.con))))
    }

    fn renombrar_tabla(&mut self, de: &str, a: &str) {
        self.fuentes.iter_mut().filter(|f| f.tabla == de).for_each(|f| f.tabla = a.into());
    }

    fn renombrar_campo(&mut self, tabla: &str, de: &str, a: &str) {
        let suyas: Vec<String> = self.fuentes.iter().filter(|f| f.tabla == tabla).map(|f| f.id.clone()).collect();
        let cambiar = |fuente: &str, campo: &mut String| {
            if *campo == de && suyas.iter().any(|s| s == fuente) {
                *campo = a.into();
            }
        };
        self.campos.iter_mut().for_each(|c| cambiar(&c.de, &mut c.campo));
        self.filtros.iter_mut().for_each(|c| cambiar(&c.de, &mut c.campo));
        for f in &mut self.fuentes {
            if let Some(u) = &mut f.union {
                cambiar(&f.id, &mut u.campo);
                cambiar(&u.con, &mut u.con_campo);
            }
        }
    }
}

fn cierra<'a>(c: &Guardada, esquema: &'a [Tabla], de: &str, campo: &str) -> Resultado<(String, &'a Columna)> {
    let Some(i) = c.fuentes.iter().position(|f| f.id == de) else { return malo("La consulta usa una tabla que ya no está en ella.") };
    let f = &c.fuentes[i];
    let Some(t) = esquema.iter().find(|t| t.nombre == f.tabla) else { return malo(format!("La tabla «{}» no existe.", f.tabla)) };
    let col = t.columna(campo)?;
    Ok((format!("t{i}.{}", id(campo)), col))
}

/// Expresión de un campo o de su total, y qué tipo da.
fn expresion(motor: Motor, c: &Guardada, esquema: &[Tabla], de: &str, campo: &str, total: Option<Calculo>, periodo: Option<Periodo>) -> Resultado<(String, Columna)> {
    let nativo = |tipo| if tipo == Tipo::Texto { texto_en(motor).to_string() } else { sql::tipo_sql(motor, tipo).unwrap_or("TEXT").to_string() };
    if total == Some(Calculo::Contar) {
        // Con un campo, solo cuenta los registros que lo tienen.
        let que = if campo.is_empty() { "*".into() } else { cierra(c, esquema, de, campo)?.0 };
        return Ok((format!("COUNT({que})"), Columna { nombre: "Cantidad".into(), tipo: Tipo::Entero, nativo: "BIGINT".into(), ..Columna::default() }));
    }
    let (e, col) = cierra(c, esquema, de, campo)?;
    let base = Columna { nombre: campo.into(), tipo: col.tipo, nativo: col.nativo.clone(), ..Columna::default() };
    let es_fecha = matches!(col.tipo, Tipo::Fecha | Tipo::FechaHora);
    let es_numero = matches!(col.tipo, Tipo::Entero | Tipo::Decimal);
    Ok(match (total, periodo) {
        (None, None) => (e, base),
        (None, Some(p)) => {
            if !es_fecha {
                return malo(format!("«{campo}» no es una fecha: no se puede agrupar por periodos."));
            }
            let largo = match p {
                Periodo::Dia => 10,
                Periodo::Mes => 7,
                Periodo::Anio => 4,
            };
            (format!("SUBSTR(CAST({e} AS {}), 1, {largo})", texto_en(motor)), Columna { tipo: Tipo::Texto, nativo: nativo(Tipo::Texto), ..base })
        }
        (Some(t @ (Calculo::Minimo | Calculo::Maximo)), _) => {
            if !es_numero && !es_fecha {
                return malo(format!("«{campo}» no es un número ni una fecha."));
            }
            (format!("{}({e})", if t == Calculo::Minimo { "MIN" } else { "MAX" }), base)
        }
        (Some(t), _) => {
            if !es_numero {
                return malo(format!("«{campo}» no es un campo numérico."));
            }
            let f = if t == Calculo::Sumar { "SUM" } else { "AVG" };
            (format!("{f}({e})"), Columna { tipo: Tipo::Decimal, nativo: nativo(Tipo::Decimal), ..base })
        }
    })
}

/// La orden que da el resultado y sus columnas.
pub(crate) fn compilar(motor: Motor, c: &Guardada, esquema: &[Tabla]) -> Resultado<(String, Vec<Columna>)> {
    if c.fuentes.is_empty() {
        return malo("Añade al menos una tabla a la consulta.");
    }
    if c.campos.is_empty() {
        return malo("Elige al menos un campo para la consulta.");
    }
    let mut desde = String::new();
    for (i, f) in c.fuentes.iter().enumerate() {
        if c.fuentes[..i].iter().any(|o| o.id == f.id) {
            return malo("La consulta tiene dos tablas con el mismo identificador.");
        }
        if !esquema.iter().any(|t| t.nombre == f.tabla) {
            return malo(format!("La tabla «{}» no existe.", f.tabla));
        }
        if i == 0 {
            desde = format!("{} AS t0", id(&f.tabla));
            continue;
        }
        let Some(u) = &f.union else { return malo(format!("Indica cómo se une «{}» con las demás tablas.", f.tabla)) };
        if !c.fuentes[..i].iter().any(|o| o.id == u.con) {
            return malo(format!("«{}» debe unirse a una tabla anterior.", f.tabla));
        }
        let (a, ca) = cierra(c, esquema, &f.id, &u.campo)?;
        let (b, cb) = cierra(c, esquema, &u.con, &u.con_campo)?;
        let clase = |t: Tipo| match t {
            Tipo::Texto | Tipo::TextoLargo => 0,
            Tipo::Entero | Tipo::Decimal => 1,
            Tipo::Booleano => 2,
            Tipo::Fecha | Tipo::FechaHora => 3,
            Tipo::Otro => 4,
        };
        if clase(ca.tipo) != clase(cb.tipo) {
            return malo(format!("No se pueden unir «{}» y «{}»: son de tipos distintos.", u.campo, u.con_campo));
        }
        desde.push_str(&format!(" {} JOIN {} AS t{i} ON {a} = {b}", if u.todos { "LEFT" } else { "INNER" }, id(&f.tabla)));
    }

    let (mut campos, mut columnas, mut grupos) = (vec![], vec![], vec![]);
    let con_totales = c.campos.iter().any(|s| s.total.is_some()) || c.filtros.iter().any(|f| f.total.is_some());
    for s in &c.campos {
        sql::validar_nombre(&s.nombre)?;
        if columnas.iter().any(|o: &Columna| o.nombre.to_lowercase() == s.nombre.to_lowercase()) {
            return malo(format!("Hay dos columnas que se llaman «{}». Cambia el nombre de una.", s.nombre));
        }
        let (e, col) = expresion(motor, c, esquema, &s.de, &s.campo, s.total, s.periodo)?;
        if con_totales && s.total.is_none() {
            grupos.push(e.clone());
        }
        campos.push(format!("{e} AS {}", id(&s.nombre)));
        columnas.push(Columna { nombre: s.nombre.clone(), ..col });
    }

    let mut a = Armador::con_literales(motor);
    let (mut donde, mut teniendo) = (vec![], vec![]);
    for f in &c.filtros {
        let (e, col) = expresion(motor, c, esquema, &f.de, &f.campo, f.total, None)?;
        let texto = comparar_con(&mut a, &e, &col, f.operador, &f.valor)?;
        if f.total.is_some() { teniendo.push(texto) } else { donde.push(texto) }
    }
    if c.alguna && !donde.is_empty() && !teniendo.is_empty() {
        return malo("Con «basta con que se cumpla uno» no se pueden mezclar filtros de campos y de totales.");
    }
    let une = if c.alguna { " OR " } else { " AND " };
    let mut s = format!("SELECT {}{} FROM {desde}", if c.distintos { "DISTINCT " } else { "" }, campos.join(", "));
    for (palabra, partes, entre) in [("WHERE", &donde, une), ("GROUP BY", &grupos, ", "), ("HAVING", &teniendo, une)] {
        if !partes.is_empty() {
            s.push_str(&format!(" {palabra} {}", partes.join(entre)));
        }
    }
    let mut orden = vec![];
    for o in &c.orden {
        let Some(i) = columnas.iter().position(|x| x.nombre == o.nombre) else { return malo(format!("Se ordena por «{}», que no está en la consulta.", o.nombre)) };
        orden.push(format!("{}{}", i + 1, if o.descendente { " DESC" } else { "" }));
    }
    if !orden.is_empty() {
        s.push_str(&format!(" ORDER BY {}", orden.join(", ")));
    }
    if c.limite > 0 {
        s.push_str(&format!(" LIMIT {}", c.limite));
    }
    Ok((s, columnas))
}

/// Tipos que se anotaron al crear la vista en SQLite.
#[cfg(feature = "sqlite")]
pub(crate) fn tipos_anotados(creacion: &str) -> Vec<Tipo> {
    let anotado = creacion.find(MARCA).map(|i| &creacion[i + MARCA.len()..]).and_then(|s| s.split_once("*/"));
    anotado.and_then(|(t, _)| serde_json::from_str(t).ok()).unwrap_or_default()
}

fn definicion() -> Tabla {
    let c = |nombre: &str, tipo| Columna { nombre: nombre.into(), tipo, obligatoria: true, ..Columna::default() };
    Tabla {
        nombre: TABLA.into(),
        columnas: vec![Columna { clave: true, ..c("nombre", Tipo::Texto) }, c("definicion", Tipo::TextoLargo), c("version", Tipo::Entero)],
        ..Tabla::default()
    }
}

impl Base {
    /// Consultas guardadas por VisualCarf en esta base.
    pub async fn consultas(&self) -> Resultado<Vec<Guardada>> {
        let Some(t) = self.esquema_completo().await?.into_iter().find(|t| t.nombre == TABLA) else { return Ok(vec![]) };
        let filas = self.filas(sql::todo(self.motor(), &t), &t.columnas).await?;
        Ok(filas.iter().filter_map(|f| serde_json::from_str(f.get("definicion")?.as_str()?).ok()).collect())
    }

    /// Las consultas no se leen unas a otras: así el orden al crearlas no importa.
    async fn fuentes_de_consultas(&self) -> Resultado<Vec<Tabla>> {
        let propias = self.consultas().await?;
        let mut t = self.esquema().await?;
        t.retain(|t| !t.vista || !propias.iter().any(|p| p.nombre == t.nombre));
        Ok(t)
    }

    /// Primeros registros de una consulta, sin guardarla.
    pub async fn probar_consulta(&self, c: &Guardada, limite: u32) -> Resultado<Vistazo> {
        let (orden, columnas) = compilar(self.motor(), c, &self.fuentes_de_consultas().await?)?;
        let campos: Vec<_> = columnas.iter().map(|k| format!("CAST(q.{} AS {})", id(&k.nombre), texto_en(self.motor()))).collect();
        let filas = self.filas(Consulta::simple(format!("SELECT {} FROM ({orden}) AS q LIMIT {limite}", campos.join(", "))), &columnas).await?;
        Ok(Vistazo { columnas, filas })
    }

    /// Crea la consulta en la base o cambia la que hubiera.
    pub async fn publicar_consulta(&self, c: &Guardada) -> Resultado<()> {
        sql::validar_nombre(&c.nombre)?;
        if c.nombre.to_lowercase().starts_with(RESERVADAS) {
            return malo(format!("Los nombres que empiezan por «{RESERVADAS}» están reservados."));
        }
        let (orden, columnas) = compilar(self.motor(), c, &self.fuentes_de_consultas().await?)?;
        let guardadas = self.consultas().await?;
        let existente = self.esquema().await?.into_iter().find(|t| t.nombre.to_lowercase() == c.nombre.to_lowercase());
        let propia = guardadas.iter().any(|g| g.nombre == c.nombre);
        if existente.as_ref().is_some_and(|t| !t.vista || !propia) {
            return malo(format!("Ya existe «{}» en la base de datos. Ponle otro nombre a la consulta.", c.nombre));
        }
        // SQLite acepta cualquier vista al crearla: el fallo saldría al usarla.
        self.probar_consulta(c, 1).await?;

        if !self.esquema_completo().await?.iter().any(|t| t.nombre == TABLA) {
            self.ejecutar(sql::crear_tabla(self.motor(), &definicion(), &[])?).await?;
        }
        let nombre = id(&c.nombre);
        let definicion = serde_json::to_string(c).map_err(|e| Error::Invalido(e.to_string()))?;
        let b = self.iniciar().await?;
        let r = async {
            match self.motor() {
                Motor::Mariadb => {
                    b.ejecutar(Consulta::simple(format!("CREATE OR REPLACE SQL SECURITY INVOKER VIEW {nombre} AS {orden}"))).await?;
                }
                m => {
                    b.ejecutar(Consulta::simple(format!("DROP VIEW IF EXISTS {nombre}"))).await?;
                    let tipos = if m == Motor::Sqlite {
                        let t: Vec<_> = columnas.iter().map(|c| c.tipo).collect();
                        format!("{MARCA}{}*/ ", json!(t))
                    } else {
                        String::new()
                    };
                    b.ejecutar(Consulta::simple(format!("CREATE VIEW {nombre} AS {tipos}{orden}"))).await?;
                }
            }
            let t = b.esquema_completo().await?.into_iter().find(|t| t.nombre == TABLA).ok_or_else(|| Error::Invalido("Falta la lista de consultas.".into()))?;
            if propia {
                b.ejecutar(sql::eliminar(b.motor(), &t, &json!(c.nombre))?).await?;
            }
            let fila = json!({ "nombre": c.nombre, "definicion": definicion, "version": c.version });
            b.insertar_en(&t, fila.as_object().unwrap_or(&Fila::new())).await?;
            Ok(())
        }
        .await;
        match r {
            Ok(()) => b.confirmar().await,
            Err(e) => {
                b.deshacer().await?;
                Err(e)
            }
        }
    }

    pub async fn eliminar_consulta(&self, nombre: &str) -> Resultado<()> {
        if !self.consultas().await?.iter().any(|g| g.nombre == nombre) {
            return Ok(());
        }
        self.ejecutar(Consulta::simple(format!("DROP VIEW IF EXISTS {}", id(nombre)))).await?;
        self.ejecutar(Consulta::simple(format!("DELETE FROM {} WHERE nombre = {}", id(TABLA), literal(self.motor(), nombre)))).await?;
        Ok(())
    }

    /// Deja en la base las consultas de un proyecto. Sin `mandar`, respeta las que ya sean más nuevas.
    pub async fn poner_consultas(&self, consultas: &[Guardada], mandar: bool) -> Resultado<()> {
        if consultas.is_empty() {
            return Ok(());
        }
        let hay = self.consultas().await?;
        let vistas: Vec<String> = self.esquema().await?.into_iter().filter(|t| t.vista).map(|t| t.nombre).collect();
        for c in consultas {
            let existe = vistas.contains(&c.nombre);
            let anterior = hay.iter().find(|h| h.nombre == c.nombre);
            let al_dia = existe && anterior.is_some_and(|h| h == c || (!mandar && h.version >= c.version));
            if al_dia {
                continue;
            }
            match self.publicar_consulta(c).await {
                // Sin permiso para cambiarla, sirve la que hay.
                Err(_) if !mandar && existe && anterior.is_some() => {}
                r => r.map_err(|e| Error::Invalido(format!("Consulta «{}»: {e}", c.nombre)))?,
            }
        }
        Ok(())
    }

    /// Ninguna consulta guardada puede perder lo que usa.
    pub(crate) async fn sin_consultas_que_usen(&self, tabla: &str, campo: Option<&str>) -> Resultado<()> {
        let usada = self.consultas().await?.into_iter().find(|c| match campo {
            Some(k) => c.usa_campo(tabla, k),
            None => c.usa(tabla),
        });
        match usada {
            Some(c) => malo(format!("La consulta «{}» usa «{}». Cámbiala antes.", c.nombre, campo.unwrap_or(tabla))),
            None => Ok(()),
        }
    }

    /// Hace un cambio de estructura con las consultas de esa tabla quitadas, y las vuelve a poner. PostgreSQL no deja
    /// cambiar lo que usa una vista.
    pub(crate) async fn apartando<T>(&self, tabla: &str, nuevo: Cambio<'_>, hacer: impl Future<Output = Resultado<T>>) -> Resultado<T> {
        let suyas: Vec<Guardada> = self.consultas().await?.into_iter().filter(|c| c.usa(tabla)).collect();
        let mut despues = suyas.clone();
        for c in &mut despues {
            match nuevo {
                Cambio::Tabla(a) => c.renombrar_tabla(tabla, a),
                Cambio::Campo(de, a) => c.renombrar_campo(tabla, de, a),
                Cambio::Tipo(campo, tipo) => {
                    let mut esquema = self.fuentes_de_consultas().await?;
                    for k in esquema.iter_mut().filter(|t| t.nombre == tabla).flat_map(|t| &mut t.columnas).filter(|k| k.nombre == campo) {
                        k.tipo = tipo;
                    }
                    compilar(self.motor(), c, &esquema).map_err(|e| Error::Invalido(format!("La consulta «{}» dejaría de funcionar: {e}", c.nombre)))?;
                }
                Cambio::Nada => {}
            }
        }
        for c in &suyas {
            self.ejecutar(Consulta::simple(format!("DROP VIEW IF EXISTS {}", id(&c.nombre)))).await?;
        }
        let r = hacer.await;
        for c in if r.is_ok() { &despues } else { &suyas } {
            self.publicar_consulta(c).await?;
        }
        r
    }

    /// Una sola respuesta, como texto.
    pub(crate) async fn escalar(&self, orden: String) -> Resultado<Option<String>> {
        let c = Columna { nombre: "v".into(), ..Columna::default() };
        let mut f = self.filas(Consulta::simple(orden), &[c]).await?;
        Ok(f.pop().and_then(|mut f| f.remove("v")).and_then(|v| if let Value::String(s) = v { Some(s) } else { None }))
    }
}

/// Lo que cambia para las consultas que usan la tabla.
#[derive(Clone, Copy)]
pub(crate) enum Cambio<'a> {
    Nada,
    Tabla(&'a str),
    Campo(&'a str, &'a str),
    Tipo(&'a str, Tipo),
}
