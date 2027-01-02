//! Cambios en tablas que ya tienen datos: tipos, valores por defecto, relaciones, índices, copias y vaciado.

use crate::sql::{self, Consulta, id};
use crate::consultas::Cambio;
use crate::*;
#[cfg(feature = "sqlite")]
use definicion::{Campo, Definicion, Parte};
use std::collections::HashMap;

impl Base {
    /// El esquema con los índices de cada tabla.
    pub async fn estructura(&self) -> Resultado<Vec<Tabla>> {
        let mut t = self.estructura_completa().await?;
        t.retain(|t| !t.nombre.starts_with(RESERVADAS));
        Ok(t)
    }

    pub(crate) async fn estructura_completa(&self) -> Resultado<Vec<Tabla>> {
        let mut tablas = self.esquema_completo().await?;
        let indices = en_motor!(Grupo, &self.grupo, m, p => m::indices(p).await)?;
        let mut de: HashMap<String, Vec<Indice>> = HashMap::new();
        for (t, i) in indices {
            de.entry(t).or_default().push(i);
        }
        for t in &mut tablas {
            t.indices = de.remove(&t.nombre).unwrap_or_default();
        }
        Ok(tablas)
    }

    /// Las tablas con datos propios: ni consultas ni lo que VisualCarf vuelve a crear solo.
    pub(crate) async fn estructura_guardable(&self) -> Resultado<Vec<Tabla>> {
        let mut t = self.estructura_completa().await?;
        t.retain(|t| !t.vista && t.nombre != "vcarf_consultas");
        Ok(t)
    }

    /// Registros de cada tabla. Deja de contar al llegar al máximo, para no hacer esperar con las muy grandes.
    pub async fn contar_registros(&self, maximo: u32) -> Resultado<Vec<(String, i64)>> {
        let mut r = vec![];
        for t in self.esquema().await?.into_iter().filter(|t| !t.vista) {
            let n = self.contar(Consulta::simple(format!("SELECT COUNT(*) FROM (SELECT 1 AS n FROM {} LIMIT {}) AS t", id(&t.nombre), maximo + 1))).await?;
            r.push((t.nombre, n));
        }
        Ok(r)
    }

    /// Varias órdenes seguidas. Salvo en MariaDB, que confirma cada una, se hacen todas o ninguna.
    async fn varias(&self, ordenes: Vec<String>) -> Resultado<()> {
        if self.motor() == Motor::Mariadb {
            for o in ordenes {
                self.ejecutar(Consulta::simple(o)).await?;
            }
            return Ok(());
        }
        let b = self.iniciar().await?;
        for o in ordenes {
            if let Err(e) = b.ejecutar(Consulta::simple(o)).await {
                b.deshacer().await?;
                return Err(e);
            }
        }
        b.confirmar().await
    }

    pub(crate) async fn solo_tabla(&self, nombre: &str) -> Resultado<Tabla> {
        let t = self.tabla(nombre).await?;
        if t.vista {
            return Err(Error::Invalido(format!("«{nombre}» es una consulta: sus registros solo se pueden ver.")));
        }
        Ok(t)
    }

    async fn nombre_de_tabla_libre(&self, nombre: &str) -> Resultado<()> {
        sql::validar_nombre(nombre)?;
        if nombre.to_lowercase().starts_with(RESERVADAS) {
            return Err(Error::Invalido(format!("Los nombres que empiezan por «{RESERVADAS}» están reservados.")));
        }
        if self.esquema().await?.iter().any(|t| t.nombre.to_lowercase() == nombre.to_lowercase()) {
            return Err(Error::Invalido(format!("Ya existe «{nombre}».")));
        }
        Ok(())
    }

    // ---- Campos ----

    /// Cambia el tipo, si es obligatorio y el valor por defecto. Comprueba antes que los datos lo permitan.
    /// Al hacerlo obligatorio, los registros sin valor toman el valor por defecto.
    pub async fn cambiar_columna(&self, tabla: &str, nombre: &str, nueva: &Columna) -> Resultado<()> {
        let t = self.solo_tabla(tabla).await?;
        let actual = t.columna(nombre)?.clone();
        // Con más o menos cifras también es otro tipo para la base, aunque siga siendo un decimal.
        let otra_medida = nueva.tipo == Tipo::Decimal && actual.tipo == Tipo::Decimal && sql::medida(&nueva.nativo).is_some_and(|m| Some(m) != sql::medida(&actual.nativo));
        let otro_tipo = actual.tipo != nueva.tipo || otra_medida;
        if actual.clave && (otro_tipo || nueva.predeterminado != actual.predeterminado) {
            return Err(Error::Invalido("El campo clave no se puede cambiar: identifica cada registro.".into()));
        }
        if actual.clave {
            return Ok(());
        }
        if otro_tipo && actual.referencia.is_some() {
            return Err(Error::Invalido(format!("«{nombre}» está relacionado con otra tabla. Quita antes la relación para cambiar su tipo.")));
        }
        let quedaria = Columna {
            tipo: nueva.tipo,
            obligatoria: nueva.obligatoria,
            predeterminado: nueva.predeterminado.clone(),
            nativo: if otro_tipo { sql::tipo_de(self.motor(), nueva)? } else { actual.nativo.clone() },
            ..actual.clone()
        };
        if quedaria == actual {
            return Ok(());
        }
        let cambio = if otro_tipo { Cambio::Tipo(nombre, nueva.tipo) } else { Cambio::Nada };
        self.apartando(tabla, cambio, self.cambiar_de_verdad(&t, &actual, quedaria)).await
    }

