//! Cambios de muchos registros a la vez: editar y pegar en la rejilla, importar y exportar.

use crate::interpretar::{Formato, deducir_formato, deducir_tipo, interpretar};
use crate::respaldo::{adaptar, en_orden, leer, por_dependencia, tanda};
use crate::sql::{self, Repetidos, id};
use crate::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Los fallos que se enseñan: con más, el archivo no corresponde a la tabla.
const FALLOS: usize = 100;

#[derive(Debug, Clone, Serialize)]
pub struct Fallo {
    /// La primera es la 1.
    pub fila: usize,
    pub campo: Option<String>,
    pub motivo: String,
}

#[derive(Debug, Default, Serialize)]
pub struct Interpretado {
    pub filas: Vec<Vec<Value>>,
    pub fallos: Vec<Fallo>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Cambios {
    pub borrar: Vec<Value>,
    pub cambiar: Vec<Cambiado>,
    pub anadir: Vec<Fila>,
}

#[derive(Debug, Deserialize)]
pub struct Cambiado {
    pub clave: Value,
    pub valores: Fila,
}

#[derive(Debug, Deserialize)]
pub struct Importacion {
    pub tabla: String,
    /// Crea antes esta tabla.
    #[serde(default)]
    pub nueva: Option<Tabla>,
    /// A qué campo va cada columna de `filas`.
    pub columnas: Vec<String>,
    pub filas: Vec<Vec<Value>>,
    #[serde(default)]
    pub formato: Formato,
    #[serde(default)]
    pub repetidos: Repetidos,
}

#[derive(Debug, Default, Serialize)]
pub struct Importado {
    /// Con fallos no se guarda nada.
    pub fallos: Vec<Fallo>,
    pub leidos: usize,
    pub anadidos: i64,
}

pub fn tipos(filas: &[Vec<Value>], columnas: usize) -> Vec<Tipo> {
    (0..columnas).map(|i| deducir_tipo(filas.iter().filter_map(move |f| f.get(i)))).collect()
}

fn leer_filas(columnas: &[&Columna], filas: &[Vec<Value>], formato: Formato, obligar: bool) -> Interpretado {
    let formatos: Vec<Formato> =
        columnas.iter().enumerate().map(|(i, c)| deducir_formato(formato, c.tipo, filas.iter().filter_map(move |f| f.get(i)))).collect();
    let mut r = Interpretado::default();
    for (n, f) in filas.iter().enumerate() {
        let mut leida = vec![];
        for (i, c) in columnas.iter().enumerate() {
            let v = interpretar(c, f.get(i).unwrap_or(&Value::Null), formatos[i]);
            let v = v.and_then(|v| {
                let falta = obligar && c.obligatoria && !c.automatica && c.predeterminado.is_none() && v.is_null();
                if falta { Err("Falta el valor, que es obligatorio.".to_string()) } else { Ok(v) }
            });
            leida.push(v.unwrap_or_else(|motivo| {
                if r.fallos.len() < FALLOS {
                    r.fallos.push(Fallo { fila: n + 1, campo: Some(c.nombre.clone()), motivo });
                }
                Value::Null
            }));
        }
        r.filas.push(leida);
    }
    r
}

impl Base {
    /// Entiende lo pegado desde otra aplicación, sin guardarlo.
    pub async fn interpretar_filas(&self, tabla: &str, columnas: &[String], filas: &[Vec<Value>], formato: Formato) -> Resultado<Interpretado> {
        let t = self.tabla(tabla).await?;
        let c = columnas.iter().map(|n| t.columna(n)).collect::<Resultado<Vec<_>>>()?;
        Ok(leer_filas(&c, filas, formato, false))
    }

