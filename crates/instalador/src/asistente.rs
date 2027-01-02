//! Las ventanas del instalador: bienvenida, condiciones, carpeta, accesos directos, resumen, avance y final.
//! Usa el asistente propio de Windows, que ya sabe ir adelante y atrás: por eso el programa pesa tan poco.

use super::{Avisos, Plan, R, WEBVIEW2, hay_webview2};
use std::cell::{Cell, RefCell};
use std::path::{Path, PathBuf};
use std::process::Command;
use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, WPARAM};
use windows::Win32::Graphics::Gdi::{
    CreateCompatibleBitmap, CreateCompatibleDC, CreateFontIndirectW, DeleteDC, FillRect, GetDC, GetObjectW, GetStockObject, HBITMAP, HBRUSH, HFONT, LOGFONTW, ReleaseDC, SelectObject, WHITE_BRUSH,
};
use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows::Win32::System::Com::{CLSCTX_INPROC_SERVER, CoCreateInstance, CoTaskMemFree};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Controls::{
    BST_CHECKED, CheckDlgButton, CreatePropertySheetPageW, DLG_BUTTON_CHECK_STATE, ICC_PROGRESS_CLASS, ICC_WIN95_CLASSES, INITCOMMONCONTROLSEX, InitCommonControlsEx, IsDlgButtonChecked, NMHDR, PBM_SETPOS,
    PBM_SETRANGE32, PROPSHEETHEADERW_V2, PROPSHEETPAGEW, PSH_HEADER, PSH_USEHBMHEADER, PSH_USEHICON, PSM_CANCELTOCLOSE, PSM_SETWIZBUTTONS, PSN_QUERYCANCEL, PSN_SETACTIVE, PSN_WIZBACK, PSN_WIZFINISH,
    PSN_WIZNEXT, PSP_HIDEHEADER, PSP_USEHEADERSUBTITLE, PSP_USEHEADERTITLE, PSP_USETITLE, PSWIZB_BACK, PSWIZB_FINISH, PSWIZB_NEXT, PropertySheetW,
};
use windows::Win32::UI::Input::KeyboardAndMouse::EnableWindow;
use windows::Win32::UI::Shell::{FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS, FileOpenDialog, IFileOpenDialog, IShellItem, SHCreateItemFromParsingName, SHDefExtractIconW, SIGDN_FILESYSPATH, ShellExecuteW};
use windows::Win32::UI::WindowsAndMessaging::*;
use windows::core::{HSTRING, PCWSTR, w};

/// El de Windows 2000 en adelante. La biblioteca trae el valor antiguo, que no enseña la cabecera.
const PSH_WIZARD97: u32 = 0x0100_0000;
const AVANCE: u32 = WM_APP + 1;
const TERMINADO: u32 = WM_APP + 2;
const ATRAS: i32 = 0x3023;
const SIGUIENTE: i32 = 0x3024;
const FINALIZAR: i32 = 0x3025;

#[derive(Clone, Copy, PartialEq)]
enum Pagina {
    Bienvenida = 101,
    Condiciones = 102,
    Carpeta = 103,
    Accesos = 104,
    Resumen = 105,
    Avance = 106,
    Final = 107,
}

thread_local! {
    static PLAN: RefCell<Option<Plan>> = const { RefCell::new(None) };
    static ICONO: Cell<HICON> = const { Cell::new(HICON(std::ptr::null_mut())) };
    static HECHO: Cell<bool> = const { Cell::new(false) };
    static TRABAJANDO: Cell<bool> = const { Cell::new(false) };
}
fn plan<T>(f: impl FnOnce(&mut Plan) -> T) -> T {
    PLAN.with_borrow_mut(|p| f(p.as_mut().expect("el asistente tiene un plan")))
}