    async fn cambiar_de_verdad(&self, t: &Tabla, actual: &Columna, quedaria: Columna) -> Resultado<()> {
        let (tabla, nombre, otro_tipo) = (t.nombre.as_str(), actual.nombre.as_str(), actual.tipo != quedaria.tipo || actual.nativo != quedaria.nativo);
        if quedaria.obligatoria && actual.al_borrar == AlBorrar::Vaciar {
            return Err(Error::Invalido(format!("«{nombre}» se vacía al borrar el registro relacionado: no puede ser obligatorio.")));
        }
        let defecto = sql::predeterminado(self.motor(), &quedaria)?;
        if otro_tipo {
            self.comprobar_conversion(t, actual, &quedaria).await?;
        }
        let c = id(nombre);
        let cambiado = if otro_tipo { conversion(self.motor(), actual.tipo, &quedaria, &c) } else { c.clone() };
        if quedaria.obligatoria && defecto.is_none() {
            let vacios = self.contar(Consulta::simple(format!("SELECT COUNT(*) FROM {} WHERE {cambiado} IS NULL", id(tabla)))).await?;
            if vacios > 0 {
                return Err(Error::Invalido(format!(
                    "Hay {vacios} {} sin valor en «{nombre}». Rellénalos o pon un valor por defecto, que se usará para ellos.",
                    if vacios == 1 { "registro" } else { "registros" }
                )));
            }
        }
        #[cfg(feature = "sqlite")]
        let rellenado = match (&defecto, quedaria.obligatoria) {
            (Some(d), true) => format!("COALESCE({cambiado}, {d})"),
            _ => cambiado.clone(),
        };
        match self.motor() {
            Motor::Sqlite => {
                #[cfg(feature = "sqlite")]
                self.rehacer(tabla, &[(nombre.to_string(), rellenado)], |d| {
                    let k = d.campo(nombre).ok_or_else(no_entendida)?;
                    if otro_tipo {
                        k.tipo = quedaria.nativo.clone();
                    }
                    if quedaria.obligatoria != actual.obligatoria {
                        k.quitar("NOT");
                        k.quitar("NULL");
                        if quedaria.obligatoria {
                            k.poner("NOT", "NOT NULL".into());
                        }
                    }
                    if quedaria.predeterminado != actual.predeterminado || otro_tipo {
                        k.quitar("DEFAULT");
                        if let Some(d) = &defecto {
                            k.poner("DEFAULT", format!("DEFAULT {d}"));
                        }
                    }
                    Ok(())
                })
                .await?;
            }
            Motor::Postgres => {
                let t = format!("ALTER TABLE {} ALTER COLUMN {c}", id(tabla));
                let mut o = vec![];
                if otro_tipo {
                    o.push(format!("{t} DROP DEFAULT"));
                    o.push(format!("{t} TYPE {} USING {cambiado}", quedaria.nativo));
                }
                match &defecto {
                    Some(d) => o.push(format!("{t} SET DEFAULT {d}")),
                    None => o.push(format!("{t} DROP DEFAULT")),
                }
                if quedaria.obligatoria {
                    if let Some(d) = &defecto {
                        o.push(format!("UPDATE {} SET {c} = {d} WHERE {c} IS NULL", id(tabla)));
                    }
                    o.push(format!("{t} SET NOT NULL"));
                } else {
                    o.push(format!("{t} DROP NOT NULL"));
                }
                self.varias(o).await?;
            }
            Motor::Mariadb => {
                let mut o = vec![];
                // Los textos se dejan como los espera el tipo nuevo; los demás los convierte la base.
                if otro_tipo && matches!(actual.tipo, Tipo::Texto | Tipo::TextoLargo | Tipo::Otro) && !matches!(quedaria.tipo, Tipo::Texto | Tipo::TextoLargo) {
                    if actual.obligatoria {
                        o.push(format!("ALTER TABLE {} MODIFY COLUMN {c} {} NULL", id(tabla), actual.nativo));
                    }
                    o.push(format!("UPDATE {} SET {c} = {cambiado}", id(tabla)));
                }
                #[cfg_attr(not(feature = "mariadb"), allow(unused_mut))]
                let mut como = quedaria.nativo.clone();
                #[cfg(feature = "mariadb")]
                #[allow(irrefutable_let_patterns)]
                if let Grupo::Mariadb(p) = &self.grupo {
                    let (juego, orden, nota) = mariadb::detalles(p, tabla, nombre).await?;
                    if let (Some(j), Some(k), Tipo::Texto | Tipo::TextoLargo) = (juego, orden, quedaria.tipo) {
                        como.push_str(&format!(" CHARACTER SET {j} COLLATE {k}"));
                    }
                    if !nota.is_empty() {
                        como.push_str(&format!(" COMMENT {}", sql::literal(Motor::Mariadb, &nota)));
                    }
                }
                let defecto_sql = defecto.as_ref().map(|d| format!(" DEFAULT {d}")).unwrap_or_default();
                if quedaria.obligatoria && let Some(d) = &defecto {
                    o.push(format!("ALTER TABLE {} MODIFY COLUMN {c} {como} NULL", id(tabla)));
                    o.push(format!("UPDATE {} SET {c} = {d} WHERE {c} IS NULL", id(tabla)));
                }
                o.push(format!("ALTER TABLE {} MODIFY COLUMN {c} {como}{}{defecto_sql}", id(tabla), if quedaria.obligatoria { " NOT NULL" } else { " NULL" }));
                self.varias(o).await?;
            }
        }
        Ok(())
    }

