//! Acceso a datos de VisualCarf: la misma interfaz para todos los motores.
//!
//! Los valores viajan como JSON. Los decimales van como texto para no perder precisión.

#[macro_use]
mod macros;
pub mod consultas;
#[cfg(feature = "sqlite")]
mod definicion;
mod estructura;
pub mod estandar;
pub mod guion;
pub mod interpretar;
pub mod mantenimiento;
mod modelo;
pub mod respaldo;
mod sql;
pub mod transferir;
pub mod usuarios;

#[cfg(feature = "mariadb")]
mod mariadb;
#[cfg(feature = "postgres")]
mod postgres;
#[cfg(feature = "sqlite")]
mod sqlite;

use std::sync::Arc;
use tokio::sync::Mutex;

pub use modelo::*;
pub use sql::{Repetidos, medida};

/// Tablas propias de VisualCarf: las aplicaciones no las ven ni las usan como las demás.
const RESERVADAS: &str = "vcarf_";

/// Conexión abierta a una base de datos, sola o dentro de una transacción.
#[derive(Clone)]
pub struct Base {
    grupo: Grupo,
    tx: Option<Arc<Transaccion>>,
}

struct Transaccion {
    /// Se lee una vez al empezar: otra conexión podría quedarse esperando a esta.
    esquema: Vec<Tabla>,
    viva: Mutex<Option<Tx>>,
}

