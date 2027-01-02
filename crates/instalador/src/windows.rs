#[path = "asistente.rs"]
mod asistente;

use serde_json::{Value, json};
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom, Write};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use windows::Win32::Foundation::ERROR_SUCCESS;
use windows::Win32::System::Com::{CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemFree, IPersistFile};
use windows::Win32::System::Registry::{
    HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, REG_DWORD, REG_SZ, RRF_RT_REG_SZ, RegDeleteTreeW, RegGetValueW, RegSetKeyValueW,
};
use windows::Win32::UI::Shell::{FOLDERID_Desktop, FOLDERID_LocalAppData, FOLDERID_Programs, IShellLinkW, KF_FLAG_CREATE, SHGetKnownFolderPath, ShellLink};
use windows::Win32::UI::WindowsAndMessaging::{
    IDOK, IDRETRY, IDYES, MB_ICONERROR, MB_ICONINFORMATION, MB_ICONQUESTION, MB_OK, MB_RETRYCANCEL, MB_SETFOREGROUND, MB_YESNO,
    MESSAGEBOX_STYLE, MessageBoxW,
};
use windows::core::{GUID, HSTRING, Interface, PCWSTR};

const MARCA: &[u8; 16] = b"VCARF-INSTALA-01";
const FICHA: &str = "aplicacion.json";
const QUITAR: &str = "desinstalar.exe";
const DESINSTALAR: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";
/// Página de Microsoft con el componente que enseña las ventanas. Windows 11 ya lo trae.
const WEBVIEW2: &str = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

type R<T> = Result<T, String>;

struct Avisos {
    callado: bool,
    titulo: String,
}
impl Avisos {
    fn caja(&self, texto: &str, estilo: MESSAGEBOX_STYLE) -> i32 {
        unsafe { MessageBoxW(None, &HSTRING::from(texto), &HSTRING::from(&self.titulo), estilo | MB_SETFOREGROUND).0 }
    }
    fn pregunta(&self, texto: &str) -> bool {
        self.callado || self.caja(texto, MB_YESNO | MB_ICONQUESTION) == IDYES.0
    }
    fn informa(&self, texto: &str) {
        if !self.callado {
            let _ = self.caja(texto, MB_OK | MB_ICONINFORMATION) == IDOK.0;
        }
    }
    fn falla(&self, texto: &str) -> ! {
        if self.callado {
            eprintln!("{texto}");
        } else {
            self.caja(texto, MB_OK | MB_ICONERROR);
        }
        std::process::exit(1)
    }
}

pub fn main() {
    let argumentos: Vec<_> = std::env::args_os().skip(1).collect();
    let callado = argumentos.iter().any(|a| a.eq_ignore_ascii_case("/s"));
    let mut avisos = Avisos { callado, titulo: "Instalador".into() };
    let _ = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
    let quitar = argumentos.iter().position(|a| a == "--quitar").and_then(|i| argumentos.get(i + 1));
    let hecho = if let Some(carpeta) = quitar {
        desinstalar(Path::new(carpeta), &mut avisos)
    } else {
        match carga() {
            Ok(Some(tar)) => instalar(tar, &argumentos, &mut avisos),
            Ok(None) => preparar_salida(&mut avisos),
            Err(e) => Err(e),
        }
    };
    if let Err(e) = hecho {
        avisos.falla(&e);
    }
}