    /// Cada valor distinto debe poder leerse con el tipo nuevo.
    async fn comprobar_conversion(&self, t: &Tabla, c: &Columna, quedaria: &Columna) -> Resultado<()> {
        let a = quedaria.tipo;
        if matches!(a, Tipo::TextoLargo) {
            return Ok(());
        }
        let texto = Columna { nombre: "valor".into(), tipo: Tipo::Texto, ..Columna::default() };
        let campo = id(&c.nombre);
        let consulta = format!("SELECT DISTINCT CAST({campo} AS {}) FROM {} WHERE {campo} IS NOT NULL", sql::texto_en(self.motor()), id(&t.nombre));
        let prueba = Columna { nombre: c.nombre.clone(), tipo: a, nativo: quedaria.nativo.clone(), ..Columna::default() };
        let mut malos = vec![];
        for f in self.filas(Consulta::simple(consulta), &[texto]).await? {
            let Some(v) = f.get("valor").and_then(|v| v.as_str()) else { continue };
            let sirve = if a == Tipo::Texto { v.chars().count() <= 255 } else { sirve(self.motor(), &prueba, normal(c.tipo, a, v)) };
            if !sirve {
                malos.push(v.to_string());
            }
        }
        let Some(uno) = malos.first() else { return Ok(()) };
        let muestra: String = uno.chars().take(40).collect();
        let uno_solo = malos.len() == 1;
        let cuales = match (a, uno_solo) {
            (Tipo::Texto, true) => "no cabe en un texto de 255 letras",
            (Tipo::Texto, false) => "no caben en un texto de 255 letras",
            (Tipo::Decimal, true) if c.tipo == a => "no cabe sin perder cifras",
            (Tipo::Decimal, false) if c.tipo == a => "no caben sin perder cifras",
            (_, true) => "no se puede convertir",
            (_, false) => "no se pueden convertir",
        };
        Err(Error::Invalido(if uno_solo {
            format!("Hay un valor de «{}» que {cuales}: «{muestra}». Corrígelo y vuelve a intentarlo.", c.nombre)
        } else {
            format!("Hay {} valores de «{}» que {cuales}. Por ejemplo: «{muestra}». Corrígelos y vuelve a intentarlo.", malos.len(), c.nombre)
        }))
    }

    /// Añade un campo que SQLite solo admite rehaciendo la tabla.
    #[cfg(feature = "sqlite")]
    pub(crate) async fn agregar_rehaciendo(&self, tabla: &str, definicion: &str) -> Resultado<()> {
        self.rehacer(tabla, &[], |d| {
            let campo = Definicion::leer(&format!("CREATE TABLE x ({definicion})")).and_then(|d| d.partes.into_iter().next()).ok_or_else(no_entendida)?;
            let i = d.partes.iter().rposition(|p| matches!(p, Parte::Campo(_))).map_or(0, |i| i + 1);
            d.partes.insert(i, campo);
            Ok(())
        })
        .await
    }

