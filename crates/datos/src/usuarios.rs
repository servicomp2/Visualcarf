//! Usuarios de una aplicación. Las contraseñas se guardan con Argon2id: ni quien administra la
//! base puede leerlas.

use crate::sql::{self, Consulta};
use crate::*;
use argon2::Argon2;
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString, rand_core::OsRng};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

const TABLA: &str = "vcarf_usuarios";
/// Puede administrar a los demás. Los otros roles los define cada aplicación.
pub const ADMINISTRADOR: &str = "admin";
const LARGO_MINIMO: usize = 6;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Usuario {
    pub id: i64,
    pub usuario: String,
    pub nombre: String,
    pub rol: String,
    pub activo: bool,
}

/// Lo que se escribe al crear o cambiar un usuario.
#[derive(Debug, Deserialize)]
pub struct Ficha {
    /// Sin él, es nuevo.
    pub id: Option<i64>,
    pub usuario: String,
    #[serde(default)]
    pub nombre: String,
    pub rol: String,
    pub activo: bool,
    /// Vacía: se queda la que tenía.
    #[serde(default)]
    pub contrasena: String,
}

fn definicion() -> Tabla {
    let c = |nombre: &str, tipo, obligatoria| Columna { nombre: nombre.into(), tipo, obligatoria, ..Columna::default() };
    Tabla {
        nombre: TABLA.into(),
        columnas: vec![
            Columna { clave: true, automatica: true, ..c("id", Tipo::Entero, true) },
            c("usuario", Tipo::Texto, true),
            c("nombre", Tipo::Texto, false),
            c("clave", Tipo::Texto, true),
            c("rol", Tipo::Texto, true),
            c("activo", Tipo::Booleano, true),
        ],
        ..Tabla::default()
    }
}

fn cifrar(contrasena: &str) -> Resultado<String> {
    if contrasena.chars().count() < LARGO_MINIMO {
        return Err(Error::Invalido(format!("La contraseña debe tener al menos {LARGO_MINIMO} caracteres.")));
    }
    let sal = SaltString::generate(&mut OsRng);
    let h = Argon2::default().hash_password(contrasena.as_bytes(), &sal);
    Ok(h.map_err(|_| Error::Invalido("No se pudo proteger la contraseña.".into()))?.to_string())
}

fn coincide(contrasena: &str, guardada: &str) -> bool {
    PasswordHash::new(guardada).is_ok_and(|h| Argon2::default().verify_password(contrasena.as_bytes(), &h).is_ok())
}

fn de_fila(f: &Fila) -> Usuario {
    let texto = |k: &str| f.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    Usuario {
        id: f.get("id").and_then(Value::as_i64).unwrap_or(0),
        usuario: texto("usuario"),
        nombre: texto("nombre"),
        rol: texto("rol"),
        activo: f.get("activo").and_then(Value::as_bool).unwrap_or(false),
    }
}

async fn tabla(b: &Base) -> Resultado<Tabla> {
    let t = b.esquema_completo().await?.into_iter().find(|t| t.nombre == TABLA);
    t.ok_or_else(|| Error::Invalido("Falta la tabla de usuarios.".into()))
}

/// Crea la tabla si falta. Dice si ya hay algún usuario.
pub async fn preparar(b: &Base) -> Resultado<bool> {
    if tabla(b).await.is_err() {
        let r = b.ejecutar(sql::crear_tabla(b.motor(), &definicion(), &[])?).await;
        // Otro equipo pudo crearla a la vez.
        if r.is_err() && tabla(b).await.is_err() {
            r?;
        }
        let _ = b.ejecutar(Consulta::simple(format!("CREATE UNIQUE INDEX {TABLA}_unico ON {TABLA} (usuario)"))).await;
    }
    Ok(b.contar(sql::contar_todo(&tabla(b).await?)).await? > 0)
}

async fn todos(b: &Base) -> Resultado<Vec<Fila>> {
    let t = tabla(b).await?;
    b.filas(sql::todo(b.motor(), &t), &t.columnas).await
}