fn poner(h: HWND, id: i32, texto: &str) {
    let _ = unsafe { SetDlgItemTextW(h, id, &HSTRING::from(texto)) };
}
fn leer(h: HWND, id: i32) -> String {
    let mut b = [0u16; 1024];
    let n = unsafe { GetDlgItemTextW(h, id, &mut b) } as usize;
    String::from_utf16_lossy(&b[..n])
}
fn marcado(h: HWND, id: i32) -> bool {
    unsafe { IsDlgButtonChecked(h, id) == BST_CHECKED.0 }
}
fn marcar(h: HWND, id: i32, si: bool) {
    let _ = unsafe { CheckDlgButton(h, id, if si { BST_CHECKED } else { DLG_BUTTON_CHECK_STATE(0) }) };
}
fn activar(h: HWND, id: i32, si: bool) {
    if let Ok(c) = unsafe { GetDlgItem(Some(h), id) } {
        let _ = unsafe { EnableWindow(c, si) };
    }
}
fn marco(h: HWND) -> HWND {
    unsafe { GetParent(h) }.unwrap_or_default()
}
fn aviso(h: HWND, texto: &str, estilo: MESSAGEBOX_STYLE) -> MESSAGEBOX_RESULT {
    let titulo = plan(|p| p.nombre.clone());
    unsafe { MessageBoxW(Some(h), &HSTRING::from(texto), &HSTRING::from(titulo), estilo) }
}
/// Respuesta de una página al asistente.
fn responder(h: HWND, v: isize) -> isize {
    unsafe { SetWindowLongPtrW(h, WINDOW_LONG_PTR_INDEX(DWLP_MSGRESULT as i32), v) };
    1
}
fn botones(h: HWND, cuales: u32, adelante: &str) {
    let m = marco(h);
    // Se manda en diferido: hasta que la página está activa, el asistente no hace caso.
    let _ = unsafe { PostMessageW(Some(m), PSM_SETWIZBUTTONS, WPARAM(0), LPARAM(cuales as isize)) };
    // El asistente habla el idioma de Windows; las páginas, español. Así va todo igual.
    for (id, t) in [(ATRAS, "< &Atrás"), (SIGUIENTE, adelante), (FINALIZAR, "&Finalizar"), (IDCANCEL.0, "Cancelar")] {
        poner(m, id, t);
    }
}
fn megas(bytes: u64) -> String {
    let d = (bytes * 10).div_ceil(1024 * 1024);
    if d >= 10 * 1024 { format!("{},{} GB", d / 10240, d % 10240 * 10 / 10240) } else { format!("{},{} MB", d / 10, d % 10) }
}
/// Lo que queda libre en el disco de una carpeta que quizá no exista todavía.
fn libre(ruta: &Path) -> Option<u64> {
    let existe = ruta.ancestors().find(|a| a.is_dir())?;
    let mut n = 0u64;
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(existe), Some(&mut n), None, None) }.ok().map(|_| n)
}
fn enseñar_libre(h: HWND) {
    let texto = libre(Path::new(leer(h, 1020).trim())).map(|n| format!("Espacio libre en ese disco: {}", megas(n))).unwrap_or_default();
    poner(h, 1023, &texto);
}

fn examinar(h: HWND) -> Option<PathBuf> {
    unsafe {
        let d: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER).ok()?;
        d.SetOptions(d.GetOptions().ok()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM).ok()?;
        d.SetTitle(w!("Carpeta donde se instalará")).ok()?;
        let actual = PathBuf::from(leer(h, 1020));
        if let Some(a) = actual.ancestors().find(|a| a.is_dir()) {
            if let Ok(i) = SHCreateItemFromParsingName::<_, _, IShellItem>(&HSTRING::from(a), None) {
                let _ = d.SetFolder(&i);
            }
        }
        d.Show(Some(marco(h))).ok()?;
        let p = d.GetResult().ok()?.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
        let ruta = p.to_string().ok().map(PathBuf::from);
        CoTaskMemFree(Some(p.0 as *const _));
        ruta
    }
}