    /// Quita un campo junto con sus índices y su relación.
    #[cfg(feature = "sqlite")]
    pub(crate) async fn quitar_rehaciendo(&self, tabla: &str, columna: &str, indices: &[Indice]) -> Resultado<()> {
        let unicos: Vec<Vec<String>> = indices.iter().filter(|i| i.restriccion).map(|i| i.columnas.clone()).collect();
        for i in indices.iter().filter(|i| !i.restriccion) {
            self.ejecutar(Consulta::simple(format!("DROP INDEX {}", id(&i.nombre)))).await?;
        }
        self.rehacer(tabla, &[], |d| {
            d.quitar_relacion(columna);
            for u in &unicos {
                d.quitar_unico(u);
            }
            d.quitar_campo(columna);
            Ok(())
        })
        .await
    }

    // ---- Relaciones ----

    /// Relaciona un campo con la clave de otra tabla o, sin ella, quita la relación.
    pub async fn relacionar(&self, tabla: &str, columna: &str, con: Option<&str>, al_borrar: AlBorrar) -> Resultado<()> {
        let t = self.solo_tabla(tabla).await?;
        let c = t.columna(columna)?;
        if con.is_none() && c.referencia.is_none() {
            return Ok(());
        }
        let mut nueva = String::new();
        if let Some(otra) = con {
            let o = self.solo_tabla(otra).await?;
            let clave = o.clave()?;
            if c.clave && otra == tabla {
                return Err(Error::Invalido("Un campo clave no se puede relacionar consigo mismo.".into()));
            }
            if clave.tipo != c.tipo {
                return Err(Error::Invalido(format!("«{columna}» debe tener el mismo tipo que «{}», la clave de «{otra}».", clave.nombre)));
            }
            if self.motor() == Motor::Mariadb && clave.nativo != c.nativo {
                return Err(Error::Invalido(format!("MariaDB exige el mismo tipo exacto: «{columna}» es {} y la clave de «{otra}» es {}.", c.nativo, clave.nativo)));
            }
            if al_borrar == AlBorrar::Vaciar && c.obligatoria {
                return Err(Error::Invalido(format!("«{columna}» es obligatorio: no puede quedarse vacío al borrar el registro relacionado.")));
            }
            let sueltos = self.contar(sueltos(&t.nombre, columna, otra, &clave.nombre)).await?;
            if sueltos > 0 {
                return Err(Error::Invalido(format!("Hay {sueltos} registros de «{tabla}» cuyo valor de «{columna}» no existe en «{otra}». Corrígelos antes de relacionar las tablas.")));
            }
            nueva = format!("REFERENCES {} ({}){}", id(otra), id(&clave.nombre), sql::al_borrar(al_borrar));
        }
        match self.motor() {
            Motor::Sqlite => {
                #[cfg(feature = "sqlite")]
                self.rehacer(tabla, &[], |d| {
                    d.quitar_relacion(columna);
                    if !nueva.is_empty() {
                        d.campo(columna).ok_or_else(no_entendida)?.poner("REFERENCES", nueva.clone());
                    }
                    Ok(())
                })
                .await?;
            }
            _ => {
                let quitar = if self.motor() == Motor::Postgres { "CONSTRAINT" } else { "FOREIGN KEY" };
                let mut o: Vec<_> =
                    self.nombres_de_relacion(tabla, columna).await?.iter().map(|r| format!("ALTER TABLE {} DROP {quitar} {}", id(tabla), id(r))).collect();
                if !nueva.is_empty() {
                    o.push(format!("ALTER TABLE {} ADD FOREIGN KEY ({}) {nueva}", id(tabla), id(columna)));
                }
                self.varias(o).await?;
            }
        }
        Ok(())
    }

    async fn nombres_de_relacion(&self, _tabla: &str, _columna: &str) -> Resultado<Vec<String>> {
        match &self.grupo {
            #[cfg(feature = "postgres")]
            Grupo::Postgres(p) => Ok(sqlx::query_scalar(
                "SELECT k.conname::text FROM pg_constraint k JOIN pg_attribute a ON a.attrelid = k.conrelid AND k.conkey = ARRAY[a.attnum]
                 JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE k.contype = 'f' AND n.nspname = current_schema() AND c.relname = $1 AND a.attname = $2",
            )
            .bind(_tabla)
            .bind(_columna)
            .fetch_all(p)
            .await?),
            #[cfg(feature = "mariadb")]
            Grupo::Mariadb(p) => mariadb::relaciones(p, _tabla, _columna).await,
            #[allow(unreachable_patterns)]
            _ => Ok(vec![]),
        }
    }

    // ---- Índices ----