enum Tx {
    #[cfg(feature = "sqlite")]
    Sqlite(sqlx::Transaction<'static, sqlx::Sqlite>),
    #[cfg(feature = "postgres")]
    Postgres(sqlx::Transaction<'static, sqlx::Postgres>),
    #[cfg(feature = "mariadb")]
    Mariadb(sqlx::Transaction<'static, sqlx::MySql>),
}

#[derive(Clone)]
enum Grupo {
    #[cfg(feature = "sqlite")]
    Sqlite(sqlx::SqlitePool),
    #[cfg(feature = "postgres")]
    Postgres(sqlx::PgPool),
    #[cfg(feature = "mariadb")]
    Mariadb(sqlx::MySqlPool),
}

impl Tx {
    /// En PostgreSQL, un fallo inutiliza la transacción entera. Con un punto de guardado
    /// por orden, quien atiende el error puede seguir, como en los demás motores.
    async fn punto(&mut self, _orden: &'static str) -> Resultado<()> {
        #[cfg(feature = "postgres")]
        #[allow(irrefutable_let_patterns)]
        if let Tx::Postgres(t) = self {
            sqlx::query(_orden).execute(&mut **t).await?;
        }
        Ok(())
    }

    async fn anotar<T>(&mut self, r: Resultado<T>) -> Resultado<T> {
        match &r {
            Ok(_) => self.punto("RELEASE SAVEPOINT vcarf").await?,
            Err(_) => self.punto("ROLLBACK TO SAVEPOINT vcarf").await?,
        }
        r
    }
}

/// Hace la misma consulta sobre el grupo de conexiones o dentro de la transacción.
macro_rules! consultar {
    ($self:ident, $m:ident, $e:ident => $cuerpo:expr) => {
        match &$self.tx {
            None => en_motor!(Grupo, &$self.grupo, $m, $e => $cuerpo),
            Some(tx) => {
                let mut viva = tx.viva.lock().await;
                let t = viva.as_mut().ok_or_else(terminada)?;
                t.punto("SAVEPOINT vcarf").await?;
                let r = en_motor!(Tx, &mut *t, $m, c => { let $e = &mut **c; $cuerpo });
                t.anotar(r).await
            }
        }
    };
}

fn terminada() -> Error {
    Error::Invalido("Esta operación ya había terminado.".into())
}

impl Base {
    pub async fn conectar(conexion: &Conexion) -> Resultado<Self> {
        let grupo = match conexion {
            #[cfg(feature = "sqlite")]
            Conexion::Sqlite { archivo } => Grupo::Sqlite(sqlite::conectar(archivo).await?),
            #[cfg(feature = "postgres")]
            Conexion::Postgres(servidor) => Grupo::Postgres(postgres::conectar(servidor).await?),
            #[cfg(feature = "mariadb")]
            Conexion::Mariadb(servidor) => Grupo::Mariadb(mariadb::conectar(servidor).await?),
            #[allow(unreachable_patterns)]
            _ => return Err(Error::Invalido("Esta aplicación no incluye el conector para ese tipo de base de datos.".into())),
        };
        Ok(Self { grupo, tx: None })
    }

    pub fn motor(&self) -> Motor {
        match self.grupo {
            #[cfg(feature = "sqlite")]
            Grupo::Sqlite(_) => Motor::Sqlite,
            #[cfg(feature = "postgres")]
            Grupo::Postgres(_) => Motor::Postgres,
            #[cfg(feature = "mariadb")]
            Grupo::Mariadb(_) => Motor::Mariadb,
        }
    }

    pub async fn cerrar(&self) {
        en_motor!(Grupo, &self.grupo, _m, p => p.close().await)
    }

    // ---- Transacciones ----

    /// Empieza una transacción: lo que se haga con la base devuelta se guarda entero o no se guarda.
    pub async fn iniciar(&self) -> Resultado<Base> {
        if self.tx.is_some() {
            return Err(Error::Invalido("Ya hay una operación en marcha.".into()));
        }
        let esquema = self.esquema_completo().await?;
        let tx = match &self.grupo {
            // Reserva la escritura desde el principio: dos equipos no pueden bloquearse entre sí a medias.
            #[cfg(feature = "sqlite")]
            Grupo::Sqlite(p) => Tx::Sqlite(p.begin_with("BEGIN IMMEDIATE").await?),
            #[cfg(feature = "postgres")]
            Grupo::Postgres(p) => Tx::Postgres(p.begin().await?),
            #[cfg(feature = "mariadb")]
            Grupo::Mariadb(p) => Tx::Mariadb(p.begin().await?),
        };
        Ok(Base { grupo: self.grupo.clone(), tx: Some(Arc::new(Transaccion { esquema, viva: Mutex::new(Some(tx)) })) })
    }

    async fn sacar(&self) -> Resultado<Tx> {
        match &self.tx {
            Some(t) => t.viva.lock().await.take().ok_or_else(terminada),
            None => Err(terminada()),
        }
    }

    pub async fn confirmar(&self) -> Resultado<()> {
        en_motor!(Tx, self.sacar().await?, _m, t => t.commit().await?);
        Ok(())
    }

    pub async fn deshacer(&self) -> Resultado<()> {
        en_motor!(Tx, self.sacar().await?, _m, t => t.rollback().await?);
        Ok(())
    }

    async fn esquema_completo(&self) -> Resultado<Vec<Tabla>> {
        match &self.tx {
            Some(t) => Ok(t.esquema.clone()),
            None => en_motor!(Grupo, &self.grupo, m, p => m::esquema(p).await),
        }
    }

    pub async fn esquema(&self) -> Resultado<Vec<Tabla>> {
        let mut t = self.esquema_completo().await?;
        t.retain(|t| !t.nombre.starts_with(RESERVADAS));
        Ok(t)
    }

    async fn tabla(&self, nombre: &str) -> Resultado<Tabla> {
        self.esquema()
            .await?
            .into_iter()
            .find(|t| t.nombre == nombre)
            .ok_or_else(|| Error::Invalido(format!("La tabla «{nombre}» no existe.")))
    }

    async fn ejecutar(&self, consulta: sql::Consulta) -> Resultado<u64> {
        consultar!(self, m, e => m::ejecutar(e, consulta).await)
    }

    /// Órdenes de la propia transacción, que no admiten un punto de guardado delante.
    async fn ejecutar_directo(&self, orden: &'static str) -> Resultado<()> {
        let tx = self.tx.as_ref().ok_or_else(terminada)?;
        let mut viva = tx.viva.lock().await;
        en_motor!(Tx, viva.as_mut().ok_or_else(terminada)?, _m, t => { sqlx::query(orden).execute(&mut **t).await?; });
        Ok(())
    }

    async fn filas(&self, consulta: sql::Consulta, columnas: &[Columna]) -> Resultado<Vec<Fila>> {
        consultar!(self, m, e => m::filas(e, consulta, columnas).await)
    }

    async fn contar(&self, consulta: sql::Consulta) -> Resultado<i64> {
        consultar!(self, m, e => m::contar(e, consulta).await)
    }

    // ---- Estructura ----

    pub async fn crear_tabla(&self, tabla: &Tabla) -> Resultado<()> {
        if tabla.nombre.to_lowercase().starts_with(RESERVADAS) {
            return Err(Error::Invalido(format!("Los nombres que empiezan por «{RESERVADAS}» están reservados.")));
        }
        let existentes = self.esquema().await?;
        if existentes.iter().any(|t| t.nombre.eq_ignore_ascii_case(&tabla.nombre)) {
            return Err(Error::Invalido(format!("Ya existe la tabla «{}».", tabla.nombre)));
        }
        // Los índices se comprueban antes de crear nada.
        let indices: Vec<_> = tabla
            .indices
            .iter()
            .filter(|i| !i.especial)
            .map(|i| sql::crear_indice(self.motor(), tabla, i))
            .collect::<Resultado<_>>()?;
        self.ejecutar(sql::crear_tabla(self.motor(), tabla, &existentes)?).await?;
        for i in indices {
            if let Err(e) = self.ejecutar(i).await {
                self.ejecutar(sql::Consulta::simple(format!("DROP TABLE {}", sql::id(&tabla.nombre)))).await?;
                return Err(e);
            }
        }
        Ok(())
    }

    pub async fn eliminar_tabla(&self, nombre: &str) -> Resultado<()> {
        let tabla = self.solo_tabla(nombre).await?;
        self.sin_consultas_que_usen(nombre, None).await?;
        if let Some(t) = self.esquema().await?.iter().find(|t| t.nombre != nombre && t.columnas.iter().any(|c| c.referencia.as_deref() == Some(nombre))) {
            return Err(Error::Invalido(format!("«{}» está relacionada con «{nombre}». Quita antes esa relación.", t.nombre)));
        }
        self.ejecutar(sql::Consulta::simple(format!("DROP TABLE {}", sql::id(&tabla.nombre)))).await?;
        Ok(())
    }

    pub async fn agregar_columna(&self, tabla: &str, columna: &Columna) -> Resultado<()> {
        let existentes = self.esquema().await?;
        let destino = self.solo_tabla(tabla).await?;
        if destino.columnas.iter().any(|c| c.nombre.eq_ignore_ascii_case(&columna.nombre)) {
            return Err(Error::Invalido(format!("Ya existe el campo «{}».", columna.nombre)));
        }
        if columna.clave {
            return Err(Error::Invalido("La clave primaria solo se define al crear la tabla.".into()));
        }
        if columna.obligatoria && columna.predeterminado.is_none() && self.contar(sql::contar_todo(&destino)).await? > 0 {
            return Err(Error::Invalido(
                "La tabla ya tiene registros, que quedarían sin valor. Para que el campo sea obligatorio, ponle un valor por defecto.".into(),
            ));
        }
        #[cfg(feature = "sqlite")]
        {
            // SQLite solo añade campos sencillos.
            let calculado = matches!(columna.predeterminado, Some(Predeterminado::Ahora | Predeterminado::Expresion { .. }));
            let sencillo = !calculado && !(columna.obligatoria && columna.predeterminado.is_none()) && !(columna.referencia.is_some() && columna.predeterminado.is_some());
            if self.motor() == Motor::Sqlite && !sencillo {
                let d = sql::definicion(self.motor(), columna, &existentes, &destino, false)?;
                return self.agregar_rehaciendo(tabla, &d).await;
            }
        }
        self.ejecutar(sql::agregar_columna(self.motor(), &destino, columna, &existentes)?).await?;
        Ok(())
    }

    pub async fn renombrar_columna(&self, tabla: &str, actual: &str, nuevo: &str) -> Resultado<()> {
        let destino = self.solo_tabla(tabla).await?;
        destino.columna(actual)?;
        sql::validar_nombre(nuevo)?;
        if destino.columnas.iter().any(|c| c.nombre != actual && c.nombre.to_lowercase() == nuevo.to_lowercase()) {
            return Err(Error::Invalido(format!("Ya existe el campo «{nuevo}».")));
        }
        let orden = format!("ALTER TABLE {} RENAME COLUMN {} TO {}", sql::id(tabla), sql::id(actual), sql::id(nuevo));
        self.apartando(tabla, consultas::Cambio::Campo(actual, nuevo), self.ejecutar(sql::Consulta::simple(orden))).await?;
        Ok(())
    }

    pub async fn eliminar_columna(&self, tabla: &str, columna: &str) -> Resultado<()> {
        let destino = self.solo_tabla(tabla).await?;
        if destino.columna(columna)?.clave {
            return Err(Error::Invalido("No se puede eliminar la clave primaria.".into()));
        }
        self.sin_consultas_que_usen(tabla, Some(columna)).await?;
        let completa = self.estructura().await?.into_iter().find(|t| t.nombre == tabla);
        let usan: Vec<Indice> = completa.map(|t| t.indices).unwrap_or_default().into_iter().filter(|i| i.columnas.iter().any(|c| c == columna)).collect();
        if let Some(i) = usan.iter().find(|i| i.columnas.len() > 1 || i.especial) {
            return Err(Error::Invalido(format!("El índice «{}» usa «{columna}» junto con otros campos. Quítalo antes.", i.nombre)));
        }
        #[cfg(feature = "sqlite")]
        if self.motor() == Motor::Sqlite {
            return self.apartando(tabla, consultas::Cambio::Nada, self.quitar_rehaciendo(tabla, columna, &usan)).await;
        }
        // MariaDB no quita un campo mientras lo use una relación.
        #[cfg(feature = "mariadb")]
        #[allow(irrefutable_let_patterns)] // Con un solo motor compilado siempre se cumple.
        if let Grupo::Mariadb(p) = &self.grupo {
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

    /// Suma, promedio, mínimo, máximo o cantidad de los registros que cumplen el filtro. Nulo si no hay ninguno.
    pub async fn calcular(&self, tabla: &str, cuenta: &Cuenta) -> Resultado<serde_json::Value> {
        let t = self.tabla(tabla).await?;
        let tipo = match (cuenta.calculo, &cuenta.campo) {
            (Calculo::Contar, _) => Tipo::Entero,
            (Calculo::Minimo | Calculo::Maximo, Some(c)) => t.columna(c)?.tipo,
            _ => Tipo::Decimal,
        };
        let valor = Columna { nombre: "valor".into(), tipo, ..Columna::default() };
        let mut filas = self.filas(sql::cuenta(self.motor(), &t, cuenta)?, &[valor]).await?;
        Ok(filas.pop().and_then(|mut f| f.remove("valor")).unwrap_or_default())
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
        let t = self.solo_tabla(tabla).await?;
        self.insertar_en(&t, valores).await
    }

    async fn insertar_en(&self, t: &Tabla, valores: &Fila) -> Resultado<Fila> {
        self.filas(sql::insertar(self.motor(), t, valores)?, &t.columnas)
            .await?
            .into_iter()
            .next()
            .ok_or_else(|| Error::Invalido("La base de datos no devolvió el registro guardado.".into()))
    }

    pub async fn actualizar(&self, tabla: &str, clave: &serde_json::Value, valores: &Fila) -> Resultado<Fila> {
        let t = self.solo_tabla(tabla).await?;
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
        let t = self.solo_tabla(tabla).await?;
        if self.ejecutar(sql::eliminar(self.motor(), &t, clave)?).await? == 0 {
            return Err(Error::Invalido("El registro ya no existe.".into()));
        }
        Ok(())
    }
}