pub async fn listar(b: &Base) -> Resultado<Vec<Usuario>> {
    Ok(todos(b).await?.iter().map(de_fila).collect())
}

pub async fn entrar(b: &Base, usuario: &str, contrasena: &str) -> Resultado<Usuario> {
    let buscado = usuario.trim().to_lowercase();
    let fila = todos(b).await?.into_iter().find(|f| de_fila(f).usuario.to_lowercase() == buscado);
    let guardada = fila.as_ref().and_then(|f| f["clave"].as_str()).unwrap_or("");
    // El mismo aviso en todos los casos: no se dice qué usuarios existen.
    match fila.as_ref().map(de_fila) {
        Some(u) if u.activo && coincide(contrasena, guardada) => Ok(u),
        _ => Err(Error::Invalido("El usuario o la contraseña no son correctos.".into())),
    }
}

/// Crea o cambia un usuario. Siempre queda al menos una persona que administra.
pub async fn guardar(base: &Base, f: &Ficha) -> Resultado<Usuario> {
    let b = base.iniciar().await?;
    let r = guardar_en(&b, f).await;
    terminar(&b, r).await
}

async fn terminar<T>(b: &Base, r: Resultado<T>) -> Resultado<T> {
    match &r {
        Ok(_) => b.confirmar().await?,
        Err(_) => b.deshacer().await?,
    }
    r
}

async fn guardar_en(b: &Base, f: &Ficha) -> Resultado<Usuario> {
    let usuario = f.usuario.trim();
    if usuario.is_empty() || usuario.chars().any(char::is_whitespace) {
        return Err(Error::Invalido("Escribe un nombre de usuario sin espacios.".into()));
    }
    if f.rol.trim().is_empty() {
        return Err(Error::Invalido("Elige el rol del usuario.".into()));
    }
    let hay = listar(b).await?;
    if hay.iter().any(|u| Some(u.id) != f.id && u.usuario.to_lowercase() == usuario.to_lowercase()) {
        return Err(Error::Invalido(format!("Ya existe el usuario «{usuario}».")));
    }
    let mut v = json!({ "usuario": usuario, "nombre": f.nombre.trim(), "rol": f.rol, "activo": f.activo });
    if f.id.is_none() || !f.contrasena.is_empty() {
        v["clave"] = cifrar(&f.contrasena)?.into();
    }
    let v = v.as_object().cloned().unwrap_or_default();
    let t = tabla(b).await?;
    match f.id {
        None => {
            b.insertar_en(&t, &v).await?;
        }
        Some(id) => {
            b.ejecutar(sql::actualizar(b.motor(), &t, &id.into(), &v)?).await?;
        }
    }
    let ahora = listar(b).await?;
    con_administrador(&ahora)?;
    ahora.into_iter().find(|u| u.usuario == usuario).ok_or_else(|| Error::Invalido("El usuario ya no existe.".into()))
}

fn con_administrador(l: &[Usuario]) -> Resultado<()> {
    if l.iter().any(|u| u.activo && u.rol == ADMINISTRADOR) {
        return Ok(());
    }
    Err(Error::Invalido("Tiene que quedar al menos una persona activa que administre.".into()))
}

pub async fn eliminar(base: &Base, id: i64) -> Resultado<()> {
    let b = base.iniciar().await?;
    let r = async {
        let t = tabla(&b).await?;
        b.ejecutar(sql::eliminar(b.motor(), &t, &id.into())?).await?;
        con_administrador(&listar(&b).await?)
    }
    .await;
    terminar(&b, r).await
}

pub async fn cambiar_contrasena(b: &Base, usuario: &str, actual: &str, nueva: &str) -> Resultado<()> {
    let u = entrar(b, usuario, actual).await?;
    let v = json!({ "clave": cifrar(nueva)? }).as_object().cloned().unwrap_or_default();
    b.ejecutar(sql::actualizar(b.motor(), &tabla(b).await?, &u.id.into(), &v)?).await?;
    Ok(())
}