    pub async fn crear_indice(&self, tabla: &str, columnas: &[String], unico: bool) -> Resultado<()> {
        let t = self.estructura().await?.into_iter().find(|t| t.nombre == tabla && !t.vista).ok_or_else(|| Error::Invalido(format!("La tabla «{tabla}» no existe.")))?;
        if t.indices.iter().any(|i| i.columnas == columnas && i.unico == unico && !i.especial) {
            return Err(Error::Invalido("Ya hay un índice igual.".into()));
        }
        let mut nombre = sql::nombre_indice(tabla, columnas, unico);
        // En SQLite y PostgreSQL el nombre no se puede repetir ni en otra tabla.
        let usados: Vec<String> = self.estructura().await?.into_iter().flat_map(|t| t.indices).map(|i| i.nombre.to_lowercase()).collect();
        let raiz = nombre.clone();
        let mut n = 2;
        while usados.contains(&nombre.to_lowercase()) {
            nombre = format!("{raiz}{n}");
            n += 1;
        }
        let orden = sql::crear_indice(self.motor(), &t, &Indice { nombre, columnas: columnas.to_vec(), unico, ..Indice::default() })?;
        if unico {
            let campos: Vec<_> = columnas.iter().map(|c| id(c)).collect();
            let llenos: Vec<_> = campos.iter().map(|c| format!("{c} IS NOT NULL")).collect();
            let repetidos = self
                .contar(Consulta::simple(format!(
                    "SELECT COUNT(*) FROM (SELECT 1 AS n FROM {} WHERE {} GROUP BY {} HAVING COUNT(*) > 1) AS r",
                    id(tabla),
                    llenos.join(" AND "),
                    campos.join(", ")
                )))
                .await?;
            if repetidos > 0 {
                return Err(Error::Invalido(format!("Hay {repetidos} valores repetidos en «{}». Corrígelos antes de exigir que sean únicos.", columnas.join(", "))));
            }
        }
        self.ejecutar(orden).await?;
        Ok(())
    }

    pub async fn eliminar_indice(&self, tabla: &str, nombre: &str) -> Resultado<()> {
        let t = self.estructura().await?.into_iter().find(|t| t.nombre == tabla);
        let i = t.and_then(|t| t.indices.into_iter().find(|i| i.nombre == nombre)).ok_or_else(|| Error::Invalido(format!("El índice «{nombre}» no existe.")))?;
        match self.motor() {
            #[cfg(feature = "sqlite")]
            Motor::Sqlite if i.restriccion => {
                self.rehacer(tabla, &[], |d| {
                    d.quitar_unico(&i.columnas);
                    Ok(())
                })
                .await?
            }
            Motor::Postgres if i.restriccion => {
                self.ejecutar(Consulta::simple(format!("ALTER TABLE {} DROP CONSTRAINT {}", id(tabla), id(nombre)))).await?;
            }
            Motor::Mariadb => {
                self.ejecutar(Consulta::simple(format!("DROP INDEX {} ON {}", id(nombre), id(tabla)))).await?;
            }
            _ => {
                self.ejecutar(Consulta::simple(format!("DROP INDEX {}", id(nombre)))).await?;
            }
        }
        Ok(())
    }

    // ---- Tablas ----

    pub async fn renombrar_tabla(&self, actual: &str, nuevo: &str) -> Resultado<()> {
        self.solo_tabla(actual).await?;
        // Cambiar solo mayúsculas es válido.
        if actual.to_lowercase() != nuevo.to_lowercase() {
            self.nombre_de_tabla_libre(nuevo).await?;
        } else {
            sql::validar_nombre(nuevo)?;
        }
        let orden = Consulta::simple(format!("ALTER TABLE {} RENAME TO {}", id(actual), id(nuevo)));
        self.apartando(actual, Cambio::Tabla(nuevo), self.ejecutar(orden)).await?;
        Ok(())
    }

    /// Crea otra tabla igual, con o sin sus registros.
    pub async fn duplicar_tabla(&self, origen: &str, nueva: &str, con_datos: bool) -> Resultado<()> {
        self.nombre_de_tabla_libre(nueva).await?;
        let t = self.estructura().await?.into_iter().find(|t| t.nombre == origen && !t.vista).ok_or_else(|| Error::Invalido(format!("La tabla «{origen}» no existe.")))?;
        let r = self.duplicar(&t, nueva, con_datos).await;
        if r.is_err() {
            // No se deja a medias; si ni siquiera se creó, no hay nada que quitar.
            let _ = self.ejecutar(Consulta::simple(format!("DROP TABLE {}", id(nueva)))).await;
        }
        r
    }