fn preparar(h: HWND, pagina: Pagina) {
    match pagina {
        Pagina::Bienvenida | Pagina::Final => unsafe {
            SendDlgItemMessageW(h, 1001, STM_SETICON, WPARAM(ICONO.get().0 as usize), LPARAM(0));
            // El título, con la misma letra de la ventana pero más grande.
            let actual = HFONT(SendMessageW(h, WM_GETFONT, None, None).0 as *mut _);
            let mut l = LOGFONTW::default();
            if GetObjectW(actual.into(), size_of::<LOGFONTW>() as i32, Some(&mut l as *mut _ as *mut _)) != 0 {
                l.lfHeight = l.lfHeight * 3 / 2;
                l.lfWeight = 700;
                SendDlgItemMessageW(h, 1002, WM_SETFONT, WPARAM(CreateFontIndirectW(&l).0 as usize), LPARAM(1));
            }
            if pagina == Pagina::Bienvenida {
                plan(|p| {
                    poner(h, 1002, &format!("Instalación de {}", p.nombre));
                    let que = match &p.version_anterior {
                        Some(v) if *v == p.version => format!("La versión {v} ya está instalada. Se instalará de nuevo; tus datos no se tocan."),
                        Some(v) => format!("Se cambiará la versión {v} por la {}. Tus datos no se tocan.", p.version),
                        None => format!("Este asistente instalará {} {} en tu equipo.", p.nombre, p.version),
                    };
                    let autor = if p.autor.is_empty() || p.autor == p.nombre { String::new() } else { format!("\r\n\r\nAutor: {}", p.autor) };
                    poner(h, 1003, &format!("{que}\r\n\r\nAntes de seguir, cierra la aplicación si la tienes abierta.\r\n\r\nPulsa Siguiente para continuar.{autor}"));
                });
            }
        },
        Pagina::Condiciones => poner(h, 1010, &plan(|p| p.condiciones.replace("\r\n", "\n").replace('\n', "\r\n"))),
        Pagina::Carpeta => {
            let (destino, bytes) = plan(|p| (p.destino.clone(), p.bytes()));
            poner(h, 1020, &destino.to_string_lossy());
            poner(h, 1022, &format!("Espacio que hace falta: {}", megas(bytes)));
            enseñar_libre(h);
        }
        Pagina::Accesos => plan(|p| {
            marcar(h, 1030, p.menu);
            marcar(h, 1031, p.escritorio);
        }),
        Pagina::Resumen | Pagina::Avance => {}
    }
}

fn al_entrar(h: HWND, pagina: Pagina) {
    match pagina {
        Pagina::Bienvenida => botones(h, PSWIZB_NEXT, "&Siguiente >"),
        Pagina::Condiciones => botones(h, if marcado(h, 1011) { PSWIZB_BACK | PSWIZB_NEXT } else { PSWIZB_BACK }, "&Siguiente >"),
        Pagina::Carpeta | Pagina::Accesos => botones(h, PSWIZB_BACK | PSWIZB_NEXT, "&Siguiente >"),
        Pagina::Resumen => {
            let texto = plan(|p| {
                let accesos = match (p.menu, p.escritorio) {
                    (true, true) => "en el menú Inicio y en el escritorio",
                    (true, false) => "en el menú Inicio",
                    (false, true) => "en el escritorio",
                    (false, false) => "ninguno",
                };
                format!("Aplicación:\r\n      {} {}\r\n\r\nCarpeta:\r\n      {}\r\n\r\nAccesos directos:\r\n      {accesos}", p.nombre, p.version, p.destino.display())
            });
            poner(h, 1040, &texto);
            botones(h, PSWIZB_BACK | PSWIZB_NEXT, "&Instalar");
        }
        Pagina::Avance => {
            botones(h, 0, "&Siguiente >");
            activar(marco(h), IDCANCEL.0, false);
            trabajar(h);
        }
        Pagina::Final => {
            let _ = unsafe { SendMessageW(marco(h), PSM_CANCELTOCLOSE, None, None) };
            let nombre = plan(|p| p.nombre.clone());
            poner(h, 1002, &format!("{nombre} está instalada"));
            if hay_webview2() {
                poner(h, 1003, "Ya puedes usarla. Pulsa Finalizar para cerrar el asistente.");
                poner(h, 1060, &format!("&Abrir {} ahora", nombre.replace('&', "&&")));
            } else {
                poner(h, 1003, "A este equipo le falta «Microsoft Edge WebView2», el componente gratuito de Windows que enseña las ventanas de la aplicación. Instálalo antes de abrirla.");
                poner(h, 1060, "&Abrir la página de Microsoft para descargarlo");
            }
            marcar(h, 1060, true);
            botones(h, PSWIZB_FINISH, "&Siguiente >");
        }
    }
}

