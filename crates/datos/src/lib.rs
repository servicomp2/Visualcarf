//! Acceso a datos de VisualCarf: la misma interfaz para todos los motores.
//!
//! Los valores viajan como JSON. Los decimales van como texto para no perder precisión.

mod modelo;
mod sql;

#[cfg(feature = "mariadb")]
mod mariadb;
#[cfg(feature = "postgres")]
mod postgres;
#[cfg(feature = "sqlite")]
mod sqlite;

pub use modelo::*;

/// Conexión abierta a una base de datos.
#[derive(Clone)]
pub enum Base {
    #[cfg(feature = "sqlite")]
    Sqlite(sqlx::SqlitePool),
    #[cfg(feature = "postgres")]
    Postgres(sqlx::PgPool),
    #[cfg(feature = "mariadb")]
    Mariadb(sqlx::MySqlPool),
}

/// Ejecuta la misma expresión sobre el motor que corresponda.
macro_rules! en_motor {
    ($base:expr, $modulo:ident, $pool:ident => $cuerpo:expr) => {
        match $base {
            #[cfg(feature = "sqlite")]
            Base::Sqlite($pool) => {
                #[allow(unused_imports)]
                use crate::sqlite as $modulo;
                $cuerpo
            }
            #[cfg(feature = "postgres")]
            Base::Postgres($pool) => {
                #[allow(unused_imports)]
                use crate::postgres as $modulo;
                $cuerpo
            }
            #[cfg(feature = "mariadb")]
            Base::Mariadb($pool) => {
                #[allow(unused_imports)]
                use crate::mariadb as $modulo;
                $cuerpo
            }
        }
    };
}

impl Base {
    pub async fn conectar(conexion: &Conexion) -> Resultado<Self> {
        match conexion {
            #[cfg(feature = "sqlite")]
            Conexion::Sqlite { archivo } => Ok(Base::Sqlite(sqlite::conectar(archivo).await?)),
            #[cfg(feature = "postgres")]
            Conexion::Postgres(servidor) => Ok(Base::Postgres(postgres::conectar(servidor).await?)),
            #[cfg(feature = "mariadb")]
            Conexion::Mariadb(servidor) => Ok(Base::Mariadb(mariadb::conectar(servidor).await?)),
            #[allow(unreachable_patterns)]
            _ => Err(Error::Invalido(
                "Esta aplicación no incluye el conector para ese tipo de base de datos.".into(),
            )),
        }
    }

    fn motor(&self) -> Motor {
        match self {
            #[cfg(feature = "sqlite")]
            Base::Sqlite(_) => Motor::Sqlite,
            #[cfg(feature = "postgres")]
            Base::Postgres(_) => Motor::Postgres,
            #[cfg(feature = "mariadb")]
            Base::Mariadb(_) => Motor::Mariadb,
        }
    }

    pub async fn cerrar(&self) {
        en_motor!(self, _m, p => p.close().await)
    }

    pub async fn esquema(&self) -> Resultado<Vec<Tabla>> {
        en_motor!(self, m, p => m::esquema(p).await)
    }

    async fn tabla(&self, nombre: &str) -> Resultado<Tabla> {
        self.esquema()
            .await?
            .into_iter()
            .find(|t| t.nombre == nombre)
            .ok_or_else(|| Error::Invalido(format!("La tabla «{nombre}» no existe.")))
    }

    async fn ejecutar(&self, consulta: sql::Consulta) -> Resultado<u64> {
        en_motor!(self, m, p => m::ejecutar(p, consulta).await)
    }

    async fn filas(&self, consulta: sql::Consulta, columnas: &[Columna]) -> Resultado<Vec<Fila>> {
        en_motor!(self, m, p => m::filas(p, consulta, columnas).await)
    }

    async fn contar(&self, consulta: sql::Consulta) -> Resultado<i64> {
        en_motor!(self, m, p => m::contar(p, consulta).await)
    }

    // ---- Estructura ----

    pub async fn crear_tabla(&self, tabla: &Tabla) -> Resultado<()> {
        let existentes = self.esquema().await?;
        if existentes.iter().any(|t| t.nombre.eq_ignore_ascii_case(&tabla.nombre)) {
            return Err(Error::Invalido(format!("Ya existe la tabla «{}».", tabla.nombre)));
        }
        self.ejecutar(sql::crear_tabla(self.motor(), tabla, &existentes)?).await?;
        Ok(())
    }

    pub async fn eliminar_tabla(&self, nombre: &str) -> Resultado<()> {
        let tabla = self.tabla(nombre).await?;
        self.ejecutar(sql::Consulta::simple(format!("DROP TABLE {}", sql::id(&tabla.nombre)))).await?;
        Ok(())
    }

    pub async fn agregar_columna(&self, tabla: &str, columna: &Columna) -> Resultado<()> {
        let existentes = self.esquema().await?;
        let destino = self.tabla(tabla).await?;
        if destino.columnas.iter().any(|c| c.nombre.eq_ignore_ascii_case(&columna.nombre)) {
            return Err(Error::Invalido(format!("Ya existe el campo «{}».", columna.nombre)));
        }
        if columna.clave {
            return Err(Error::Invalido("La clave primaria solo se define al crear la tabla.".into()));
        }
        if columna.obligatoria {
            let total = self.contar(sql::contar_todo(&destino)).await?;
            if total > 0 || self.motor() == Motor::Sqlite {
                return Err(Error::Invalido(
                    "Un campo nuevo en una tabla existente no puede ser obligatorio: \
                     los registros anteriores quedarían sin valor."
                        .into(),
                ));
            }
        }
        self.ejecutar(sql::agregar_columna(self.motor(), &destino, columna, &existentes)?).await?;
        Ok(())
    }