    async fn duplicar(&self, t: &Tabla, nueva: &str, con_datos: bool) -> Resultado<()> {
        match self.motor() {
            Motor::Sqlite => {
                #[cfg(feature = "sqlite")]
                {
                    #[allow(irrefutable_let_patterns)]
                    let Grupo::Sqlite(p) = &self.grupo else { unreachable!() };
                    let sql: String = sqlx::query_scalar("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?1").bind(&t.nombre).fetch_one(p).await?;
                    let d = Definicion::leer(&sql).ok_or_else(no_entendida)?;
                    self.ejecutar(Consulta::simple(d.escribir(nueva))).await?;
                }
            }
            Motor::Postgres => {
                self.ejecutar(Consulta::simple(format!("CREATE TABLE {} (LIKE {} INCLUDING ALL)", id(nueva), id(&t.nombre)))).await?;
                // Un contador antiguo (serial) quedaría compartido entre las dos.
                for c in t.columnas.iter().filter(|c| c.automatica) {
                    let identidad = self
                        .contar(Consulta::simple(format!(
                            "SELECT COUNT(*) FROM pg_attribute WHERE attrelid = {}::regclass AND attname = {} AND attidentity <> ''",
                            sql::literal(Motor::Postgres, &id(nueva)),
                            sql::literal(Motor::Postgres, &c.nombre)
                        )))
                        .await?;
                    if identidad == 0 {
                        let a = format!("ALTER TABLE {} ALTER COLUMN {}", id(nueva), id(&c.nombre));
                        self.varias(vec![format!("{a} DROP DEFAULT"), format!("{a} ADD GENERATED BY DEFAULT AS IDENTITY")]).await?;
                    }
                }
            }
            Motor::Mariadb => {
                self.ejecutar(Consulta::simple(format!("CREATE TABLE {} LIKE {}", id(nueva), id(&t.nombre)))).await?;
            }
        }
        if con_datos {
            let campos: Vec<_> = t.columnas.iter().map(|c| id(&c.nombre)).collect();
            let campos = campos.join(", ");
            self.ejecutar(Consulta::simple(format!("INSERT INTO {} ({campos}) SELECT {campos} FROM {}", id(nueva), id(&t.nombre)))).await?;
        }
        if self.motor() != Motor::Sqlite {
            for c in t.columnas.iter().filter(|c| c.referencia.is_some()) {
                // Lo relacionado consigo mismo apunta a la copia.
                let otra = c.referencia.as_deref().map(|r| if r == t.nombre { nueva } else { r });
                self.relacionar(nueva, &c.nombre, otra, c.al_borrar).await?;
            }
        } else {
            #[cfg(feature = "sqlite")]
            {
                for c in t.columnas.iter().filter(|c| c.referencia.as_deref() == Some(&t.nombre)) {
                    self.relacionar(nueva, &c.nombre, Some(nueva), c.al_borrar).await?;
                }
                for i in t.indices.iter().filter(|i| !i.restriccion && !i.especial) {
                    self.crear_indice(nueva, &i.columnas, i.unico).await?;
                }
            }
        }
        let creada = self.tabla(nueva).await?;
        self.ajustar_contador(&creada).await
    }

    /// Borra todos los registros y vuelve a numerar desde el principio.
    pub async fn vaciar_tabla(&self, nombre: &str) -> Resultado<u64> {
        let t = self.solo_tabla(nombre).await?;
        let n = self.ejecutar(Consulta::simple(format!("DELETE FROM {}", id(nombre)))).await?;
        if t.columnas.iter().any(|c| c.automatica) {
            match self.motor() {
                Motor::Sqlite => {
                    // Solo existe si alguna tabla es AUTOINCREMENT.
                    if self.contar(Consulta::simple("SELECT COUNT(*) FROM sqlite_master WHERE name = 'sqlite_sequence'".into())).await? > 0 {
                        let orden = format!("DELETE FROM sqlite_sequence WHERE name = {}", sql::literal(Motor::Sqlite, nombre));
                        self.ejecutar(Consulta::simple(orden)).await?;
                    }
                }
                Motor::Postgres => self.ajustar_contador(&t).await?,
                Motor::Mariadb => {
                    self.ejecutar(Consulta::simple(format!("ALTER TABLE {} AUTO_INCREMENT = 1", id(nombre)))).await?;
                }
            }
        }
        Ok(n)
    }

    pub(crate) async fn ajustar_contador(&self, t: &Tabla) -> Resultado<()> {
        if let (Motor::Postgres, Some(c)) = (self.motor(), t.columnas.iter().find(|c| c.automatica)) {
            self.ejecutar(Consulta::simple(sql::ajustar_contador(t, c))).await?;
        }
        Ok(())
    }

    // ---- SQLite: rehacer la tabla ----