/// La aplicación que lleva dentro, si es un instalador.
fn carga() -> R<Option<Vec<u8>>> {
    let roto = || "El instalador está incompleto. Vuelve a descargarlo.".to_string();
    let mut f = File::open(std::env::current_exe().map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let total = f.metadata().map_err(|e| e.to_string())?.len();
    let mut pie = [0u8; 24];
    f.seek(SeekFrom::End(-24)).and_then(|_| f.read_exact(&mut pie)).map_err(|_| roto())?;
    if &pie[8..] != MARCA {
        return Ok(None);
    }
    let largo = u64::from_le_bytes(pie[..8].try_into().unwrap());
    if largo > total - 24 {
        return Err(roto());
    }
    let mut datos = vec![0; largo as usize];
    f.seek(SeekFrom::Start(total - 24 - largo)).and_then(|_| f.read_exact(&mut datos)).map_err(|_| roto())?;
    Ok(Some(datos))
}

fn carpeta_de(id: &GUID) -> R<PathBuf> {
    unsafe {
        let p = SHGetKnownFolderPath(id, KF_FLAG_CREATE, None).map_err(|e| format!("No se encontró una carpeta de Windows: {e}"))?;
        let ruta = PathBuf::from(p.to_string().map_err(|e| e.to_string())?);
        CoTaskMemFree(Some(p.0 as *const _));
        Ok(ruta)
    }
}

fn leer_ficha(carpeta: &Path) -> Option<Value> {
    serde_json::from_slice(&fs::read(carpeta.join(FICHA)).ok()?).ok()
}

/// Un nombre que se puede usar en un archivo de Windows.
fn para_archivo(nombre: &str) -> String {
    let limpio: String = nombre.chars().map(|c| if c.is_control() || r#"<>:"/\|?*"#.contains(c) { ' ' } else { c }).collect();
    let limpio = limpio.trim().trim_end_matches('.');
    if limpio.is_empty() { "Aplicación".into() } else { limpio.into() }
}

/// Lo que se va a instalar y dónde.
#[derive(Clone)]
struct Plan {
    archivos: std::sync::Arc<Vec<(String, Vec<u8>)>>,
    ficha: Value,
    id: String,
    nombre: String,
    version: String,
    archivo: String,
    autor: String,
    condiciones: String,
    destino: PathBuf,
    version_anterior: Option<String>,
    menu: bool,
    escritorio: bool,
}

fn es_segura(s: &str) -> bool {
    !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

impl Plan {
    fn leer(datos: &[u8]) -> R<Self> {
        let dañado = || "El instalador está dañado. Vuelve a descargarlo.".to_string();
        let mut archivos: Vec<(String, Vec<u8>)> = vec![];
        let mut tar = tar::Archive::new(flate2::read::GzDecoder::new(datos));
        for entrada in tar.entries().map_err(|_| dañado())? {
            let mut entrada = entrada.map_err(|_| dañado())?;
            let nombre = entrada.path().map_err(|_| dañado())?.to_string_lossy().into_owned();
            // Todo va suelto en una carpeta: una ruta aquí solo puede ser un engaño.
            if nombre.contains(['/', '\\', ':']) || nombre.starts_with('.') {
                return Err(dañado());
            }
            let mut b = vec![];
            entrada.read_to_end(&mut b).map_err(|_| dañado())?;
            archivos.push((nombre, b));
        }
        let ficha: Value = archivos.iter().find(|(n, _)| n == FICHA).and_then(|(_, b)| serde_json::from_slice(b).ok()).ok_or_else(dañado)?;
        let de = |k: &str| ficha[k].as_str().unwrap_or_default().to_string();
        let (id, archivo) = (de("id"), de("archivo"));
        if !es_segura(&id) || !es_segura(&archivo) {
            return Err(dañado());
        }
        // El desinstalador es este programa sin la aplicación dentro.
        let propio = std::env::current_exe().and_then(fs::read).map_err(|e| e.to_string())?;
        archivos.push((QUITAR.into(), propio[..propio.len() - 24 - datos.len()].to_vec()));

        // Si ya está instalada, sigue en su carpeta, aunque no sea la de costumbre.
        let suya = |d: &Path| leer_ficha(d).filter(|f| f["id"] == ficha["id"]);
        let programas = carpeta_de(&FOLDERID_LocalAppData)?.join("Programs");
        let costumbre = [programas.join(&archivo), programas.join(format!("{archivo}-{}", &id[..id.len().min(8)]))];
        let instalada = leer_registro(HKEY_CURRENT_USER, &format!(r"{DESINSTALAR}\VisualCarf-{id}"), "InstallLocation").map(PathBuf::from);
        let encontrada = instalada.into_iter().chain(costumbre.clone()).find_map(|d| suya(&d).map(|f| (d, f)));
        let quedan = |i: usize| encontrada.as_ref().is_none_or(|(_, a)| a["accesos"][i].as_str().is_some_and(|r| Path::new(r).exists()));
        Ok(Self {
            // Al actualizar no vuelve a aparecer un acceso que la persona quitó.
            menu: quedan(0),
            escritorio: quedan(1),
            version_anterior: encontrada.as_ref().map(|(_, a)| a["version"].as_str().unwrap_or_default().to_string()),
            // Otra aplicación puede llamarse igual.
            destino: encontrada.map(|(d, _)| d).unwrap_or_else(|| costumbre[usize::from(costumbre[0].exists())].clone()),
            nombre: de("nombre"),
            version: de("version"),
            autor: de("autor"),
            condiciones: de("condiciones"),
            archivos: archivos.into(),
            id,
            archivo,
            ficha,
        })
    }
    fn bytes(&self) -> u64 {
        self.archivos.iter().map(|(_, b)| b.len() as u64).sum()
    }
    fn ejecutable(&self) -> PathBuf {
        self.destino.join(format!("{}.exe", self.archivo))
    }

    /// Comprueba una carpeta escrita o elegida. Si ya tiene otras cosas, se crea una dentro: al quitar la aplicación no se mezclan.
    fn elegir(&mut self, carpeta: &str) -> R<()> {
        let mut d = PathBuf::from(carpeta);
        if carpeta.is_empty() || !d.is_absolute() || carpeta.chars().skip(2).any(|c| r#"<>:"|?*"#.contains(c) || c.is_control()) {
            return Err("Escribe la ruta completa de una carpeta, como C:\\Aplicaciones.".into());
        }
        if d.is_file() {
            return Err("Eso es un archivo. Elige una carpeta.".into());
        }
        let con_cosas = |d: &Path| fs::read_dir(d).is_ok_and(|mut l| l.next().is_some());
        let mia = |d: &Path| leer_ficha(d).is_some_and(|f| f["id"] == self.ficha["id"]);
        if con_cosas(&d) && !mia(&d) {
            d = d.join(&self.archivo);
            if con_cosas(&d) && !mia(&d) {
                return Err(format!("En «{}» ya hay otras cosas. Elige otra carpeta.", d.display()));
            }
        }
        // Se prueba a escribir: así se sabe ahora y no a mitad de la copia.
        let primera = d.ancestors().take_while(|a| !a.exists()).last().map(Path::to_path_buf);
        let prueba = d.join("prueba.vcarf-tmp");
        let hecho = fs::create_dir_all(&d).and_then(|_| fs::write(&prueba, b"")).and_then(|_| fs::remove_file(&prueba));
        if let Some(p) = primera {
            // Solo se quitan las carpetas que se acaban de crear, y están vacías.
            for a in d.ancestors().take_while(|a| a.starts_with(&p)) {
                let _ = fs::remove_dir(a);
            }
        }
        hecho.map_err(|_| "No tienes permiso para instalar en esa carpeta. Elige otra, por ejemplo una dentro de tu carpeta personal.".to_string())?;
        self.destino = d;
        Ok(())
    }

    /// Instala. Cuenta cómo va, de 0 a 100.
    fn hacer(&self, avance: &mut dyn FnMut(u32, &str)) -> R<()> {
        let anterior = leer_ficha(&self.destino);
        fs::create_dir_all(&self.destino).map_err(|e| format!("No se pudo crear la carpeta «{}»: {e}", self.destino.display()))?;
        copiar(&self.destino, &self.archivos, avance).map_err(|e| format!("No se pudo copiar la aplicación.\n\n{e}"))?;
        avance(92, "Creando los accesos directos…");
        let ejecutable = self.ejecutable();
        let acceso = format!("{}.lnk", para_archivo(&self.nombre));
        let menu = carpeta_de(&FOLDERID_Programs)?.join(&acceso);
        let escritorio = carpeta_de(&FOLDERID_Desktop)?.join(&acceso);
        // Si cambió de nombre, no quedan los accesos de antes.
        if let Some(a) = &anterior {
            borrar_accesos(a);
        }
        for (si, ruta) in [(self.menu, &menu), (self.escritorio, &escritorio)] {
            if si {
                enlazar(ruta, &ejecutable, &self.nombre)?;
            }
        }
        avance(96, "Anotando la aplicación en Windows…");
        let mut completa = self.ficha.clone();
        completa["archivos"] = json!(self.archivos.iter().map(|(n, _)| n).collect::<Vec<_>>());
        completa["accesos"] = json!([menu.to_string_lossy(), escritorio.to_string_lossy()]);
        fs::write(self.destino.join(FICHA), serde_json::to_vec(&completa).unwrap()).map_err(|e| e.to_string())?;
        self.anotar()?;
        avance(100, "Terminado");
        Ok(())
    }
}

fn instalar(datos: Vec<u8>, argumentos: &[std::ffi::OsString], avisos: &mut Avisos) -> R<()> {
    let mut plan = Plan::leer(&datos)?;
    avisos.titulo = plan.nombre.clone();
    // «/D=C:\carpeta», como en otros instaladores.
    if let Some(d) = argumentos.iter().filter_map(|a| a.to_str()).find_map(|a| a.strip_prefix("/D=").or_else(|| a.strip_prefix("/d="))) {
        if plan.version_anterior.is_none() {
            plan.elegir(d)?;
        }
    }
    if avisos.callado { plan.hacer(&mut |_, _| {}) } else { asistente::abrir(plan, avisos) }
}

/// Primero se escribe todo aparte: si algo falla, sigue la versión anterior.
fn copiar(destino: &Path, archivos: &[(String, Vec<u8>)], avance: &mut dyn FnMut(u32, &str)) -> R<()> {
    let nuevo = |n: &str| destino.join(format!("{n}.nuevo"));
    let hecho = (|| {
        let total = archivos.iter().map(|(_, b)| b.len()).sum::<usize>().max(1);
        let mut van = 0;
        for (n, b) in archivos {
            let mal = |e| format!("{n}: {e}");
            let mut f = File::create(nuevo(n)).map_err(mal)?;
            for trozo in b.chunks(256 * 1024) {
                f.write_all(trozo).map_err(mal)?;
                van += trozo.len();
                avance((van * 90 / total) as u32, &destino.join(n).to_string_lossy());
            }
        }
        // El programa va primero: es el único que puede estar en uso.
        let mut orden: Vec<_> = archivos.iter().map(|(n, _)| n).collect();
        orden.sort_by_key(|n| !n.ends_with(".exe") || *n == QUITAR);
        for n in orden {
            fs::rename(nuevo(n), destino.join(n)).map_err(|e| format!("{n}: {e}"))?;
        }
        Ok(())
    })();
    if hecho.is_err() {
        for (n, _) in archivos {
            let _ = fs::remove_file(nuevo(n));
        }
    }
    hecho
}

fn enlazar(acceso: &Path, ejecutable: &Path, nombre: &str) -> R<()> {
    (|| unsafe {
        let e: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        e.SetPath(&HSTRING::from(ejecutable))?;
        e.SetWorkingDirectory(&HSTRING::from(ejecutable.parent().unwrap()))?;
        e.SetDescription(&HSTRING::from(nombre))?;
        e.cast::<IPersistFile>()?.Save(&HSTRING::from(acceso), true)
    })()
    .map_err(|e: windows::core::Error| format!("No se pudo crear el acceso directo: {e}"))
}
fn borrar_accesos(ficha: &Value) {
    for a in ficha["accesos"].as_array().into_iter().flatten().filter_map(Value::as_str) {
        if a.ends_with(".lnk") {
            let _ = fs::remove_file(a);
        }
    }
}

fn poner(clave: &str, nombre: &str, valor: &str) -> R<()> {
    let v: Vec<u16> = std::ffi::OsStr::new(valor).encode_wide().chain([0]).collect();
    let r = unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(clave), &HSTRING::from(nombre), REG_SZ.0, Some(v.as_ptr() as *const _), (v.len() * 2) as u32) };
    if r == ERROR_SUCCESS { Ok(()) } else { Err(format!("No se pudo anotar la aplicación en Windows ({}).", r.0)) }
}
impl Plan {
    /// La añade a «Aplicaciones instaladas» de Windows.
    fn anotar(&self) -> R<()> {
        let clave = format!(r"{DESINSTALAR}\VisualCarf-{}", self.id);
        let quitar = format!("\"{}\"", self.destino.join(QUITAR).display());
        let web = self.ficha["web"].as_str().unwrap_or_default();
        for (n, v) in [
            ("DisplayName", self.nombre.as_str()),
            ("DisplayVersion", &self.version),
            ("DisplayIcon", &self.ejecutable().to_string_lossy()),
            ("InstallLocation", &self.destino.to_string_lossy()),
            ("UninstallString", &quitar),
            ("QuietUninstallString", &format!("{quitar} /S")),
            ("Publisher", if self.autor.is_empty() { &self.nombre } else { &self.autor }),
            ("URLInfoAbout", web),
        ] {
            if !v.is_empty() {
                poner(&clave, n, v)?;
            }
        }
        for (n, v) in [("EstimatedSize", (self.bytes() / 1024) as u32), ("NoModify", 1), ("NoRepair", 1)] {
            unsafe {
                let _ = RegSetKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(&clave), &HSTRING::from(n), REG_DWORD.0, Some(&v as *const u32 as *const _), 4);
            }
        }
        Ok(())
    }
}
fn leer_registro(raiz: HKEY, clave: &str, nombre: &str) -> Option<String> {
    let mut b = [0u16; 1024];
    let mut n = size_of_val(&b) as u32;
    let r = unsafe { RegGetValueW(raiz, &HSTRING::from(clave), &HSTRING::from(nombre), RRF_RT_REG_SZ, None, Some(b.as_mut_ptr() as *mut _), Some(&mut n)) };
    if r == ERROR_SUCCESS { unsafe { PCWSTR(b.as_ptr()).to_string() }.ok() } else { None }
}

