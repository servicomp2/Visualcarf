//! ZIP con lo justo para Excel y Word: archivos pequeños, comprimidos y sin fecha.

use serde::Deserialize;

#[derive(Debug, Deserialize)]
#[derive(Clone, Default)]
pub struct Parte {
    pub ruta: String,
    #[serde(default)]
    pub texto: Option<String>,
    #[serde(default)]
    pub base64: Option<String>,
}

fn crc32(datos: &[u8]) -> u32 {
    let tabla: [u32; 256] = std::array::from_fn(|i| {
        (0..8).fold(i as u32, |c, _| if c & 1 == 1 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 })
    });
    !datos.iter().fold(!0, |c, b| tabla[((c ^ u32::from(*b)) & 255) as usize] ^ (c >> 8))
}

pub fn empaquetar(partes: &[Parte]) -> Result<Vec<u8>, String> {
    let grande = |_| "El archivo es demasiado grande.".to_string();
    let mut salida = Vec::new();
    let mut indice = Vec::new();
    for p in partes {
        let datos = match (&p.texto, &p.base64) {
            (Some(t), _) => t.as_bytes().to_vec(),
            (None, Some(b)) => crate::de_base64(b)?,
            (None, None) => Vec::new(),
        };
        let comprimido = miniz_oxide::deflate::compress_to_vec(&datos, 6);
        let mut comun = Vec::new();
        // Versión 2.0, nombres en UTF-8, deflate y 1 de enero de 1980.
        for n in [20u16, 0x0800, 8, 0, 0x21] {
            comun.extend(n.to_le_bytes());
        }
        comun.extend(crc32(&datos).to_le_bytes());
        comun.extend(u32::try_from(comprimido.len()).map_err(grande)?.to_le_bytes());
        comun.extend(u32::try_from(datos.len()).map_err(grande)?.to_le_bytes());
        comun.extend((p.ruta.len() as u16).to_le_bytes());
        comun.extend(0u16.to_le_bytes());
        let posicion = u32::try_from(salida.len()).map_err(grande)?;
        salida.extend(b"PK\x03\x04");
        salida.extend(&comun);
        salida.extend(p.ruta.as_bytes());
        salida.extend(comprimido);

        indice.extend(b"PK\x01\x02");
        indice.extend(20u16.to_le_bytes());
        indice.extend(&comun);
        indice.extend([0; 10]); // comentario, disco y atributos
        indice.extend(posicion.to_le_bytes());
        indice.extend(p.ruta.as_bytes());
    }
    let inicio = u32::try_from(salida.len()).map_err(grande)?;
    let cuantas = (partes.len() as u16).to_le_bytes();
    salida.extend(&indice);
    salida.extend(b"PK\x05\x06\0\0\0\0");
    salida.extend(cuantas);
    salida.extend(cuantas);
    salida.extend((indice.len() as u32).to_le_bytes());
    salida.extend(inicio.to_le_bytes());
    salida.extend([0; 2]);
    Ok(salida)
}