    /// SQLite no cambia un campo que ya existe: se crea otra tabla, se pasan los datos y se sustituye, como indica su manual.
    /// `valores`: expresión que da el valor nuevo de un campo.
    #[cfg(feature = "sqlite")]
    async fn rehacer(&self, tabla: &str, valores: &[(String, String)], cambiar: impl FnOnce(&mut Definicion) -> Resultado<()>) -> Resultado<()> {
        #[allow(irrefutable_let_patterns)]
        let Grupo::Sqlite(p) = &self.grupo else { return Err(no_entendida()) };
        let sql: String = sqlx::query_scalar("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?1").bind(tabla).fetch_one(p).await?;
        let mut d = Definicion::leer(&sql).ok_or_else(no_entendida)?;
        let antes: Vec<String> = campos_de(&d).map(|c| c.nombre.clone()).collect();
        cambiar(&mut d)?;
        let calculado = |c: &Campo| c.clausulas.iter().any(|(k, _)| k == "AS" || k == "GENERATED");
        let comunes: Vec<&Campo> = campos_de(&d).filter(|c| antes.contains(&c.nombre) && !calculado(c)).collect();
        let destino: Vec<_> = comunes.iter().map(|c| id(&c.nombre)).collect();
        let origen: Vec<_> = comunes.iter().map(|c| valores.iter().find(|(n, _)| *n == c.nombre).map_or_else(|| id(&c.nombre), |(_, v)| v.clone())).collect();

        let mut con = p.acquire().await?;
        let r = async {
            for o in ["PRAGMA foreign_keys = OFF", "PRAGMA legacy_alter_table = ON", "BEGIN IMMEDIATE"] {
                sqlx::query(o).execute(&mut *con).await?;
            }
            let extras: Vec<String> = sqlx::query_scalar("SELECT sql FROM sqlite_master WHERE tbl_name = ?1 AND type IN ('index', 'trigger') AND sql IS NOT NULL")
                .bind(tabla)
                .fetch_all(&mut *con)
                .await?;
            let hay_contador: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM sqlite_master WHERE name = 'sqlite_sequence'").fetch_one(&mut *con).await?;
            let contador: Option<i64> = if hay_contador > 0 {
                sqlx::query_scalar("SELECT seq FROM sqlite_sequence WHERE name = ?1").bind(tabla).fetch_optional(&mut *con).await?
            } else {
                None
            };
            let fallos = format!("SELECT COUNT(*) FROM pragma_foreign_key_check({})", sql::literal(Motor::Sqlite, tabla));
            let fallos_antes: i64 = sqlx::query_scalar(sqlx::AssertSqlSafe(fallos.clone())).fetch_one(&mut *con).await.unwrap_or(0);
            let temporal = format!("vcarf_nueva_{tabla}");
            let mut ordenes = vec![
                d.escribir(&temporal),
                format!("INSERT INTO {} ({}) SELECT {} FROM {}", id(&temporal), destino.join(", "), origen.join(", "), id(tabla)),
                format!("DROP TABLE {}", id(tabla)),
                format!("ALTER TABLE {} RENAME TO {}", id(&temporal), id(tabla)),
            ];
            ordenes.extend(extras);
            for o in ordenes {
                sqlx::query(sqlx::AssertSqlSafe(o)).execute(&mut *con).await?;
            }
            if let Some(n) = contador {
                sqlx::query("DELETE FROM sqlite_sequence WHERE name = ?1").bind(tabla).execute(&mut *con).await?;
                sqlx::query("INSERT INTO sqlite_sequence (name, seq) VALUES (?1, ?2)").bind(tabla).bind(n).execute(&mut *con).await?;
            }
            let despues: i64 = sqlx::query_scalar(sqlx::AssertSqlSafe(fallos)).fetch_one(&mut *con).await?;
            if despues > fallos_antes {
                return Err(Error::Invalido("El cambio dejaría registros relacionados con otros que no existen.".into()));
            }
            sqlx::query("COMMIT").execute(&mut *con).await?;
            Ok(())
        }
        .await;
        if r.is_err() {
            let _ = sqlx::query("ROLLBACK").execute(&mut *con).await;
        }
        for o in ["PRAGMA legacy_alter_table = OFF", "PRAGMA foreign_keys = ON"] {
            if sqlx::query(o).execute(&mut *con).await.is_err() {
                // Una conexión sin comprobar relaciones no vuelve al grupo.
                let _ = con.detach();
                break;
            }
        }
        r
    }
}

#[cfg(feature = "sqlite")]
fn campos_de(d: &Definicion) -> impl Iterator<Item = &Campo> {
    d.partes.iter().filter_map(|p| match p {
        Parte::Campo(c) => Some(c),
        Parte::Regla(_) => None,
    })
}