/// Copia en otro hilo, para que la ventana siga viva.
fn trabajar(h: HWND) {
    TRABAJANDO.set(true);
    unsafe { SendDlgItemMessageW(h, 1051, PBM_SETRANGE32, WPARAM(0), LPARAM(100)) };
    let p = plan(|p| p.clone());
    let ventana = h.0 as usize;
    std::thread::spawn(move || {
        let h = HWND(ventana as *mut _);
        // Cada hilo prepara su propio COM: hace falta para los accesos directos.
        let _ = unsafe { windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_APARTMENTTHREADED) };
        let hecho = p.hacer(&mut |parte, que| {
            let texto = Box::into_raw(Box::new(que.to_string()));
            if unsafe { PostMessageW(Some(h), AVANCE, WPARAM(parte as usize), LPARAM(texto as isize)) }.is_err() {
                drop(unsafe { Box::from_raw(texto) });
            }
        });
        let fallo = Box::into_raw(Box::new(hecho.err()));
        if unsafe { PostMessageW(Some(h), TERMINADO, WPARAM(0), LPARAM(fallo as isize)) }.is_err() {
            drop(unsafe { Box::from_raw(fallo) });
        }
    });
}

/// Lo elegido en la página. Con un error, no se pasa de ella.
fn al_seguir(h: HWND, pagina: Pagina) -> bool {
    match pagina {
        Pagina::Carpeta => {
            let hecho = plan(|p| p.elegir(leer(h, 1020).trim()));
            if let Err(e) = hecho {
                aviso(h, &e, MB_OK | MB_ICONWARNING);
                return false;
            }
            poner(h, 1020, &plan(|p| p.destino.to_string_lossy().into_owned()));
            let bytes = plan(|p| p.bytes());
            if libre(&plan(|p| p.destino.clone())).is_some_and(|n| n < bytes) {
                aviso(h, "No hay espacio suficiente en ese disco. Elige otra carpeta.", MB_OK | MB_ICONWARNING);
                return false;
            }
        }
        Pagina::Accesos => plan(|p| (p.menu, p.escritorio) = (marcado(h, 1030), marcado(h, 1031))),
        _ => {}
    }
    true
}

fn al_finalizar(h: HWND) {
    if !marcado(h, 1060) {
        return;
    }
    if !hay_webview2() {
        unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(WEBVIEW2), None, None, SW_SHOWNORMAL) };
        return;
    }
    let (ejecutable, destino) = plan(|p| (p.ejecutable(), p.destino.clone()));
    if let Err(e) = Command::new(ejecutable).current_dir(destino).spawn() {
        aviso(h, &format!("No se pudo abrir: {e}"), MB_OK | MB_ICONERROR);
    }
}