fn hay_webview2() -> bool {
    let clave = r"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
    let version = |raiz, rama: &str| leer_registro(raiz, &format!(r"{rama}\{clave}"), "pv").is_some_and(|v| !v.is_empty() && v != "0.0.0.0");
    version(HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node") || version(HKEY_LOCAL_MACHINE, "SOFTWARE") || version(HKEY_CURRENT_USER, "Software")
}

/// Un programa no puede borrarse a sí mismo: sigue desde una copia temporal.
fn preparar_salida(avisos: &mut Avisos) -> R<()> {
    let propio = std::env::current_exe().map_err(|e| e.to_string())?;
    let carpeta = propio.parent().ok_or("No se encontró la aplicación.")?;
    let ficha = leer_ficha(carpeta).ok_or("Aquí no hay ninguna aplicación que quitar.")?;
    let nombre = ficha["nombre"].as_str().unwrap_or("la aplicación");
    avisos.titulo = nombre.into();
    if !avisos.pregunta(&format!("¿Quitar «{nombre}» de este equipo?\n\nTus datos se conservan, por si la vuelves a instalar.")) {
        return Ok(());
    }
    let copia = std::env::temp_dir().join(format!("quitar-{}.exe", std::process::id()));
    fs::copy(&propio, &copia).map_err(|e| format!("No se pudo empezar: {e}"))?;
    let mut orden = Command::new(copia);
    orden.arg("--quitar").arg(carpeta).current_dir(std::env::temp_dir());
    if avisos.callado {
        orden.arg("/S");
    }
    orden.spawn().map(|_| ()).map_err(|e| format!("No se pudo empezar: {e}"))
}

fn desinstalar(carpeta: &Path, avisos: &mut Avisos) -> R<()> {
    let ficha = leer_ficha(carpeta).ok_or("Aquí no hay ninguna aplicación que quitar.")?;
    let nombre = ficha["nombre"].as_str().unwrap_or("La aplicación").to_string();
    avisos.titulo = nombre.clone();
    // Solo se borra lo que se instaló; lo demás que haya en la carpeta se queda.
    let mut archivos: Vec<&str> = ficha["archivos"].as_array().into_iter().flatten().filter_map(Value::as_str).filter(|n| !n.contains(['/', '\\', ':'])).collect();
    archivos.sort_by_key(|n| *n == FICHA);
    for n in archivos {
        let ruta = carpeta.join(n);
        let mut intentos = 0;
        while let Err(e) = fs::remove_file(&ruta) {
            if e.kind() == std::io::ErrorKind::NotFound {
                break;
            }
            // El primer programa aún puede estar cerrándose.
            intentos += 1;
            if intentos < 25 {
                std::thread::sleep(std::time::Duration::from_millis(200));
            } else if avisos.callado || avisos.caja(&format!("No se pudo borrar «{n}». Si «{nombre}» está abierta, ciérrala."), MB_RETRYCANCEL | MB_ICONERROR) != IDRETRY.0 {
                return Err(format!("«{nombre}» no se quitó del todo."));
            } else {
                intentos = 0;
            }
        }
    }
    borrar_accesos(&ficha);
    if let Some(id) = ficha["id"].as_str().filter(|i| !i.is_empty() && i.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')) {
        let _ = unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(format!(r"{DESINSTALAR}\VisualCarf-{id}"))) };
    }
    let _ = fs::remove_dir(carpeta);
    avisos.informa(&format!("«{nombre}» se ha quitado de este equipo."));
    Ok(())
}