    pub async fn renombrar_columna(&self, tabla: &str, actual: &str, nuevo: &str) -> Resultado<()> {
        let destino = self.tabla(tabla).await?;
        destino.columna(actual)?;
        sql::validar_nombre(nuevo)?;
        self.ejecutar(sql::Consulta::simple(format!(
            "ALTER TABLE {} RENAME COLUMN {} TO {}",
            sql::id(tabla),
            sql::id(actual),
            sql::id(nuevo)
        )))
        .await?;
        Ok(())
    }

    pub async fn eliminar_columna(&self, tabla: &str, columna: &str) -> Resultado<()> {
        let destino = self.tabla(tabla).await?;
        if destino.columna(columna)?.clave {
            return Err(Error::Invalido("No se puede eliminar la clave primaria.".into()));
        }
        // MariaDB no quita un campo mientras lo use una relación.
        #[cfg(feature = "mariadb")]
        #[allow(irrefutable_let_patterns)] // Con un solo motor compilado siempre se cumple.
        if let Base::Mariadb(p) = self {
            for relacion in mariadb::relaciones(p, tabla, columna).await? {
                let orden = format!("ALTER TABLE {} DROP FOREIGN KEY {}", sql::id(tabla), sql::id(&relacion));
                self.ejecutar(sql::Consulta::simple(orden)).await?;
            }
        }
        self.ejecutar(sql::Consulta::simple(format!(
            "ALTER TABLE {} DROP COLUMN {}",
            sql::id(tabla),
            sql::id(columna)
        )))
        .await?;
        Ok(())
    }

    // ---- Datos ----

    pub async fn listar(&self, tabla: &str, filtro: &Filtro) -> Resultado<Pagina> {
        let t = self.tabla(tabla).await?;
        let total = self.contar(sql::contar(self.motor(), &t, filtro)?).await?;
        let filas = self.filas(sql::listar(self.motor(), &t, filtro)?, &t.columnas).await?;
        Ok(Pagina { filas, total })
    }

    /// Filas con «etiqueta» y «valor», listas para un gráfico.
    pub async fn resumir(&self, tabla: &str, resumen: &Resumen) -> Resultado<Vec<Fila>> {
        let t = self.tabla(tabla).await?;
        let consulta = sql::resumir(self.motor(), &t, resumen)?;
        let grupo = t.columna(&resumen.grupo)?;
        let etiqueta = Columna {
            nombre: "etiqueta".into(),
            tipo: if resumen.periodo.is_some() { Tipo::Texto } else { grupo.tipo },
            ..grupo.clone()
        };
        let valor = Columna { nombre: "valor".into(), tipo: Tipo::Decimal, ..grupo.clone() };
        let mut filas = self.filas(consulta, &[etiqueta, valor]).await?;
        if resumen.periodo.is_some() && !resumen.por_valor {
            filas.reverse();
        }
        Ok(filas)
    }

    pub async fn obtener(&self, tabla: &str, clave: &serde_json::Value) -> Resultado<Option<Fila>> {
        let t = self.tabla(tabla).await?;
        let filas = self.filas(sql::obtener(self.motor(), &t, clave)?, &t.columnas).await?;
        Ok(filas.into_iter().next())
    }

    /// Registro siguiente o anterior a una clave; con clave nula, el primero o el último.
    pub async fn vecino(&self, tabla: &str, clave: &serde_json::Value, siguiente: bool) -> Resultado<Option<Fila>> {
        let t = self.tabla(tabla).await?;
        let filas = self.filas(sql::vecino(self.motor(), &t, clave, siguiente)?, &t.columnas).await?;
        Ok(filas.into_iter().next())
    }

    /// Inserta un registro y lo devuelve tal como quedó guardado.
    pub async fn insertar(&self, tabla: &str, valores: &Fila) -> Resultado<Fila> {
        let t = self.tabla(tabla).await?;
        self.filas(sql::insertar(self.motor(), &t, valores)?, &t.columnas)
            .await?
            .into_iter()
            .next()
            .ok_or_else(|| Error::Invalido("La base de datos no devolvió el registro guardado.".into()))
    }

    pub async fn actualizar(&self, tabla: &str, clave: &serde_json::Value, valores: &Fila) -> Resultado<Fila> {
        let t = self.tabla(tabla).await?;
        let consulta = sql::actualizar(self.motor(), &t, clave, valores)?;
        if self.motor() == Motor::Mariadb {
            // Su UPDATE no devuelve el registro: se lee después, por si cambió la clave.
            self.ejecutar(consulta).await?;
            let actual = valores.get(&t.clave()?.nombre).unwrap_or(clave);
            return self.obtener(tabla, actual).await?.ok_or_else(|| Error::Invalido("El registro ya no existe.".into()));
        }
        self.filas(consulta, &t.columnas)
            .await?
            .into_iter()
            .next()
            .ok_or_else(|| Error::Invalido("El registro ya no existe.".into()))
    }

    pub async fn eliminar(&self, tabla: &str, clave: &serde_json::Value) -> Resultado<()> {
        let t = self.tabla(tabla).await?;
        if self.ejecutar(sql::eliminar(self.motor(), &t, clave)?).await? == 0 {
            return Err(Error::Invalido("El registro ya no existe.".into()));
        }
        Ok(())
    }
}
