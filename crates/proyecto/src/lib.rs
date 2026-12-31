//! Empaquetado de un proyecto dentro del ejecutable del motor.
//!
//! El ejecutable final es el motor ya compilado, seguido del proyecto en JSON, su longitud
//! (8 bytes, little endian) y una marca. Así se genera una aplicación para cualquier
//! plataforma sin necesitar un compilador.

use serde_json::Value;
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::Path;

#[cfg(feature = "iconos")]
pub mod instaladores;
#[cfg(feature = "iconos")]
mod windows;

const MARCA: &[u8; 16] = b"VCARF-PROYECTO-1";
const PIE: u64 = 24;
const MAXIMO: u64 = 256 * 1024 * 1024;

fn dañado(m: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, m)
}

/// Crea `destino` con el motor y el proyecto dentro.
pub fn empaquetar(motor: &Path, proyecto: &Value, destino: &Path) -> io::Result<u64> {
    if leer(motor)?.is_some() {
        return Err(dañado("El motor ya contiene un proyecto."));
    }
    let json = serde_json::to_vec(proyecto)?;
    // Se escribe aparte y se renombra para no dejar un ejecutable a medias.
    let temporal = destino.with_extension("vcarf-tmp");
    let resultado = (|| {
        std::fs::copy(motor, &temporal)?;
        #[cfg(feature = "iconos")]
        if motor.extension().is_some_and(|e| e == "exe") {
            windows::personalizar(&temporal, proyecto)?;
        }
        let mut f = File::options().append(true).open(&temporal)?;
        f.write_all(&json)?;
        f.write_all(&(json.len() as u64).to_le_bytes())?;
        f.write_all(MARCA)?;
        f.sync_all()?;
        drop(f);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&temporal, std::fs::Permissions::from_mode(0o755))?;
        }
        std::fs::rename(&temporal, destino)?;
        Ok(std::fs::metadata(destino)?.len())
    })();
    if resultado.is_err() {
        let _ = std::fs::remove_file(&temporal);
    }
    resultado
}

/// Lee el proyecto incluido en un ejecutable, si lo hay.
pub fn leer(ejecutable: &Path) -> io::Result<Option<Value>> {
    let mut f = File::open(ejecutable)?;
    let total = f.metadata()?.len();
    if total < PIE {
        return Ok(None);
    }
    f.seek(SeekFrom::Start(total - PIE))?;
    let mut pie = [0u8; PIE as usize];
    f.read_exact(&mut pie)?;
    if &pie[8..] != MARCA {
        return Ok(None);
    }
    let largo = u64::from_le_bytes(pie[..8].try_into().unwrap());
    if largo > MAXIMO || largo > total - PIE {
        return Err(dañado("El proyecto incluido en la aplicación está dañado."));
    }
    f.seek(SeekFrom::Start(total - PIE - largo))?;
    let mut json = vec![0; largo as usize];
    f.read_exact(&mut json)?;
    Ok(Some(serde_json::from_slice(&json)?))
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    #[test]
    fn ida_y_vuelta() {
        let dir = std::env::temp_dir().join(format!("vcarf-proyecto-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (motor, app) = (dir.join("motor"), dir.join("app"));
        std::fs::write(&motor, vec![7u8; 5000]).unwrap();
        let proyecto = json!({"nombre": "Ventas ñ", "formularios": []});
        assert!(leer(&motor).unwrap().is_none());
        let bytes = empaquetar(&motor, &proyecto, &app).unwrap();
        assert!(bytes > 5000);
        assert_eq!(leer(&app).unwrap().unwrap(), proyecto);
        assert!(empaquetar(&app, &proyecto, &dir.join("otra")).is_err());

        let mut roto = std::fs::read(&app).unwrap();
        let n = roto.len();
        roto[n - 24..n - 16].copy_from_slice(&u64::MAX.to_le_bytes());
        std::fs::write(&app, roto).unwrap();
        assert!(leer(&app).is_err());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
