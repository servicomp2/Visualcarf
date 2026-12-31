use serde::{Deserialize, Serialize};

pub type Fila = serde_json::Map<String, serde_json::Value>;
pub type Resultado<T> = Result<T, Error>;

#[derive(Debug)]
pub enum Error {
    /// Petición incorrecta; el mensaje se muestra tal cual al usuario.
    Invalido(String),
    Sql(sqlx::Error),
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        use sqlx::error::ErrorKind;
        match self {
            Error::Invalido(m) => f.write_str(m),
            Error::Sql(sqlx::Error::Database(e)) => match e.kind() {
                ErrorKind::UniqueViolation => f.write_str("Ya existe un registro con ese valor."),
                ErrorKind::ForeignKeyViolation => {
                    f.write_str("El registro está relacionado con otro que falta o que aún lo usa.")
                }
                ErrorKind::NotNullViolation => f.write_str("Falta un dato obligatorio."),
                _ => write!(f, "La base de datos rechazó la operación: {e}"),
            },
            Error::Sql(sqlx::Error::PoolTimedOut) => {
                f.write_str("No hubo respuesta del servidor de base de datos a tiempo.")
            }
            Error::Sql(e) => write!(f, "No se pudo completar la operación: {e}"),
        }
    }
}

impl std::error::Error for Error {}

impl From<sqlx::Error> for Error {
    fn from(e: sqlx::Error) -> Self {
        // Quien usa la aplicación lee un mensaje sencillo; el detalle queda para quien la depura.
        if let sqlx::Error::Database(d) = &e {
            eprintln!("Base de datos: {d}");
        }
        Error::Sql(e)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Motor {
    Sqlite,
    Postgres,
    Mariadb,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "motor", rename_all = "lowercase")]
pub enum Conexion {
    Sqlite { archivo: String },
    Postgres(Servidor),
    Mariadb(Servidor),
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Servidor {
    pub servidor: String,
    pub puerto: u16,
    pub base: String,
    pub usuario: String,
    #[serde(default)]
    pub contrasena: String,
    /// Exige conexión cifrada y certificado válido.
    #[serde(default)]
    pub cifrado: bool,
}

// La contraseña no debe acabar en registros ni mensajes de error.
impl std::fmt::Debug for Servidor {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}@{}:{}/{}", self.usuario, self.servidor, self.puerto, self.base)
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Tipo {
    #[default]
    Texto,
    TextoLargo,
    Entero,
    Decimal,
    Booleano,
    Fecha,
    FechaHora,
    /// Tipo propio del motor (uuid, json...). Se maneja como texto.
    Otro,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Columna {
    pub nombre: String,
    pub tipo: Tipo,
    /// Nombre del tipo en el motor. Lo rellena la lectura del esquema.
    #[serde(default)]
    pub nativo: String,
    #[serde(default)]
    pub obligatoria: bool,
    #[serde(default)]
    pub clave: bool,
    /// El motor genera el valor (autonumérico).
    #[serde(default)]
    pub automatica: bool,
    /// Tabla con la que se relaciona, por su clave primaria.
    #[serde(default)]
    pub referencia: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Tabla {
    pub nombre: String,
    pub columnas: Vec<Columna>,
}

impl Tabla {
    pub fn columna(&self, nombre: &str) -> Resultado<&Columna> {
        self.columnas
            .iter()
            .find(|c| c.nombre == nombre)
            .ok_or_else(|| Error::Invalido(format!("El campo «{nombre}» no existe en «{}».", self.nombre)))
    }

    /// Clave primaria de un solo campo, necesaria para editar registros.
    pub fn clave(&self) -> Resultado<&Columna> {
        let mut claves = self.columnas.iter().filter(|c| c.clave);
        match (claves.next(), claves.next()) {
            (Some(c), None) => Ok(c),
            _ => Err(Error::Invalido(format!(
                "La tabla «{}» necesita una clave primaria de un solo campo para editar sus registros.",
                self.nombre
            ))),
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Filtro {
    /// Texto a buscar en todos los campos.
    pub buscar: String,
    pub orden: Option<String>,
    pub descendente: bool,
    /// 0 equivale a 100.
    pub limite: u32,
    pub desplazamiento: u32,
    pub condiciones: Vec<Condicion>,
    /// Basta con que se cumpla una de las condiciones.
    pub alguna: bool,
    /// Dentro de una transacción: nadie más cambia estos registros hasta que termine.
    pub bloquear: bool,
}

/// Un número sacado de los registros que cumplen el filtro.
#[derive(Debug, Clone, Deserialize)]
pub struct Cuenta {
    pub calculo: Calculo,
    /// Campo numérico. No hace falta para contar.
    #[serde(default)]
    pub campo: Option<String>,
    #[serde(default)]
    pub filtro: Filtro,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Condicion {
    pub campo: String,
    pub operador: Operador,
    #[serde(default)]
    pub valor: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Operador {
    Vacio,
    NoVacio,
    Marcado,
    NoMarcado,
    Igual,
    Distinto,
    Mayor,
    MayorIgual,
    Menor,
    MenorIgual,
    Contiene,
    NoContiene,
    Empieza,
    Termina,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Calculo {
    Contar,
    Sumar,
    Promedio,
    Minimo,
    Maximo,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Periodo {
    Dia,
    Mes,
    Anio,
}

/// Datos agrupados para gráficos: por ejemplo, la suma de «total» por mes.
#[derive(Debug, Clone, Deserialize)]
pub struct Resumen {
    pub grupo: String,
    /// Solo para fechas.
    #[serde(default)]
    pub periodo: Option<Periodo>,
    pub calculo: Calculo,
    /// Campo numérico. No hace falta para contar.
    #[serde(default)]
    pub campo: Option<String>,
    /// De mayor a menor valor; si no, en el orden del grupo.
    #[serde(default)]
    pub por_valor: bool,
    /// 0 equivale a 50.
    #[serde(default)]
    pub limite: u32,
}

#[derive(Debug, Serialize)]
pub struct Pagina {
    pub filas: Vec<Fila>,
    pub total: i64,
}
