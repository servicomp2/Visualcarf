//! Estado de la base: cuánto ocupa, si está sana y cómo reducirla.

use crate::estructura::sueltos;
use crate::guion::{Clase, Orden};
use crate::sql::{Consulta, id};
use crate::*;
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct Informacion {
    pub motor: Motor,
    pub version: String,
    pub bytes: i64,
}

impl Base {
    pub async fn informacion(&self) -> Resultado<Informacion> {
        let (version, bytes) = match self.motor() {
            Motor::Sqlite => ("SELECT sqlite_version()", "SELECT page_count * page_size FROM pragma_page_count, pragma_page_size"),
            Motor::Postgres => ("SELECT current_setting('server_version')", "SELECT pg_database_size(current_database())"),
            Motor::Mariadb => (
                "SELECT CAST(VERSION() AS CHAR)",
                "SELECT CAST(COALESCE(SUM(DATA_LENGTH + INDEX_LENGTH), 0) AS SIGNED) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()",
            ),
        };
        Ok(Informacion {
            motor: self.motor(),
            version: self.escalar(version.into()).await?.unwrap_or_default(),
            bytes: self.contar(Consulta::simple(bytes.into())).await?,
        })
    }

    /// Lo que esté mal, explicado. Vacío: todo correcto.
    pub async fn comprobar(&self) -> Resultado<Vec<String>> {
        let mut r = vec![];
        let tablas: Vec<Tabla> = self.esquema_completo().await?.into_iter().filter(|t| !t.vista).collect();
        let columna = |n: &str| Columna { nombre: n.into(), ..Columna::default() };
        match self.motor() {
            Motor::Sqlite => {
                let f = self.filas(Consulta::simple("SELECT integrity_check FROM pragma_integrity_check".into()), &[columna("m")]).await?;
                r.extend(f.iter().filter_map(|f| f["m"].as_str()).filter(|m| *m != "ok").map(|m| format!("Archivo dañado: {m}")));
            }
            Motor::Postgres => {
                let malos = "SELECT c.relname::text FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_namespace n ON n.oid = c.relnamespace
                             WHERE NOT i.indisvalid AND n.nspname = current_schema()";
                let f = self.filas(Consulta::simple(malos.into()), &[columna("m")]).await?;
                r.extend(f.iter().filter_map(|f| f["m"].as_str()).map(|m| format!("El índice «{m}» no terminó de crearse. Quítalo y créalo de nuevo.")));
            }
            Motor::Mariadb => {
                for t in &tablas {
                    let orden = Orden { sql: format!("CHECK TABLE {}", id(&t.nombre)), clase: Clase::Cambio };
                    for f in self.hacer_guion(&[orden], 1000).await?.into_iter().flat_map(|r| r.filas) {
                        let (clase, texto) = (f.get(2).cloned().flatten().unwrap_or_default(), f.get(3).cloned().flatten().unwrap_or_default());
                        if clase.eq_ignore_ascii_case("error") || (clase == "status" && texto != "OK" && !texto.contains("doesn't support")) {
                            r.push(format!("«{}»: {texto}", t.nombre));
                        }
                    }
                }
            }
        }
        for t in &tablas {
            for c in &t.columnas {
                let Some(otra) = &c.referencia else { continue };
                let Some(clave) = tablas.iter().find(|o| o.nombre == *otra).and_then(|o| o.clave().ok()) else {
                    r.push(format!("«{}.{}» está relacionado con «{otra}», que no existe.", t.nombre, c.nombre));
                    continue;
                };
                let n = self.contar(sueltos(&t.nombre, &c.nombre, otra, &clave.nombre)).await?;
                if n > 0 {
                    r.push(format!("{n} registros de «{}» tienen en «{}» un valor que no existe en «{otra}».", t.nombre, c.nombre));
                }
            }
        }
        let vistas: Vec<String> = self.esquema().await?.into_iter().filter(|t| t.vista).map(|t| t.nombre).collect();
        for c in self.consultas().await? {
            if !vistas.contains(&c.nombre) || self.probar_consulta(&c, 1).await.is_err() {
                r.push(format!("La consulta «{}» no funciona. Ábrela y revisa sus tablas y campos.", c.nombre));
            }
        }
        Ok(r)
    }

    /// Recupera el espacio que dejaron los registros borrados. En PostgreSQL y MariaDB cada tabla queda bloqueada mientras tanto.
    pub async fn compactar(&self) -> Resultado<()> {
        let suelta = |sql: String| Orden { sql, clase: Clase::Cambio };
        let tablas = self.esquema_completo().await?.into_iter().filter(|t| !t.vista);
        match self.motor() {
            Motor::Sqlite => {
                self.ejecutar(Consulta::simple("VACUUM".into())).await?;
                self.hacer_guion(&[suelta("PRAGMA optimize".into()), suelta("PRAGMA wal_checkpoint(TRUNCATE)".into())], 10).await?;
            }
            Motor::Postgres => {
                for t in tablas {
                    self.ejecutar(Consulta::simple(format!("VACUUM (FULL, ANALYZE) {}", id(&t.nombre)))).await?;
                }
            }
            Motor::Mariadb => {
                for t in tablas {
                    let r = self.hacer_guion(&[suelta(format!("OPTIMIZE TABLE {}", id(&t.nombre)))], 100).await?;
                    let fallo = r.into_iter().flat_map(|r| r.filas).find(|f| f.get(2).is_some_and(|c| c.as_deref().is_some_and(|c| c.eq_ignore_ascii_case("error"))));
                    if let Some(f) = fallo {
                        return Err(Error::Invalido(format!("«{}»: {}", t.nombre, f.get(3).cloned().flatten().unwrap_or_default())));
                    }
                }
            }
        }
        Ok(())
    }
}