#[cfg(feature = "sqlite")]
fn no_entendida() -> Error {
    Error::Invalido("La definición de la tabla tiene algo que VisualCarf no sabe cambiar.".into())
}

/// Cuenta los registros cuyo valor no existe en la tabla relacionada.
pub(crate) fn sueltos(tabla: &str, columna: &str, otra: &str, clave: &str) -> Consulta {
    Consulta::simple(format!(
        "SELECT COUNT(*) FROM {} AS a WHERE a.{c} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM {} AS b WHERE b.{} = a.{c})",
        id(tabla),
        id(otra),
        id(clave),
        c = id(columna)
    ))
}

/// El valor como lo entendería el tipo nuevo, igual que en `conversion`.
fn normal(de: Tipo, a: Tipo, v: &str) -> String {
    let v = v.trim();
    match (de, a) {
        (Tipo::Decimal, Tipo::Entero | Tipo::Booleano) if v.contains('.') => v.trim_end_matches('0').trim_end_matches('.').into(),
        (Tipo::FechaHora, Tipo::Fecha) => v.chars().take(10).collect(),
        (Tipo::Booleano, Tipo::Entero | Tipo::Decimal) => if matches!(v, "1" | "true" | "t") { "1" } else { "0" }.into(),
        _ => v.into(),
    }
}

/// Se puede convertir sin perder nada: un decimal tiene que caber con todas sus cifras.
fn sirve(motor: Motor, c: &Columna, v: String) -> bool {
    let v = serde_json::Value::String(v);
    if sql::convertir(motor, c, &v).is_err() {
        return false;
    }
    let Ok(justo) = sql::para_guardar(motor, c, &v) else { return false };
    c.tipo != Tipo::Decimal || sql::mismo_numero(&justo, &v)
}

/// Expresión que convierte un campo de un tipo a otro. Los valores ya se han comprobado.
fn conversion(motor: Motor, de: Tipo, quedaria: &Columna, campo: &str) -> String {
    let (a, nativo) = (quedaria.tipo, &quedaria.nativo);
    let texto = format!("CAST({campo} AS {})", sql::texto_en(motor));
    let lleno = format!("NULLIF(TRIM({texto}), '')");
    let entero = if motor == Motor::Mariadb { "SIGNED" } else { "BIGINT" };
    match a {
        Tipo::Texto | Tipo::TextoLargo | Tipo::Otro => texto,
        Tipo::Entero if de == Tipo::Booleano && motor == Motor::Postgres => format!("CAST(CAST({campo} AS INTEGER) AS BIGINT)"),
        Tipo::Entero if motor == Motor::Sqlite => format!("CAST({lleno} AS INTEGER)"),
        Tipo::Entero => format!("CAST(CAST({lleno} AS DECIMAL(38, 10)) AS {entero})"),
        Tipo::Decimal if de == Tipo::Booleano && motor == Motor::Postgres => format!("CAST(CAST({campo} AS INTEGER) AS {nativo})"),
        Tipo::Decimal if motor == Motor::Sqlite => format!("CAST({lleno} AS REAL)"),
        Tipo::Decimal => format!("CAST({lleno} AS {nativo})").replace("NUMERIC", "DECIMAL"),
        Tipo::Booleano => {
            let (si, no) = if motor == Motor::Postgres { ("TRUE", "FALSE") } else { ("1", "0") };
            let numero = if de == Tipo::Decimal { format!("{campo} = 1") } else { format!("LOWER({lleno}) IN ('1', 'true', 't', 'sí', 'si')") };
            // SQLite solo pasa a minúsculas las letras sin acento.
            let numero = if motor == Motor::Sqlite && de != Tipo::Decimal { format!("({numero} OR {lleno} IN ('SÍ', 'sÍ'))") } else { numero };
            format!("CASE WHEN {lleno} IS NULL THEN NULL WHEN {numero} THEN {si} ELSE {no} END")
        }
        Tipo::Fecha => {
            let f = format!("SUBSTR({lleno}, 1, 10)");
            if motor == Motor::Postgres { format!("CAST({f} AS DATE)") } else { f }
        }
        Tipo::FechaHora => {
            let f = format!("CASE LENGTH({lleno}) WHEN 10 THEN {} WHEN 16 THEN {} ELSE REPLACE({lleno}, 'T', ' ') END", unir(motor, &lleno, "' 00:00:00'"), unir(motor, &format!("REPLACE({lleno}, 'T', ' ')"), "':00'"));
            if motor == Motor::Postgres { format!("CAST({f} AS TIMESTAMP)") } else { f }
        }
    }
}

fn unir(motor: Motor, a: &str, b: &str) -> String {
    if motor == Motor::Mariadb { format!("CONCAT({a}, {b})") } else { format!("{a} || {b}") }
}