unsafe extern "system" fn atender(h: HWND, mensaje: u32, w: WPARAM, l: LPARAM) -> isize {
    let pagina = match unsafe { GetWindowLongPtrW(h, GWLP_USERDATA) } {
        101 => Pagina::Bienvenida,
        102 => Pagina::Condiciones,
        103 => Pagina::Carpeta,
        104 => Pagina::Accesos,
        105 => Pagina::Resumen,
        106 => Pagina::Avance,
        107 => Pagina::Final,
        _ => Pagina::Bienvenida,
    };
    match mensaje {
        WM_INITDIALOG => {
            let p = unsafe { &*(l.0 as *const PROPSHEETPAGEW) };
            unsafe { SetWindowLongPtrW(h, GWLP_USERDATA, p.lParam.0) };
            let pagina = [Pagina::Bienvenida, Pagina::Condiciones, Pagina::Carpeta, Pagina::Accesos, Pagina::Resumen, Pagina::Avance, Pagina::Final].into_iter().find(|x| *x as isize == p.lParam.0);
            if let Some(pagina) = pagina {
                preparar(h, pagina);
            }
            1
        }
        WM_COMMAND => {
            let (id, que) = ((w.0 & 0xffff) as i32, (w.0 >> 16) as u32);
            match (id, que) {
                (1011, BN_CLICKED) => botones(h, if marcado(h, 1011) { PSWIZB_BACK | PSWIZB_NEXT } else { PSWIZB_BACK }, "&Siguiente >"),
                (1020, EN_CHANGE) => enseñar_libre(h),
                (1021, BN_CLICKED) => {
                    if let Some(r) = examinar(h) {
                        poner(h, 1020, &r.to_string_lossy());
                    }
                }
                _ => {}
            }
            0
        }
        AVANCE => {
            let texto = unsafe { Box::from_raw(l.0 as *mut String) };
            poner(h, 1050, &texto);
            unsafe { SendDlgItemMessageW(h, 1051, PBM_SETPOS, w, LPARAM(0)) };
            0
        }
        TERMINADO => {
            let fallo = unsafe { Box::from_raw(l.0 as *mut Option<String>) };
            if let Some(e) = *fallo {
                if aviso(h, &format!("{e}\n\nSi la aplicación está abierta, ciérrala y reintenta."), MB_RETRYCANCEL | MB_ICONERROR) == IDRETRY {
                    trabajar(h);
                    return 0;
                }
                TRABAJANDO.set(false);
                activar(marco(h), IDCANCEL.0, true);
                // Se vuelve al resumen: desde ahí se puede cambiar la carpeta o salir.
                botones(h, PSWIZB_BACK, "&Siguiente >");
                let _ = unsafe { PostMessageW(Some(marco(h)), windows::Win32::UI::Controls::PSM_PRESSBUTTON, WPARAM(0), LPARAM(0)) };
                return 0;
            }
            TRABAJANDO.set(false);
            HECHO.set(true);
            activar(marco(h), IDCANCEL.0, true);
            botones(h, PSWIZB_NEXT, "&Siguiente >");
            let _ = unsafe { PostMessageW(Some(marco(h)), windows::Win32::UI::Controls::PSM_PRESSBUTTON, WPARAM(1), LPARAM(0)) };
            0
        }
        WM_NOTIFY => {
            let n = unsafe { &*(l.0 as *const NMHDR) };
            match n.code {
                PSN_SETACTIVE => {
                    al_entrar(h, pagina);
                    responder(h, 0)
                }
                PSN_WIZNEXT => responder(h, if al_seguir(h, pagina) { 0 } else { -1 }),
                PSN_WIZBACK => responder(h, if TRABAJANDO.get() { -1 } else { 0 }),
                PSN_WIZFINISH => {
                    al_finalizar(h);
                    responder(h, 0)
                }
                PSN_QUERYCANCEL => {
                    let seguir = TRABAJANDO.get() || (!HECHO.get() && aviso(h, "La aplicación no se ha instalado todavía. ¿Salir del asistente?", MB_YESNO | MB_ICONQUESTION) != IDYES);
                    responder(h, seguir as isize)
                }
                _ => 0,
            }
        }
        _ => 0,
    }
}

/// El icono de la aplicación, que el instalador también lleva, al tamaño que se pida.
fn icono(medida: u32) -> HICON {
    let mut i = HICON::default();
    if let Ok(propio) = std::env::current_exe() {
        let _ = unsafe { SHDefExtractIconW(&HSTRING::from(propio.as_path()), 0, 0, Some(&mut i), None, medida) };
    }
    if i.is_invalid() { unsafe { LoadIconW(None, IDI_APPLICATION) }.unwrap_or_default() } else { i }
}
/// El dibujo de la cabecera: el icono sobre blanco.
fn cabecera() -> HBITMAP {
    unsafe {
        let pantalla = GetDC(None);
        let (lado, dibujo) = (49, 32);
        let mapa = CreateCompatibleBitmap(pantalla, lado, lado);
        let dc = CreateCompatibleDC(Some(pantalla));
        let antes = SelectObject(dc, mapa.into());
        FillRect(dc, &windows::Win32::Foundation::RECT { left: 0, top: 0, right: lado, bottom: lado }, HBRUSH(GetStockObject(WHITE_BRUSH).0));
        let m = (lado - dibujo) / 2;
        let _ = DrawIconEx(dc, m, m, icono(dibujo as u32), dibujo, dibujo, 0, None, DI_NORMAL);
        SelectObject(dc, antes);
        let _ = DeleteDC(dc);
        ReleaseDC(None, pantalla);
        mapa
    }
}