    /// Hace todos los cambios o ninguno.
    pub async fn aplicar(&self, tabla: &str, cambios: &Cambios) -> Resultado<()> {
        self.solo_tabla(tabla).await?;
        let b = self.iniciar().await?;
        let r = async {
            for clave in &cambios.borrar {
                b.eliminar(tabla, clave).await?;
            }
            for c in &cambios.cambiar {
                b.actualizar(tabla, &c.clave, &c.valores).await?;
            }
            for (i, f) in cambios.anadir.iter().enumerate() {
                let r = b.insertar(tabla, f).await;
                r.map_err(|e| if cambios.anadir.len() > 1 { Error::Invalido(format!("Registro nuevo {}: {e}", i + 1)) } else { e })?;
            }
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

    /// Todos los registros que cumplen el filtro.
    pub async fn listar_todo(&self, tabla: &str, filtro: &Filtro) -> Resultado<Vec<Fila>> {
        let t = self.tabla(tabla).await?;
        self.filas(sql::listar_todo(self.motor(), &t, filtro)?, &t.columnas).await
    }

    pub async fn importar(&self, i: &Importacion) -> Resultado<Importado> {
        // La tabla nueva se quita si no llega a llenarse.
        if let Some(t) = &i.nueva {
            self.crear_tabla(t).await?;
        }
        let r = self.llenar(i).await;
        if i.nueva.is_some() && r.as_ref().map_or(true, |r| !r.fallos.is_empty()) {
            self.eliminar_tabla(&i.tabla).await?;
        }
        r
    }

    async fn llenar(&self, i: &Importacion) -> Resultado<Importado> {
        let t = self.solo_tabla(&i.tabla).await?;
        let columnas = i.columnas.iter().map(|n| t.columna(n)).collect::<Resultado<Vec<_>>>()?;
        if columnas.is_empty() {
            return Err(Error::Invalido("Elige al menos un campo de destino.".into()));
        }
        if let Some(c) = columnas.iter().enumerate().find(|(k, c)| columnas[..*k].iter().any(|o| o.nombre == c.nombre)) {
            return Err(Error::Invalido(format!("«{}» recibe dos columnas del archivo.", c.1.nombre)));
        }
        let falta = t.columnas.iter().find(|c| c.obligatoria && !c.automatica && c.predeterminado.is_none() && !columnas.iter().any(|o| o.nombre == c.nombre));
        if let Some(c) = falta {
            return Err(Error::Invalido(format!("«{}» es obligatorio: indica qué columna del archivo lo llena.", c.nombre)));
        }
        if i.repetidos != Repetidos::Fallar && !columnas.iter().any(|c| c.clave) {
            return Err(Error::Invalido("Para reconocer los registros repetidos, el archivo debe traer el campo clave.".into()));
        }
        let leidas = leer_filas(&columnas, &i.filas, i.formato, true);
        if !leidas.fallos.is_empty() {
            return Ok(Importado { fallos: leidas.fallos, leidos: i.filas.len(), anadidos: 0 });
        }
        let antes = self.contar(sql::contar_todo(&t)).await?;
        let b = self.iniciar().await?;
        let fallos = match b.llenar_dentro(&t, &columnas, &leidas.filas, i.repetidos).await {
            Ok(f) if f.is_empty() => b.ajustar_contador(&t).await.map(|_| f),
            r => r,
        };
        match fallos {
            Ok(f) if f.is_empty() => b.confirmar().await?,
            Ok(fallos) => {
                b.deshacer().await?;
                return Ok(Importado { fallos, leidos: i.filas.len(), anadidos: 0 });
            }
            Err(e) => {
                b.deshacer().await?;
                return Err(e);
            }
        }
        let despues = self.contar(sql::contar_todo(&t)).await?;
        Ok(Importado { fallos: vec![], leidos: i.filas.len(), anadidos: despues - antes })
    }

    async fn llenar_dentro(&self, t: &Tabla, columnas: &[&Columna], filas: &[Vec<Value>], repetidos: Repetidos) -> Resultado<Vec<Fallo>> {
        let por_tanda = tanda(columnas.len());
        let mut fallos = vec![];
        for (n, parte) in filas.chunks(por_tanda).enumerate() {
            // Después de un fallo ya no se guardará nada: solo se buscan los demás.
            if self.ejecutar(sql::insertar_varias(self.motor(), t, columnas, parte, repetidos, false)?).await.is_ok() {
                continue;
            }
            for (k, f) in parte.iter().enumerate() {
                let una = sql::insertar_varias(self.motor(), t, columnas, std::slice::from_ref(f), repetidos, false)?;
                if let Err(e) = self.ejecutar(una).await {
                    fallos.push(Fallo { fila: n * por_tanda + k + 1, campo: None, motivo: e.to_string() });
                    if fallos.len() == FALLOS {
                        return Ok(fallos);
                    }
                }
            }
        }
        Ok(fallos)
    }

    /// Órdenes que crean las tablas y sus registros en cualquiera de los motores. Sin tablas indicadas, todas.
    pub async fn exportar_sql(&self, tablas: &[String], destino: Motor, estructura: bool, registros: bool) -> Resultado<String> {
        let b = self.iniciar().await?;
        let r = leer(&b).await;
        b.deshacer().await?;
        let mut contenido = r?;
        contenido.tablas.retain(|g| !g.tabla.nombre.starts_with(RESERVADAS) && (tablas.is_empty() || tablas.contains(&g.tabla.nombre)));
        let mut s = String::from("-- Exportado con VisualCarf\n");
        if destino == Motor::Mariadb {
            s.push_str("SET SESSION sql_mode = CONCAT(@@sql_mode, ',ANSI_QUOTES');\n");
        }
        let mut hechas: Vec<Tabla> = vec![];
        for g in en_orden(contenido.tablas)? {
            let mut t = adaptar(&g.tabla, Some(self.motor()), destino);
            // Una relación con una tabla que no se exporta no se podría crear.
            for c in &mut t.columnas {
                if c.referencia.as_ref().is_some_and(|r| *r != t.nombre && !hechas.iter().any(|h| h.nombre == *r)) {
                    c.referencia = None;
                }
            }
            if estructura {
                s.push_str(&format!("\n{};\n", sql::crear_tabla(destino, &t, &hechas)?.sql));
                for i in t.indices.iter().filter(|i| !i.especial) {
                    s.push_str(&format!("{};\n", sql::crear_indice(destino, &t, i)?.sql));
                }
            }
            if registros && !g.filas.is_empty() {
                let campos: Vec<_> = t.columnas.iter().map(|c| id(&c.nombre)).collect();
                let campos = campos.join(", ");
                for parte in por_dependencia(&t, g.filas)?.chunks(100) {
                    let filas = parte
                        .iter()
                        .map(|f| {
                            let v = t.columnas.iter().zip(f).map(|(c, v)| sql::valor_literal(destino, c, v)).collect::<Resultado<Vec<_>>>()?;
                            Ok(format!("({})", v.join(", ")))
                        })
                        .collect::<Resultado<Vec<_>>>()?;
                    s.push_str(&format!("INSERT INTO {} ({campos}) VALUES\n  {};\n", id(&t.nombre), filas.join(",\n  ")));
                }
                if let (Motor::Postgres, Some(c)) = (destino, t.columnas.iter().find(|c| c.automatica)) {
                    s.push_str(&format!("{};\n", sql::ajustar_contador(&t, c)));
                }
            }
            hechas.push(t);
        }
        Ok(s)
    }
}