/// Enseña el asistente. Termina cuando se cierra, se haya instalado o no.
pub fn abrir(p: Plan, avisos: &Avisos) -> R<()> {
    let _ = unsafe { InitCommonControlsEx(&INITCOMMONCONTROLSEX { dwSize: size_of::<INITCOMMONCONTROLSEX>() as u32, dwICC: ICC_WIN95_CLASSES | ICC_PROGRESS_CLASS }) };
    let instancia: HINSTANCE = unsafe { GetModuleHandleW(None) }.map_err(|e| e.to_string())?.into();
    let titulo = HSTRING::from(format!("Instalación de {}", avisos.titulo));
    let nueva = p.version_anterior.is_none();
    let paginas = [
        (Pagina::Bienvenida, true, None),
        (Pagina::Condiciones, !p.condiciones.trim().is_empty(), Some(("Condiciones de uso", "Léelas antes de instalar."))),
        // Al actualizar sigue donde estaba: cambiarla dejaría dos copias.
        (Pagina::Carpeta, nueva, Some(("Carpeta", "¿Dónde quieres instalarla?"))),
        (Pagina::Accesos, true, Some(("Accesos directos", "¿Desde dónde quieres abrirla?"))),
        (Pagina::Resumen, true, Some(("Todo listo", "Revisa lo elegido y pulsa Instalar."))),
        (Pagina::Avance, true, Some(("Instalando", "Espera un momento."))),
        (Pagina::Final, true, None),
    ];
    PLAN.set(Some(p));
    ICONO.set(icono(48));
    // Los textos tienen que durar lo que la ventana.
    let textos: Vec<(HSTRING, HSTRING)> = paginas.iter().map(|(_, _, t)| t.unwrap_or_default()).map(|(a, b)| (a.into(), b.into())).collect();
    let mut hojas: Vec<_> = paginas
        .iter()
        .zip(&textos)
        .filter(|((_, va, _), _)| *va)
        .map(|((pagina, _, cabeza), (a, b))| {
            let mut h = PROPSHEETPAGEW {
                dwSize: size_of::<PROPSHEETPAGEW>() as u32,
                dwFlags: PSP_USETITLE | if cabeza.is_some() { PSP_USEHEADERTITLE | PSP_USEHEADERSUBTITLE } else { PSP_HIDEHEADER },
                hInstance: instancia,
                pszTitle: PCWSTR(titulo.as_ptr()),
                pfnDlgProc: Some(atender),
                lParam: LPARAM(*pagina as isize),
                pszHeaderTitle: PCWSTR(a.as_ptr()),
                pszHeaderSubTitle: PCWSTR(b.as_ptr()),
                ..Default::default()
            };
            h.Anonymous1.pszTemplate = PCWSTR(*pagina as usize as *const u16);
            unsafe { CreatePropertySheetPageW(&mut h) }
        })
        .collect();
    let mut hoja = PROPSHEETHEADERW_V2 {
        dwSize: size_of::<PROPSHEETHEADERW_V2>() as u32,
        dwFlags: PSH_WIZARD97 | PSH_HEADER | PSH_USEHBMHEADER | PSH_USEHICON,
        hInstance: instancia,
        pszCaption: PCWSTR(titulo.as_ptr()),
        nPages: hojas.len() as u32,
        ..Default::default()
    };
    hoja.Anonymous1.hIcon = icono(32);
    hoja.Anonymous3.phpage = hojas.as_mut_ptr();
    hoja.Anonymous5.hbmHeader = cabecera();
    let r = unsafe { PropertySheetW(&mut hoja) };
    if r < 0 { Err(format!("No se pudo abrir el asistente: {}", windows::core::Error::from_thread())) } else { Ok(()) }
}
