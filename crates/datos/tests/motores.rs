//! Las mismas pruebas para cada motor. PostgreSQL y MariaDB se prueban si existen
//! VCARF_PRUEBA_PG y VCARF_PRUEBA_MARIADB, con el formato servidor:puerto:base:usuario:contraseña. La base debe estar vacía:
//! herramientas/pruebas.sh prepara un servidor temporal.

use serde_json::{Value, json};
use vcarf_datos::*;

fn col(nombre: &str, tipo: Tipo) -> Columna {
    Columna {
        nombre: nombre.into(),
        tipo,
        ..Columna::default()
    }
}

fn fila(v: Value) -> Fila {
    v.as_object().unwrap().clone()
}

fn numero(v: &Value) -> f64 {
    v.as_str().unwrap().parse().unwrap()
}

async fn transacciones(b: &Base) {
    let id = Columna { clave: true, automatica: true, ..col("id", Tipo::Entero) };
    let padre = Columna { referencia: Some("Cuentas".into()), ..col("padre", Tipo::Entero) };
    let columnas = vec![id, Columna { obligatoria: true, ..col("nombre", Tipo::Texto) }, col("saldo", Tipo::Decimal), padre];
    b.crear_tabla(&Tabla { nombre: "Cuentas".into(), columnas, ..Tabla::default() }).await.unwrap();
    let nueva = |n: &str, s: &str, p: Value| fila(json!({ "nombre": n, "saldo": s, "padre": p }));

    // Confirmar guarda; deshacer no deja rastro. Dentro se ve lo recién escrito.
    let t = b.iniciar().await.unwrap();
    let a = t.insertar("Cuentas", &nueva("A", "10.5", Value::Null)).await.unwrap();
    t.insertar("Cuentas", &nueva("B", "20", a["id"].clone())).await.unwrap();
    assert_eq!(t.listar("Cuentas", &Filtro { bloquear: true, ..Filtro::default() }).await.unwrap().total, 2);
    t.confirmar().await.unwrap();
    assert!(t.confirmar().await.is_err());
    let t = b.iniciar().await.unwrap();
    t.eliminar("Cuentas", &json!(2)).await.unwrap();
    // Un fallo atendido no estropea lo demás.
    assert!(t.insertar("Cuentas", &fila(json!({ "saldo": "1" }))).await.is_err());
    t.insertar("Cuentas", &nueva("C", "5", Value::Null)).await.unwrap();
    t.deshacer().await.unwrap();
    assert_eq!(b.listar("Cuentas", &Filtro::default()).await.unwrap().total, 2);

    let cuenta = |calculo, filtro| Cuenta { calculo, campo: Some("saldo".into()), filtro };
    let solo_b = || Filtro { condiciones: vec![Condicion { campo: "nombre".into(), operador: Operador::Igual, valor: "B".into() }], ..Filtro::default() };
    assert_eq!(numero(&b.calcular("Cuentas", &cuenta(Calculo::Sumar, Filtro::default())).await.unwrap()), 30.5);
    assert_eq!(numero(&b.calcular("Cuentas", &cuenta(Calculo::Maximo, solo_b())).await.unwrap()), 20.0);
    assert_eq!(b.calcular("Cuentas", &cuenta(Calculo::Contar, solo_b())).await.unwrap(), json!(1));

    // Usuarios: contraseñas cifradas, sin repetidos y siempre con quien administre.
    use vcarf_datos::usuarios::{self, Ficha};
    let ficha = |id, u: &str, rol: &str, c: &str| Ficha { id, usuario: u.into(), nombre: String::new(), rol: rol.into(), activo: true, contrasena: c.into() };
    assert!(!usuarios::preparar(b).await.unwrap());
    assert!(usuarios::guardar(b, &ficha(None, "eva", "ventas", "secreta1")).await.is_err());
    let ana = usuarios::guardar(b, &ficha(None, "Ana", "admin", "secreta1")).await.unwrap();
    assert!(usuarios::preparar(b).await.unwrap());
    assert!(usuarios::guardar(b, &ficha(None, "ANA", "ventas", "secreta1")).await.is_err());
    assert!(usuarios::guardar(b, &ficha(None, "leo", "ventas", "123")).await.is_err());
    let leo = usuarios::guardar(b, &ficha(None, "leo", "ventas", "secreta2")).await.unwrap();
    assert_eq!(usuarios::entrar(b, "ana", "secreta1").await.unwrap(), ana);
    assert!(usuarios::entrar(b, "ana", "otra").await.is_err());
    usuarios::cambiar_contrasena(b, "leo", "secreta2", "ñandú-9").await.unwrap();
    assert_eq!(usuarios::entrar(b, "leo", "ñandú-9").await.unwrap().rol, "ventas");
    assert!(usuarios::eliminar(b, ana.id).await.is_err());
    // Sus datos no se ven ni se tocan desde la aplicación.
    assert!(b.esquema().await.unwrap().iter().all(|t| !t.nombre.starts_with("vcarf_")));
    assert!(b.listar("vcarf_usuarios", &Filtro::default()).await.is_err());

    // La copia devuelve los datos, también los que se relacionan consigo mismos, y el contador sigue.
    let (copia, r) = vcarf_datos::respaldo::crear(b).await.unwrap();
    assert!(r.registros >= 4);
    usuarios::eliminar(b, leo.id).await.unwrap();
    b.actualizar("Cuentas", &json!(1), &fila(json!({ "nombre": "Z", "padre": 2 }))).await.unwrap();
    b.insertar("Cuentas", &nueva("D", "1", json!(1))).await.unwrap();
    vcarf_datos::respaldo::restaurar(b, &copia).await.unwrap();
    let p = b.listar("Cuentas", &Filtro::default()).await.unwrap();
    assert_eq!(p.filas.iter().map(|f| f["nombre"].as_str().unwrap()).collect::<Vec<_>>(), ["A", "B"]);
    assert_eq!(p.filas[1]["padre"], p.filas[0]["id"]);
    assert_eq!(usuarios::listar(b).await.unwrap().len(), 2);
    let n = b.insertar("Cuentas", &nueva("E", "1", Value::Null)).await.unwrap();
    assert!(n["id"].as_i64().unwrap() > 2);
    assert!(vcarf_datos::respaldo::restaurar(b, b"otra cosa").await.is_err());
}

fn mensaje<T: std::fmt::Debug>(r: Resultado<T>) -> String {
    r.unwrap_err().to_string()
}

/// Cambios sobre tablas con datos, índices, relaciones y consultas guardadas.
async fn estructura(b: &Base) {
    use vcarf_datos::consultas::*;
    let id = Columna { clave: true, automatica: true, ..col("id", Tipo::Entero) };
    let valor = |v: &str| Some(Predeterminado::Valor { valor: v.into() });
    let grupos = Tabla { nombre: "Grupos".into(), columnas: vec![id.clone(), col("nombre", Tipo::Texto)], ..Tabla::default() };
    b.crear_tabla(&grupos).await.unwrap();
    let cosas = Tabla {
        nombre: "Cosas".into(),
        columnas: vec![
            id.clone(),
            Columna { obligatoria: true, predeterminado: valor("D'or \\ «ñ»"), ..col("nombre", Tipo::Texto) },
            Columna { predeterminado: valor("1.5"), ..col("precio", Tipo::Decimal) },
            Columna { predeterminado: valor("true"), ..col("activo", Tipo::Booleano) },
            Columna { predeterminado: Some(Predeterminado::Ahora), ..col("alta", Tipo::Fecha) },
            Columna { predeterminado: Some(Predeterminado::Ahora), ..col("visto", Tipo::FechaHora) },
            Columna { predeterminado: valor("largo"), ..col("nota", Tipo::TextoLargo) },
            Columna { referencia: Some("Grupos".into()), al_borrar: AlBorrar::Vaciar, ..col("grupo", Tipo::Entero) },
            col("codigo", Tipo::Texto),
        ],
        indices: vec![Indice { nombre: "ux_cosas_codigo".into(), columnas: vec!["codigo".into()], unico: true, ..Indice::default() }],
        ..Tabla::default()
    };
    b.crear_tabla(&cosas).await.unwrap();
    let leer = || async { b.estructura().await.unwrap().into_iter().find(|t| t.nombre == "Cosas").unwrap() };

    // Lo leído coincide con lo pedido, también el valor por defecto.
    let t = leer().await;
    for (a, l) in cosas.columnas.iter().zip(&t.columnas) {
        let iguales = match (&a.predeterminado, &l.predeterminado) {
            (Some(Predeterminado::Valor { valor: x }), Some(Predeterminado::Valor { valor: y })) => x == y || x.parse::<f64>().ok() == y.parse::<f64>().ok(),
            (x, y) => x == y,
        };
        assert!(iguales, "{:?} y {:?}", a.predeterminado, l.predeterminado);
        assert_eq!((a.tipo, a.al_borrar, a.obligatoria || a.clave), (l.tipo, l.al_borrar, l.obligatoria || l.clave), "{}", a.nombre);
    }
    assert!(t.indices.iter().any(|i| i.nombre == "ux_cosas_codigo" && i.unico && i.columnas == ["codigo"]));

    // Los campos vacíos toman el valor de la base.
    b.insertar("Grupos", &fila(json!({ "nombre": "Uno" }))).await.unwrap();
    let f = b.insertar("Cosas", &fila(json!({ "nombre": "", "grupo": 1, "codigo": "12" }))).await.unwrap();
    assert_eq!((f["nombre"].as_str().unwrap(), f["nota"].as_str().unwrap(), &f["activo"]), ("D'or \\ «ñ»", "largo", &json!(true)));
    assert_eq!(numero(&f["precio"]), 1.5);
    assert!(f["alta"].as_str().unwrap().len() == 10 && f["visto"].as_str().unwrap().len() >= 19);
    b.insertar("Cosas", &fila(json!({ "nombre": "Dos", "precio": "10", "grupo": 1, "codigo": "x7" }))).await.unwrap();
    assert!(b.insertar("Cosas", &fila(json!({ "nombre": "Tres", "codigo": "12" }))).await.is_err());

    // Una consulta con unión, total, periodo y filtro. Se lee como una tabla y sobrevive a los cambios.
    let sale = |de: &str, campo: &str, nombre: &str, total| Salida { de: de.into(), campo: campo.into(), nombre: nombre.into(), total, periodo: None };
    let consulta = Guardada {
        nombre: "Por grupo".replace(' ', "_"),
        fuentes: vec![
            Fuente { id: "c".into(), tabla: "Cosas".into(), union: None },
            Fuente { id: "g".into(), tabla: "Grupos".into(), union: Some(Union { campo: "id".into(), con: "c".into(), con_campo: "grupo".into(), todos: true }) },
        ],
        campos: vec![
            sale("g", "nombre", "grupo", None),
            sale("c", "", "cuantas", Some(Calculo::Contar)),
            sale("c", "precio", "suma", Some(Calculo::Sumar)),
            sale("c", "alta", "ultima", Some(Calculo::Maximo)),
            Salida { periodo: Some(Periodo::Anio), ..sale("c", "alta", "anio", None) },
        ],
        filtros: vec![
            FiltroDe { de: "c".into(), campo: "nombre".into(), total: None, operador: Operador::Distinto, valor: "O'Hara \\".into() },
            FiltroDe { de: "c".into(), campo: "precio".into(), total: Some(Calculo::Sumar), operador: Operador::Mayor, valor: "2".into() },
        ],
        orden: vec![Orden { nombre: "suma".into(), descendente: true }],
        version: 1,
        ..Guardada::default()
    };
    assert_eq!(b.probar_consulta(&consulta, 10).await.unwrap().filas.len(), 1);
    b.publicar_consulta(&consulta).await.unwrap();
    let leida = || async {
        let p = b.listar("Por_grupo", &Filtro { orden: Some("suma".into()), ..Filtro::default() }).await.unwrap();
        (p.total, p.filas[0].clone())
    };
    let (total, f) = leida().await;
    assert_eq!((total, f["grupo"].as_str(), &f["cuantas"], numero(&f["suma"])), (1, Some("Uno"), &json!(2), 11.5));
    let v = b.esquema().await.unwrap().into_iter().find(|t| t.nombre == "Por_grupo").unwrap();
    assert!(v.vista);
    assert_eq!(v.columnas.iter().map(|c| c.tipo).take(4).collect::<Vec<_>>(), [Tipo::Texto, Tipo::Entero, Tipo::Decimal, Tipo::Fecha]);
    assert!(mensaje(b.insertar("Por_grupo", &fila(json!({ "grupo": "x" }))).await).contains("solo se pueden ver"));
    assert!(mensaje(b.eliminar_columna("Cosas", "precio").await).contains("Por_grupo"));
    assert!(mensaje(b.eliminar_tabla("Grupos").await).contains("Por_grupo"));
    // Una versión antigua no pisa a la nueva, salvo que se mande.
    let vieja = Guardada { version: 0, limite: 1, ..consulta.clone() };
    b.poner_consultas(std::slice::from_ref(&vieja), false).await.unwrap();
    assert_eq!(b.consultas().await.unwrap(), [consulta.clone()]);

    // Cambiar el tipo: primero se comprueba, luego se convierte.
    let con = |nombre: &str, tipo| Columna { nombre: nombre.into(), tipo, ..Columna::default() };
    assert!(mensaje(b.cambiar_columna("Cosas", "codigo", &con("codigo", Tipo::Entero)).await).contains("x7"));
    b.actualizar("Cosas", &json!(2), &fila(json!({ "codigo": "70" }))).await.unwrap();
    b.cambiar_columna("Cosas", "codigo", &con("codigo", Tipo::Entero)).await.unwrap();
    let t = leer().await;
    assert_eq!(t.columna("codigo").unwrap().tipo, Tipo::Entero);
    assert!(t.indices.iter().any(|i| i.nombre == "ux_cosas_codigo"), "el cambio perdió el índice");
    assert_eq!(b.obtener("Cosas", &json!(2)).await.unwrap().unwrap()["codigo"], json!(70));
    b.cambiar_columna("Cosas", "codigo", &con("codigo", Tipo::Texto)).await.unwrap();
    assert_eq!(b.obtener("Cosas", &json!(2)).await.unwrap().unwrap()["codigo"], json!("70"));
    b.cambiar_columna("Cosas", "visto", &con("visto", Tipo::Fecha)).await.unwrap();
    b.cambiar_columna("Cosas", "visto", &con("visto", Tipo::FechaHora)).await.unwrap();
    assert!(b.obtener("Cosas", &json!(1)).await.unwrap().unwrap()["visto"].as_str().unwrap().contains("00:00:00"));
    assert!(mensaje(b.cambiar_columna("Cosas", "precio", &con("precio", Tipo::Texto)).await).contains("Por_grupo"));
    b.cambiar_columna("Cosas", "activo", &con("activo", Tipo::Texto)).await.unwrap();
    b.cambiar_columna("Cosas", "activo", &con("activo", Tipo::Booleano)).await.unwrap();
    assert_eq!(b.obtener("Cosas", &json!(1)).await.unwrap().unwrap()["activo"], json!(true));

    // Obligatorio: los vacíos impiden el cambio o se rellenan.
    // Un intento fallido puede gastar un número.
    let sin = b.insertar("Cosas", &fila(json!({ "nombre": "Sin código" }))).await.unwrap()["id"].clone();
    assert!(mensaje(b.cambiar_columna("Cosas", "codigo", &Columna { obligatoria: true, ..con("codigo", Tipo::Texto) }).await).contains("sin valor"));
    b.cambiar_columna("Cosas", "codigo", &Columna { obligatoria: true, predeterminado: valor("nada"), ..con("codigo", Tipo::Texto) }).await.unwrap();
    assert_eq!(b.obtener("Cosas", &sin).await.unwrap().unwrap()["codigo"], json!("nada"));
    assert!(leer().await.columna("codigo").unwrap().obligatoria);
    b.agregar_columna("Cosas", &Columna { obligatoria: true, predeterminado: valor("7"), ..col("talla", Tipo::Entero) }).await.unwrap();
    b.agregar_columna("Cosas", &Columna { predeterminado: Some(Predeterminado::Ahora), ..col("cuando", Tipo::FechaHora) }).await.unwrap();
    assert_eq!(b.obtener("Cosas", &json!(1)).await.unwrap().unwrap()["talla"], json!(7));

    // Índices y valores únicos.
    b.crear_indice("Cosas", &["precio".into(), "nombre".into()], false).await.unwrap();
    assert!(mensaje(b.crear_indice("Cosas", &["talla".into()], true).await).contains("repetidos"));
    assert!(mensaje(b.eliminar_columna("Cosas", "nombre").await).contains("nombre"));
    b.eliminar_indice("Cosas", "ix_Cosas_precio_nombre").await.unwrap();
    b.eliminar_indice("Cosas", "ux_cosas_codigo").await.unwrap();

    // Relaciones.
    b.relacionar("Cosas", "grupo", None, AlBorrar::Impedir).await.unwrap();
    assert_eq!(leer().await.columna("grupo").unwrap().referencia, None);
    b.actualizar("Cosas", &json!(2), &fila(json!({ "grupo": 99 }))).await.unwrap();
    assert!(mensaje(b.relacionar("Cosas", "grupo", Some("Grupos"), AlBorrar::Cascada).await).contains("no existe"));
    b.actualizar("Cosas", &json!(2), &fila(json!({ "grupo": 1 }))).await.unwrap();
    b.relacionar("Cosas", "grupo", Some("Grupos"), AlBorrar::Cascada).await.unwrap();
    assert_eq!(leer().await.columna("grupo").unwrap().al_borrar, AlBorrar::Cascada);

    // Duplicar, renombrar y vaciar.
    b.duplicar_tabla("Cosas", "Copia", true).await.unwrap();
    assert_eq!(b.listar("Copia", &Filtro::default()).await.unwrap().total, 3);
    let n = b.insertar("Copia", &fila(json!({ "nombre": "Nueva" }))).await.unwrap();
    assert!(n["id"].as_i64() > sin.as_i64());
    let copia = b.estructura().await.unwrap().into_iter().find(|t| t.nombre == "Copia").unwrap();
    assert_eq!(copia.columna("grupo").unwrap().referencia.as_deref(), Some("Grupos"));
    assert_eq!(b.vaciar_tabla("Copia").await.unwrap(), 4);
    assert_eq!(b.insertar("Copia", &fila(json!({ "nombre": "Nueva" }))).await.unwrap()["id"], json!(1));
    b.renombrar_columna("Cosas", "precio", "importe").await.unwrap();
    b.renombrar_tabla("Cosas", "Objetos").await.unwrap();
    assert_eq!(leida().await.1["cuantas"], json!(2));
    let c = b.consultas().await.unwrap().remove(0);
    assert_eq!((c.fuentes[0].tabla.as_str(), c.campos[2].campo.as_str()), ("Objetos", "importe"));

    // Muchos cambios a la vez: todos o ninguno.
    use vcarf_datos::transferir::*;
    let cambios = |v: Value| serde_json::from_value::<Cambios>(v).unwrap();
    let total = || async { b.listar("Grupos", &Filtro::default()).await.unwrap().total };
    b.aplicar("Grupos", &cambios(json!({ "anadir": [{ "nombre": "Dos" }, { "nombre": "Tres" }], "cambiar": [{ "clave": 1, "valores": { "nombre": "UNO" } }] }))).await.unwrap();
    assert!(b.aplicar("Grupos", &cambios(json!({ "borrar": [2, 77] }))).await.is_err());
    assert_eq!(total().await, 3);
    b.aplicar("Grupos", &cambios(json!({ "borrar": [2, 3] }))).await.unwrap();

    // Importar: los fallos dicen la fila y no dejan nada a medias.
    let importar = |v: Value| async move { b.importar(&serde_json::from_value(v).unwrap()).await };
    let nueva = json!({ "nombre": "Traida", "columnas": [
        { "nombre": "id", "tipo": "entero", "obligatoria": true, "clave": true, "automatica": true },
        { "nombre": "fecha", "tipo": "fecha", "obligatoria": true, "clave": false, "automatica": false },
        { "nombre": "precio", "tipo": "decimal", "obligatoria": false, "clave": false, "automatica": false }] });
    let r = importar(json!({ "tabla": "Traida", "nueva": nueva, "columnas": ["fecha", "precio"], "filas": [["31/12/2026", "1.234,5"], ["", "x"]] })).await.unwrap();
    assert_eq!(r.fallos.iter().map(|f| f.fila).collect::<Vec<_>>(), [2, 2]);
    assert!(!b.esquema().await.unwrap().iter().any(|t| t.nombre == "Traida"));
    let muchas: Vec<Value> = (0..1200).map(|i| json!([i + 1, "31/12/2026", "1.234,5"])).collect();
    let r = importar(json!({ "tabla": "Traida", "nueva": nueva, "columnas": ["id", "fecha", "precio"], "filas": muchas })).await.unwrap();
    assert_eq!((r.anadidos, r.fallos.len()), (1200, 0));
    let f = b.obtener("Traida", &json!(1200)).await.unwrap().unwrap();
    assert_eq!((f["fecha"].as_str(), numero(&f["precio"])), (Some("2026-12-31"), 1234.5));
    let otra = |repetidos: &str| json!({ "tabla": "Traida", "columnas": ["id", "fecha", "precio"], "filas": [[1, "1/1/2027", "5"], [1201, "1/1/2027", ""]], "repetidos": repetidos });
    assert_eq!(importar(otra("fallar")).await.unwrap().fallos[0].fila, 1);
    assert_eq!(importar(otra("saltar")).await.unwrap().anadidos, 1);
    assert_eq!(numero(&b.obtener("Traida", &json!(1)).await.unwrap().unwrap()["precio"]), 1234.5);
    assert_eq!(importar(otra("actualizar")).await.unwrap().anadidos, 0);
    assert_eq!(numero(&b.obtener("Traida", &json!(1)).await.unwrap().unwrap()["precio"]), 5.0);
    assert_eq!(b.insertar("Traida", &fila(json!({ "fecha": "2027-01-01" }))).await.unwrap()["id"], json!(1202));

    // SQL: lo exportado se vuelve a leer; una lectura no puede cambiar nada.
    use vcarf_datos::guion::{self, Clase, separar};
    let sql = b.exportar_sql(&["Objetos".into(), "Grupos".into()], b.motor(), true, true).await.unwrap();
    for m in [Motor::Sqlite, Motor::Postgres, Motor::Mariadb] {
        assert!(b.exportar_sql(&[], m, true, true).await.unwrap().contains("Traida"));
    }
    b.eliminar_consulta("Por_grupo").await.unwrap();
    for t in ["Traida", "Copia", "Objetos", "Grupos"] {
        b.eliminar_tabla(t).await.unwrap();
    }
    b.hacer_guion(&separar(b.motor(), &sql), 10).await.unwrap();
    assert_eq!(b.obtener("Objetos", &json!(1)).await.unwrap().unwrap()["nombre"], json!("D'or \\ «ñ»"));
    assert_eq!(b.obtener("Objetos", &json!(1)).await.unwrap().unwrap()["activo"], json!(true));
    let hacer = |s: &str| {
        let o = separar(b.motor(), s);
        async move { b.hacer_guion(&o, 2).await }
    };
    let r = hacer("SELECT \"id\", \"nombre\", NULL AS n FROM \"Objetos\" ORDER BY 1; SELECT \"id\" AS x FROM \"Objetos\" WHERE 1 = 0").await.unwrap();
    assert_eq!((r[0].columnas.join(","), r[0].filas.len(), r[0].mas), ("id,nombre,n".to_string(), 2, true));
    assert_eq!((r[0].filas[0][0].as_deref(), &r[0].filas[0][2]), (Some("1"), &None));
    assert_eq!(r[1].columnas, ["x"]);
    let trampa = [guion::Orden { sql: "DELETE FROM \"Objetos\"".into(), clase: Clase::Lectura }];
    assert!(b.hacer_guion(&trampa, 10).await.is_err());
    assert!(mensaje(hacer("UPDATE \"Objetos\" SET \"talla\" = 1; UPDATE \"Nada\" SET a = 1").await).contains("Orden 2"));
    assert_eq!(b.obtener("Objetos", &json!(1)).await.unwrap().unwrap()["talla"], json!(7));
    assert_eq!(hacer("UPDATE \"Objetos\" SET \"talla\" = 8 WHERE \"id\" = 1").await.unwrap()[0].afectados, 1);
    b.publicar_consulta(&c).await.unwrap();

    // Mantenimiento.
    let i = b.informacion().await.unwrap();
    assert!(i.bytes > 0 && !i.version.is_empty());
    assert_eq!(b.comprobar().await.unwrap(), Vec::<String>::new());
    b.compactar().await.unwrap();

    // Una copia de seguridad conserva índices, valores por defecto y relaciones.
    b.crear_indice("Objetos", &["codigo".into()], false).await.unwrap();
    let (copia, _) = vcarf_datos::respaldo::crear(b).await.unwrap();
    let registros = b.contar_registros(2).await.unwrap();
    assert!(registros.contains(&("Objetos".to_string(), 3)) && registros.contains(&("Grupos".to_string(), 1)));
    b.eliminar_consulta("Por_grupo").await.unwrap();
    assert!(mensaje(b.eliminar_tabla("Grupos").await).contains("Objetos"));
    b.eliminar_tabla("Objetos").await.unwrap();
    vcarf_datos::respaldo::restaurar(b, &copia).await.unwrap();
    let t = b.estructura().await.unwrap().into_iter().find(|t| t.nombre == "Objetos").unwrap();
    assert!(t.indices.iter().any(|i| i.columnas == ["codigo"]) && t.columna("talla").unwrap().predeterminado.is_some());
    assert_eq!(t.columna("grupo").unwrap().al_borrar, AlBorrar::Cascada);
    b.eliminar("Grupos", &json!(1)).await.unwrap();
    assert_eq!(b.listar("Objetos", &Filtro::default()).await.unwrap().total, 1);
    for t in ["Objetos", "Grupos"] {
        b.eliminar_tabla(t).await.unwrap();
    }
}

async fn recorrido(b: Base) {
    let id = Columna { clave: true, automatica: true, ..col("id", Tipo::Entero) };
    b.crear_tabla(&Tabla {
        nombre: "Clientes".into(),
        columnas: vec![
            id.clone(),
            Columna { obligatoria: true, ..col("nombre", Tipo::Texto) },
            col("saldo", Tipo::Decimal),
            col("activo", Tipo::Booleano),
            col("alta", Tipo::Fecha),
            col("visto", Tipo::FechaHora),
            col("año", Tipo::Entero),
        ],
        ..Tabla::default()
    })
    .await
    .unwrap();
    b.crear_tabla(&Tabla {
        nombre: "Ventas".into(),
        columnas: vec![id, Columna { referencia: Some("Clientes".into()), ..col("cliente", Tipo::Entero) }],
        ..Tabla::default()
    })
    .await
    .unwrap();

    // El esquema leído coincide con el creado.
    let esquema = b.esquema().await.unwrap();
    assert_eq!(esquema.iter().map(|t| t.nombre.as_str()).collect::<Vec<_>>(), ["Clientes", "Ventas"]);
    let c = &esquema[0];
    assert!(c.columnas[0].clave && c.columnas[0].automatica);
    assert!(c.columnas[1].obligatoria);
    let tipos: Vec<_> = c.columnas.iter().map(|c| c.tipo).collect();
    use Tipo::*;
    assert_eq!(tipos, [Entero, Texto, Decimal, Booleano, Fecha, FechaHora, Entero]);
    assert_eq!(esquema[1].columnas[1].referencia.as_deref(), Some("Clientes"));

    // Alta, lectura, cambio.
    let ana = b
        .insertar(
            "Clientes",
            &fila(json!({"id": "", "nombre": "Ana O'Hara \"x\"; DROP TABLE", "saldo": "1234.56", "activo": true,
                         "alta": "2024-02-29", "visto": "2024-02-29T10:30", "año": 1990})),
        )
        .await
        .unwrap();
    assert_eq!(ana["id"], json!(1));
    assert_eq!(ana["nombre"], json!("Ana O'Hara \"x\"; DROP TABLE"));
    assert_eq!(numero(&ana["saldo"]), 1234.56);
    assert_eq!(ana["activo"], json!(true));
    assert_eq!(ana["alta"], json!("2024-02-29"));
    assert_eq!(ana["visto"], json!("2024-02-29 10:30:00"));
    let luis = b.insertar("Clientes", &fila(json!({"nombre": "Luis 100%", "saldo": ""}))).await.unwrap();
    assert_eq!(luis["saldo"], Value::Null);
    let cambiado = b.actualizar("Clientes", &json!(2), &fila(json!({"activo": false, "saldo": 7}))).await.unwrap();
    assert_eq!(cambiado["activo"], json!(false));
    assert_eq!(b.obtener("Clientes", &json!(2)).await.unwrap().unwrap(), cambiado);
    assert!(b.obtener("Clientes", &json!(99)).await.unwrap().is_none());
    let clave = |f: Option<Fila>| f.map(|f| f["id"].clone());
    let primero = clave(b.vecino("Clientes", &Value::Null, true).await.unwrap()).unwrap();
    let ultimo = clave(b.vecino("Clientes", &Value::Null, false).await.unwrap()).unwrap();
    assert_eq!(primero, json!(1));
    assert_eq!(clave(b.vecino("Clientes", &json!(2), false).await.unwrap()), Some(primero.clone()));
    assert!(ultimo.as_i64() > primero.as_i64());
    assert!(b.vecino("Clientes", &ultimo, true).await.unwrap().is_none());

    // Búsqueda, orden y páginas.
    let buscar = |s: &str| Filtro { buscar: s.into(), ..Default::default() };
    assert_eq!(b.listar("Clientes", &buscar("ANA")).await.unwrap().total, 1);
    assert_eq!(b.listar("Clientes", &buscar("%")).await.unwrap().total, 1, "el % se busca literal");
    let f = Filtro { orden: Some("nombre".into()), descendente: true, limite: 1, ..Default::default() };
    let pagina = b.listar("Clientes", &f).await.unwrap();
    assert_eq!((pagina.total, pagina.filas.len()), (2, 1));
    assert_eq!(pagina.filas[0]["id"], json!(2));

    // Condiciones sobre los campos: clientes 1 (Ana) y 2, con saldo y sin saldo.
    let con = async |v: Value, alguna: bool| -> Vec<Value> {
        let f = Filtro { condiciones: serde_json::from_value(v).unwrap(), alguna, ..Default::default() };
        b.listar("Clientes", &f).await.unwrap().filas.iter().map(|f| f["id"].clone()).collect()
    };
    let k = |campo: &str, operador: &str, valor: &str| json!({"campo": campo, "operador": operador, "valor": valor});
    for (campo, operador, valor) in [
        ("saldo", "mayor", "1000"), ("saldo", "igual", "1234.56"), ("alta", "menor_igual", "2024-02-29"), ("año", "mayor_igual", "1990"),
        ("nombre", "empieza", "a"), ("nombre", "contiene", "N"), ("nombre", "no_vacio", ""),
    ] {
        let si = con(json!([k(campo, operador, valor)]), false).await;
        assert!(si.contains(&json!(1)), "{campo} {operador} {valor}: {si:?}");
    }
    for (operador, contrario) in [("igual", "distinto"), ("contiene", "no_contiene"), ("vacio", "no_vacio")] {
        for (campo, valor) in [("nombre", "ana"), ("nombre", "50%"), ("nombre", "_"), ("nombre", "")] {
            let (x, y) = (con(json!([k(campo, operador, valor)]), false).await, con(json!([k(campo, contrario, valor)]), false).await);
            assert_eq!(x.len() + y.len(), 2, "{operador} y {contrario} se reparten los registros: {campo} «{valor}»");
        }
    }
    assert_eq!(con(json!([k("id", "igual", "1"), k("id", "igual", "2")]), false).await.len(), 0);
    assert_eq!(con(json!([k("id", "igual", "1"), k("id", "igual", "2")]), true).await.len(), 2);
    assert_eq!(con(json!([k("saldo", "mayor", "")]), false).await.len(), 0);
    for malo in [k("saldo", "mayor", "x"), k("nada", "vacio", ""), k("nombre", "marcado", "")] {
        let f = Filtro { condiciones: serde_json::from_value(json!([malo])).unwrap(), ..Default::default() };
        assert!(b.listar("Clientes", &f).await.is_err());
    }

    // Resúmenes para gráficos.
    for (mes, saldo, anio) in [("2024-03-05", 10, 2000), ("2024-03-20", 5, 10), ("2024-01-01", 100, 9)] {
        let f = json!({"nombre": "g", "alta": mes, "saldo": saldo, "año": anio});
        b.insertar("Clientes", &fila(f)).await.unwrap();
    }
    let resumen = |v: Value| serde_json::from_value::<Resumen>(v).unwrap();
    let pares = async |v: Value| -> Vec<(Value, f64)> {
        let filas = b.resumir("Clientes", &resumen(v)).await.unwrap();
        filas.iter().map(|f| (f["etiqueta"].clone(), numero(&f["valor"]))).collect()
    };
    assert_eq!(
        pares(json!({"grupo": "alta", "periodo": "mes", "calculo": "sumar", "campo": "saldo"})).await,
        [(json!("2024-01"), 100.0), (json!("2024-02"), 1234.56), (json!("2024-03"), 15.0)]
    );
    assert_eq!(
        pares(json!({"grupo": "alta", "periodo": "mes", "calculo": "contar", "limite": 2})).await,
        [(json!("2024-02"), 1.0), (json!("2024-03"), 2.0)],
        "se quedan los meses más recientes"
    );
    assert_eq!(pares(json!({"grupo": "nombre", "calculo": "contar", "por_valor": true})).await[0], (json!("g"), 3.0));
    let años: Vec<_> = pares(json!({"grupo": "año", "calculo": "contar"})).await.into_iter().map(|p| p.0).collect();
    assert_eq!(años, [json!(9), json!(10), json!(1990), json!(2000)], "orden numérico");
    let f = Filtro { orden: Some("año".into()), buscar: "g".into(), ..Default::default() };
    let filas = b.listar("Clientes", &f).await.unwrap().filas;
    assert_eq!(filas.iter().map(|f| f["año"].clone()).collect::<Vec<_>>(), [json!(9), json!(10), json!(2000)]);
    for malo in [
        json!({"grupo": "nombre", "periodo": "mes", "calculo": "contar"}),
        json!({"grupo": "nombre", "calculo": "sumar", "campo": "alta"}),
        json!({"grupo": "nombre", "calculo": "sumar"}),
    ] {
        assert!(b.resumir("Clientes", &resumen(malo)).await.is_err());
    }

    // Errores comprensibles.
    let error = async |r: Fila| b.insertar("Clientes", &r).await.unwrap_err().to_string();
    assert!(error(fila(json!({"saldo": 1}))).await.contains("obligatorio"));
    assert!(error(fila(json!({"nombre": "x", "alta": "2023-02-29"}))).await.contains("fecha válida"));
    assert!(error(fila(json!({"nombre": "x", "año": "abc"}))).await.contains("número entero"));
    assert!(error(fila(json!({"nada": "x"}))).await.contains("no existe"));
    b.insertar("Ventas", &fila(json!({"cliente": 1}))).await.unwrap();
    assert!(b.eliminar("Clientes", &json!(1)).await.unwrap_err().to_string().contains("relacionado"));
    assert!(b.insertar("Ventas", &fila(json!({"cliente": 50}))).await.unwrap_err().to_string().contains("relacionado"));

    // Cambios de estructura con datos dentro.
    b.agregar_columna("Clientes", &col("correo", Tipo::Texto)).await.unwrap();
    b.renombrar_columna("Clientes", "correo", "email").await.unwrap();
    assert!(b.listar("Clientes", &Filtro::default()).await.unwrap().filas[0].contains_key("email"));
    b.eliminar_columna("Clientes", "email").await.unwrap();
    let relacion = Columna { referencia: Some("Clientes".into()), ..col("otro", Tipo::Entero) };
    b.agregar_columna("Ventas", &relacion).await.unwrap();
    assert_eq!(b.esquema().await.unwrap()[1].columnas[2].referencia.as_deref(), Some("Clientes"));
    b.eliminar_columna("Ventas", "otro").await.unwrap();
    assert!(b.eliminar_columna("Clientes", "id").await.is_err());
    let obligatoria = Columna { obligatoria: true, ..col("z", Tipo::Texto) };
    assert!(b.agregar_columna("Clientes", &obligatoria).await.is_err());
    assert!(b.agregar_columna("Clientes", &col("a b", Tipo::Texto)).await.is_err());

    b.eliminar("Clientes", &json!(2)).await.unwrap();
    assert!(b.eliminar("Clientes", &json!(2)).await.is_err());
    b.eliminar_tabla("Ventas").await.unwrap();
    b.eliminar_tabla("Clientes").await.unwrap();
    assert!(b.esquema().await.unwrap().is_empty());
    estandar(&b).await;
    estructura(&b).await;
    transacciones(&b).await;
    b.cerrar().await;
}

fn servidor(variable: &str) -> Option<Servidor> {
    let Ok(datos) = std::env::var(variable) else {
        eprintln!("Motor sin probar: falta {variable}");
        return None;
    };
    let p: Vec<&str> = datos.split(':').collect();
    Some(Servidor {
        servidor: p[0].into(),
        puerto: p[1].parse().unwrap(),
        base: p[2].into(),
        usuario: p[3].into(),
        contrasena: p[4].into(),
        cifrado: false,
    })
}

#[tokio::test]
async fn sqlite() {
    let carpeta = std::env::var_os("VCARF_TEMPORAL").map_or_else(std::env::temp_dir, Into::into);
    let archivo = carpeta.join(format!("vcarf-prueba-{}.db", std::process::id()));
    let _ = std::fs::remove_file(&archivo);
    let conexion = Conexion::Sqlite { archivo: archivo.to_str().unwrap().into() };
    recorrido(Base::conectar(&conexion).await.unwrap()).await;
    std::fs::remove_file(&archivo).unwrap();
}

#[tokio::test]
async fn postgres() {
    let Some(servidor) = servidor("VCARF_PRUEBA_PG") else { return };
    let mala = Servidor { contrasena: "incorrecta".into(), ..servidor.clone() };
    assert!(Base::conectar(&Conexion::Postgres(mala)).await.is_err());
    recorrido(Base::conectar(&Conexion::Postgres(servidor)).await.unwrap()).await;
}

#[tokio::test]
async fn mariadb() {
    let Some(servidor) = servidor("VCARF_PRUEBA_MARIADB") else { return };
    let mala = Servidor { contrasena: "incorrecta".into(), ..servidor.clone() };
    assert!(Base::conectar(&Conexion::Mariadb(mala)).await.is_err());
    recorrido(Base::conectar(&Conexion::Mariadb(servidor)).await.unwrap()).await;
}

/// El mismo SQL da lo mismo en todos los motores.
/// Las mayúsculas no cuentan y los acentos sí, igual en los tres motores.
async fn letras(b: &Base, da: &impl AsyncFn(&str, Value, &str)) {
    let id = Columna { clave: true, automatica: true, ..col("id", Tipo::Entero) };
    b.crear_tabla(&Tabla { nombre: "Nombres".into(), columnas: vec![id, col("n", Tipo::Texto)], ..Tabla::default() }).await.unwrap();
    b.hacer("INSERT INTO nombres (n) VALUES ('José'), ('JOSÉ'), ('Jose'), ('ÁRBOL'), ('ñu'), ('100%'), (NULL)", &[]).await.unwrap();
    da("SELECT id FROM nombres WHERE n = 'josé' ORDER BY id", json!([]), "1 2").await;
    da("SELECT id FROM nombres WHERE n = ? ORDER BY id", json!(["jose"]), "3").await;
    da("SELECT id FROM nombres WHERE n <> 'JOSÉ' ORDER BY id", json!([]), "3 4 5 6").await;
    da("SELECT id FROM nombres WHERE n IN ('josé', ?) ORDER BY id", json!(["Árbol"]), "1 2 4").await;
    da("SELECT id FROM nombres WHERE n IN (SELECT LOWER(n) FROM nombres WHERE id = 2) ORDER BY id", json!([]), "1 2").await;
    da("SELECT id FROM nombres WHERE n IN (SELECT n FROM nombres WHERE id = 2 UNION SELECT n FROM nombres WHERE id = 5) ORDER BY id", json!([]), "1 2 5").await;
    da("SELECT a.id FROM nombres a WHERE a.n NOT IN (SELECT x.n FROM nombres x WHERE x.id <> a.id AND x.n IS NOT NULL) ORDER BY a.id", json!([]), "3 4 5 6").await;
    da("SELECT id FROM nombres WHERE n LIKE 'jos_' ORDER BY id", json!([]), "1 2 3").await;
    da("SELECT id FROM nombres WHERE n LIKE '%É' OR n LIKE ? OR n LIKE 'Ñ%' ORDER BY id", json!(["á%"]), "1 2 4 5").await;
    da("SELECT id FROM nombres WHERE n NOT LIKE '%o%' ORDER BY id", json!([]), "5 6").await;
    da("SELECT UPPER(n) AS u, LOWER(n) AS l FROM nombres WHERE id IN (1, 4, 5) ORDER BY id", json!([]), "JOSÉ,josé ÁRBOL,árbol ÑU,ñu").await;
    da("SELECT COUNT(DISTINCT n) AS a, COUNT(n) AS b FROM nombres", json!([]), "6,6").await;
    da("SELECT COUNT(*) AS c FROM nombres GROUP BY n ORDER BY c", json!([]), "1 1 1 1 1 1 1").await;
    da("SELECT LOWER(n) AS l, COUNT(*) AS c FROM nombres WHERE n IS NOT NULL GROUP BY LOWER(n) ORDER BY c DESC LIMIT 1", json!([]), "josé,2").await;
    da("SELECT a.id, b.id AS otro FROM nombres a JOIN nombres b ON a.n = b.n AND a.id < b.id", json!([]), "1,2").await;
    da("SELECT NULLIF(n, 'JOSÉ') AS x FROM nombres WHERE id < 4 ORDER BY id", json!([]), "José - Jose").await;
    da("SELECT CASE n WHEN 'josé' THEN 1 ELSE 2 END AS x FROM nombres WHERE id < 4 ORDER BY id", json!([]), "1 1 2").await;
    if b.motor() != Motor::Postgres {
        // En PostgreSQL, el orden de las letras es el de la base.
        b.hacer("INSERT INTO nombres (n) VALUES ('nz'), ('oso'), ('azul')", &[]).await.unwrap();
        da("SELECT n FROM nombres WHERE id > 3 AND n IS NOT NULL ORDER BY n", json!([]), "100% ÁRBOL azul nz ñu oso").await;
        da("SELECT DISTINCT n FROM nombres WHERE id > 3 AND n IS NOT NULL ORDER BY n DESC", json!([]), "oso ñu nz azul ÁRBOL 100%").await;
        da("SELECT MIN(n) AS a, MAX(n) AS z FROM nombres WHERE id > 3 AND n <> '100%'", json!([]), "ÁRBOL,oso").await;
    }
    // Los filtros de las tablas y los bloques hacen lo mismo.
    for (operador, valor, esperados) in [("igual", "josé", 2), ("distinto", "josé", if b.motor() == Motor::Postgres { 5 } else { 8 }), ("empieza", "JOSÉ", 2), ("contiene", "árb", 1), ("termina", "Ñu", 1)] {
        let f: Filtro = serde_json::from_value(json!({ "condiciones": [{ "campo": "n", "operador": operador, "valor": valor }] })).unwrap();
        assert_eq!(b.listar("Nombres", &f).await.unwrap().filas.len(), esperados, "{operador} {valor}");
    }
    b.eliminar_tabla("Nombres").await.unwrap();
}

async fn estandar(b: &Base) {
    let id = Columna { clave: true, automatica: true, ..col("id", Tipo::Entero) };
    let crear = async |nombre: &str, columnas: Vec<Columna>| b.crear_tabla(&Tabla { nombre: nombre.into(), columnas, ..Tabla::default() }).await.unwrap();
    crear("Personas", vec![
        id.clone(),
        Columna { obligatoria: true, ..col("nombre", Tipo::Texto) },
        col("saldo", Tipo::Decimal),
        col("activo", Tipo::Booleano),
        col("alta", Tipo::Fecha),
        col("visto", Tipo::FechaHora),
        col("edad", Tipo::Entero),
    ])
    .await;
    crear("Compras", vec![id, col("persona", Tipo::Entero), col("total", Tipo::Decimal)]).await;
    let hacer = async |s: &str, v: Value| b.hacer(s, v.as_array().unwrap()).await.unwrap_or_else(|e| panic!("{s}\n  {e}"));
    // Los números se comparan como números: «10.5000» y «10.5» son el mismo.
    let plano = |v: &Value| match v {
        Value::String(s) => s.parse::<f64>().map_or(s.clone(), |n| n.to_string()),
        Value::Number(n) => n.to_string(),
        Value::Null => "-".into(),
        v => v.to_string(),
    };
    let da = async |s: &str, v: Value, esperado: &str| {
        let r = hacer(s, v).await;
        let filas: Vec<_> = r.filas.iter().map(|f| r.columnas.iter().map(|c| plano(&f[&c.nombre])).collect::<Vec<_>>().join(",")).collect();
        assert_eq!(filas.join(" "), esperado, "{s}");
    };
    let alta = "INSERT INTO personas (nombre, saldo, activo, alta, visto, edad) VALUES (?, ?, ?, ?, ?, ?)";
    assert_eq!(hacer(alta, json!(["Ana", "10.5", true, "2026-01-31", "2026-01-31 10:20:00", 30])).await.afectados, 1);
    hacer(alta, json!(["ÑOÑO!", 20, false, "2026-02-28", null, 41])).await;
    hacer("INSERT INTO Personas (nombre, activo, alta, edad) VALUES ('bea', FALSE, '2025-12-01', 7), ('100%', 1, NULL, NULL)", json!([])).await;
    hacer("INSERT INTO compras (persona, total) VALUES (1, 5), (1, 7.25), (2, 1), (?, ?)", json!([1, 0.75])).await;

    da("SELECT nombre FROM personas WHERE nombre = ?", json!(["ANA"]), "Ana").await;
    da("SELECT nombre FROM personas WHERE nombre = 'BEA' OR nombre IN ('ana') ORDER BY nombre", json!([]), "Ana bea").await;
    da("SELECT id FROM personas WHERE nombre = 'ñoño!' OR nombre IN (?, 'x')", json!(["BEA"]), "2 3").await;
    // En los servidores, el orden de las letras es el de la base.
    if b.motor() == Motor::Sqlite {
        da("SELECT 'ñu' AS a UNION SELECT 'nz' UNION SELECT 'Oso' UNION SELECT 'Zoo' UNION SELECT 'árbol' UNION SELECT 'azul' ORDER BY a", json!([]), "árbol azul nz ñu Oso Zoo").await;
    }
    da("SELECT id FROM personas WHERE nombre LIKE 'b%' OR nombre LIKE ?", json!(["%o!"]), "2 3").await;
    da("SELECT nombre FROM personas WHERE id IN (?) ORDER BY id DESC", json!([[1, 3]]), "bea Ana").await;
    da("SELECT COUNT(*) FROM personas WHERE id IN (?)", json!([[]]), "0").await;
    da("SELECT COUNT(*) FROM personas WHERE id NOT IN (?)", json!([[]]), "4").await;
    // Lo vacío va primero en todos.
    da("SELECT id, saldo FROM personas ORDER BY saldo, id", json!([]), "3,- 4,- 1,10.5 2,20").await;
    da("SELECT id FROM personas ORDER BY saldo DESC, id DESC LIMIT 2 OFFSET 1", json!([]), "1 4").await;
    da("SELECT id FROM personas WHERE activo AND edad > ?", json!([29.5]), "1").await;
    da("SELECT id FROM personas WHERE activo = ? ORDER BY 1", json!([false]), "2 3").await;
    da("SELECT id FROM personas WHERE alta BETWEEN ? AND '2026-01-31'", json!(["2026-01-01"]), "1").await;
    da("SELECT id FROM personas WHERE visto > ? AND alta < ?", json!(["2026-01-31", "2026-01-31 08:00:00"]), "1").await;
    da("SELECT YEAR(alta) AS a, MONTH(alta) AS m, DAY(visto) AS d FROM personas WHERE id = 1", json!([]), "2026,1,31").await;
    da("SELECT COUNT(*) AS n FROM personas WHERE alta <= CURRENT_DATE AND CURRENT_TIMESTAMP > '2026-01-01'", json!([]), "3").await;
    // Las divisiones llevan decimales y entre cero dan vacío.
    da("SELECT 7 / 2 AS a, 7 % 4 AS b, 1 / 0 AS c, -(2 + 3) * 2 AS d, ROUND(edad / 7, 2) AS e FROM personas WHERE id = 1", json!([]), "3.5,3,-,-10,4.29").await;
    da("SELECT nombre || ' ' || edad AS a, LENGTH(nombre) AS b, SUBSTR(nombre, 1, ?) AS c, CONCAT(saldo, '') AS d FROM personas WHERE id = 3", json!([2]), "bea 7,3,be,").await;
    da("SELECT LENGTH(nombre) AS n, UPPER('a') AS u, REPLACE(nombre, 'O!', '') AS r FROM personas WHERE id = 2", json!([]), "5,A,ÑOÑ").await;
    da("SELECT CASE WHEN saldo IS NULL THEN 'sin' ELSE 'con' END AS s, COALESCE(saldo, ?) AS t FROM personas ORDER BY id", json!([0]), "con,10.5 con,20 sin,0 sin,0").await;
    da("SELECT CASE edad WHEN 7 THEN 1 WHEN 30 THEN 2 END AS s FROM personas ORDER BY id", json!([]), "2 - 1 -").await;
    da(
        "SELECT p.nombre, COUNT(c.id) AS n, SUM(c.total) AS t FROM personas p LEFT JOIN compras AS c ON c.persona = p.id GROUP BY p.nombre, p.id HAVING COUNT(c.id) > ? ORDER BY t DESC, p.id",
        json!([0]),
        "Ana,3,13 ÑOÑO!,1,1",
    )
    .await;
    da("SELECT SUM(edad) AS s, AVG(saldo) AS a, MIN(nombre) AS m, MAX(alta) AS x, COUNT(DISTINCT activo) AS d FROM personas", json!([]), "78,15.25,100%,2026-02-28,2").await;
    // El cálculo es decimal también dentro de la base.
    da("SELECT COUNT(*) AS n FROM personas WHERE id = 1 AND 0.1 + 0.2 = 0.3 AND 1.1 * 3 = 3.3 AND 1 - 0.9 = 0.1", json!([]), "1").await;
    da("SELECT ROUND(1.005, 2) AS a, ROUND(-1.005, 2) AS b, ROUND(2.675, 2) AS c, ROUND(1.45, 1) AS d, ROUND(2.5) AS e, ROUND(1.0049, 2) AS f FROM personas WHERE id = 1", json!([]), "1.01,-1.01,2.68,1.5,3,1").await;
    hacer("INSERT INTO compras (id, persona, total) VALUES (101, 99, 0.1), (102, 99, 0.1), (103, 99, 0.1), (104, 98, 12345678901.2345)", json!([])).await;
    da("SELECT persona FROM compras GROUP BY persona HAVING SUM(total) = 0.3", json!([]), "99").await;
    da("SELECT total + 0.0001 AS t FROM compras WHERE total = ?", json!(["12345678901.2345"]), "12345678901.2346").await;
    hacer("UPDATE compras SET total = total * 1.1 WHERE id = 101", json!([])).await;
    da("SELECT total FROM compras WHERE total = 0.11", json!([]), "0.11").await;
    hacer("DELETE FROM compras WHERE id > 100", json!([])).await;
    // Un campo con medida redondea a sus decimales y nunca pierde la parte alta.
    let id = Columna { clave: true, automatica: true, ..col("id", Tipo::Entero) };
    crear("Medidas", vec![id, Columna { nativo: "numeric(6,2)".into(), ..col("v", Tipo::Decimal) }]).await;
    hacer("INSERT INTO medidas (v) VALUES (1.005), (?), (9999.994)", json!(["-2.675"])).await;
    da("SELECT v FROM medidas ORDER BY id", json!([]), "1.01 -2.68 9999.99").await;
    for (s, v) in [("UPDATE medidas SET v = v + 0.01 WHERE id = ?", json!([3])), ("INSERT INTO medidas (v) VALUES (?)", json!(["12345"]))] {
        assert!(b.hacer(s, v.as_array().unwrap()).await.is_err(), "{s}");
    }
    assert!(mensaje(b.insertar("Medidas", &fila(json!({ "v": "9999.995" }))).await).contains("4 cifras enteras"));
    let f = b.insertar("Medidas", &fila(json!({ "v": "0.125" }))).await.unwrap();
    assert_eq!(numero(&f["v"]), 0.13);
    da("SELECT COUNT(*) AS n FROM medidas", json!([]), "4").await;
    let medida = |c: &str| Columna { nativo: c.into(), ..col("v", Tipo::Decimal) };
    let m = async || vcarf_datos::medida(&b.esquema().await.unwrap().into_iter().find(|t| t.nombre == "Medidas").unwrap().columnas[1].nativo);
    assert_eq!(m().await, Some((6, 2)));
    assert!(mensaje(b.cambiar_columna("Medidas", "v", &medida("numeric(6,1)")).await).contains("sin perder cifras"));
    assert!(mensaje(b.cambiar_columna("Medidas", "v", &medida("numeric(5,2)")).await).contains("sin perder cifras"));
    b.cambiar_columna("Medidas", "v", &medida("numeric(15,6)")).await.unwrap();
    assert_eq!(m().await, Some((15, 6)));
    hacer("UPDATE medidas SET v = 1.1234565 WHERE id = 1", json!([])).await;
    da("SELECT v FROM medidas ORDER BY id LIMIT 2", json!([]), "1.123457 -2.68").await;
    da("SELECT SUM(total) AS s FROM compras WHERE id > 99", json!([]), "-").await;
    da("SELECT DISTINCT persona FROM compras ORDER BY persona DESC", json!([]), "2 1").await;
    da("SELECT nombre FROM personas WHERE id = 1 UNION SELECT nombre FROM personas WHERE id < 4 UNION ALL SELECT 'z' ORDER BY nombre DESC LIMIT 1", json!([]), "z").await;
    da("SELECT nombre FROM personas p WHERE EXISTS (SELECT id FROM compras WHERE persona = p.id AND total > ?) AND p.saldo < (SELECT MAX(saldo) FROM personas)", json!([1]), "Ana").await;
    da("SELECT id FROM personas WHERE id NOT IN (SELECT persona FROM compras) AND nombre IN (SELECT UPPER(nombre) FROM personas) ORDER BY id", json!([]), "3 4").await;

    fechas(b, &da).await;
    letras(b, &da).await;

    assert_eq!(hacer("UPDATE personas SET edad = edad + ?, saldo = COALESCE(saldo, 0) + 1.5, visto = CURRENT_TIMESTAMP WHERE id >= ?", json!([1, 3])).await.afectados, 2);
    // Sin cambios de verdad también cuentan los registros encontrados.
    assert_eq!(hacer("UPDATE personas SET edad = edad WHERE id < 3", json!([])).await.afectados, 2);
    da("SELECT edad, saldo FROM personas WHERE visto IS NOT NULL AND id > 1 ORDER BY id", json!([]), "8,1.5 -,1.5").await;
    hacer("INSERT INTO compras (persona, total) SELECT id, saldo FROM personas WHERE id > ?", json!([2])).await;
    assert_eq!(hacer("DELETE FROM compras WHERE persona IN (SELECT id FROM personas WHERE activo = 0)", json!([])).await.afectados, 2);

    // Dentro de una transacción también, y se deshace.
    let t = b.iniciar().await.unwrap();
    t.hacer("DELETE FROM compras", &[]).await.unwrap();
    assert!(t.hacer("INSERT INTO compras (id, total) VALUES (1, 1), (1, 1)", &[]).await.is_err());
    assert!(t.hacer("SELECT id FROM compras", &[]).await.unwrap().filas.is_empty());
    t.deshacer().await.unwrap();
    da("SELECT COUNT(*) FROM compras", json!([]), "4").await;

    for (s, v, motivo) in [
        ("SELECT id FROM personas WHERE edad > ?", json!(["mucho"]), "«edad» debe ser un número"),
        ("SELECT id FROM personas WHERE id = ?", json!([]), "1 «?» y se han dado 0"),
        ("SELECT id FROM vcarf_usuarios", json!([]), "no existe"),
    ] {
        let m = mensaje(b.hacer(s, v.as_array().unwrap()).await);
        assert!(m.contains(motivo), "{m}");
    }
    b.eliminar_tabla("Compras").await.unwrap();
    b.eliminar_tabla("Personas").await.unwrap();
}

/// Las fechas, entre comillas y con el día o el año delante, y lo que cada base escribe a su manera.
async fn fechas(b: &Base, da: &impl AsyncFn(&str, Value, &str)) {
    for s in ["'31/01/2026'", "\"31/01/2026\"", "'2026-01-31'", "\"31-1-2026\"", "[alta]"] {
        da(&format!("SELECT id FROM personas WHERE alta = {s} AND id = 1"), json!([]), "1").await;
    }
    da("SELECT id FROM personas WHERE alta = ?", json!(["31/1/2026"]), "1").await;
    da("SELECT id FROM personas WHERE \"1/1/2026\" < alta ORDER BY id", json!([]), "1 2").await;
    da("SELECT id FROM personas WHERE visto BETWEEN '31/01/2026 9:00' AND \"31/01/2026 10:20\"", json!([]), "1").await;
    da("SELECT id FROM personas WHERE nombre = \"ana\" OR \"nombre\" = \"BEA\" ORDER BY \"id\"", json!([]), "1 3").await;
    // Con hora y sin hora: el día solo son las doce de la noche.
    da("SELECT id FROM personas WHERE visto > alta AND DATE(visto) = alta AND DATE(visto) IN ('31/01/2026')", json!([]), "1").await;
    da("SELECT COUNT(*) AS n FROM personas WHERE DATEADD('h', 0, alta) = alta AND alta IN (DATEADD('h', 0, alta)) AND alta BETWEEN DATEADD('h', 0, alta) AND alta", json!([]), "3").await;
    da("SELECT COUNT(*) AS n FROM personas WHERE DATEADD('h', 0, alta) IN (SELECT alta FROM personas)", json!([]), "3").await;
    da("SELECT HOUR(visto) AS h, MINUTE(visto) AS m, SECOND(visto) AS s, WEEKDAY(visto) AS d, DATE(visto) AS f FROM personas WHERE id = 1", json!([]), "10,20,0,7,2026-01-31").await;
    // El 31 de enero más un mes es el 28 de febrero.
    da("SELECT DATEADD('m', 1, alta) AS a, DATEADD(\"yyyy\", -1, alta) AS b, DATEADD(day, ?, alta) AS c, DATEADD('q', 1, alta) AS d, DATEADD('ww', 1, alta) AS e FROM personas WHERE id = 1", json!([5]), "2026-02-28,2025-01-31,2026-02-05,2026-04-30,2026-02-07").await;
    da("SELECT DATEADD('h', 14, visto) AS a, DATEADD('n', -21, visto) AS b, DATEADD('s', 30, '31/01/2026 23:59:45') AS c, DATEADD('m', 1, visto) AS d FROM personas WHERE id = 1", json!([]), "2026-02-01 00:20:00,2026-01-31 09:59:00,2026-02-01 00:00:15,2026-02-28 10:20:00").await;
    da("SELECT alta + 1 AS a, alta - ? AS b, 1 + alta AS c, alta - '01/01/2026' AS d, alta - ? AS e, '01/02/2026' - alta AS f FROM personas WHERE id = 1", json!([31, "1/1/2026"]), "2026-02-01,2025-12-31,2026-02-01,30,30,1").await;
    da("SELECT id FROM personas WHERE alta >= CAMBIA - 30".replace("CAMBIA", "DATEADD('d', 0, '28/02/2026')").as_str(), json!([]), "1 2").await;
    da(
        "SELECT DATEDIFF('d', alta, '01/03/2026') AS a, DATEDIFF('ww', alta, '01/03/2026') AS b, DATEDIFF('m', ?, alta) AS c, DATEDIFF('q', '31/12/2025', alta) AS d, DATEDIFF('yyyy', ?, alta) AS e, DATEDIFF('h', alta, visto) AS f, DATEDIFF('n', visto, alta) AS g, DATEDIFF('s', '31/01/2026 10:19:30', visto) AS h FROM personas WHERE id = 1",
        json!(["31/12/2024", "31/12/1999"]),
        "29,4,13,1,27,10,-620,30",
    )
    .await;
    da("SELECT DATEDIFF('01/03/2026', alta) AS a FROM personas WHERE id = 1", json!([]), "29").await;
    // Lo que cada base llama a su manera.
    da("SELECT IFNULL(saldo, 0) AS a, IIF(edad > 30, \"mayor\", \"menor\") AS b, LEFT(nombre, 2) AS c, RIGHT(nombre, 2) AS d, LEN(nombre) AS e, UCASE(nombre) AS f, RIGHT(nombre, 0) AS g FROM personas WHERE id = 3", json!([]), "0,menor,be,ea,3,BEA,").await;
    da("SELECT COUNT(*) AS n FROM personas WHERE alta <= CURDATE() AND NOW() >= CURRENT_DATE() AND GETDATE() > '01/01/2026'", json!([]), "3").await;
    da("SELECT TOP 2 id FROM personas ORDER BY id", json!([]), "1 2").await;
    da("SELECT id FROM personas ORDER BY id LIMIT 1, 2", json!([]), "2 3").await;
    da("SELECT p.id, SUM(c.total) AS t FROM personas p, compras c WHERE c.persona = p.id GROUP BY p.id ORDER BY p.id", json!([]), "1,13 2,1").await;
    da("SELECT p.id FROM compras c RIGHT JOIN personas p ON c.persona = p.id WHERE c.id IS NULL ORDER BY p.id /* los que no compran */", json!([]), "3 4").await;
    da("SELECT COUNT(*) AS n FROM personas p CROSS JOIN compras c", json!([]), "16").await;
    // Una suma larga no puede tardar más que una corta.
    da(&format!("SELECT 1{} AS s", " + 1".repeat(50)), json!([]), "51").await;
    // El editor de órdenes, igual en todas.
    use vcarf_datos::guion::separar;
    let comun = async |s: &str| b.hacer_comun(&separar(Motor::Sqlite, s), 10).await;
    let r = comun("SELECT nombre, saldo, activo, alta FROM personas WHERE nombre = \"ANA\"; SELECT id FROM personas WHERE id = 0").await.unwrap();
    assert_eq!(r[0].columnas, ["nombre", "saldo", "activo", "alta"]);
    assert_eq!(r[0].filas, [["Ana", "10.5", "Sí", "2026-01-31"].map(|s| Some(s.to_string())).to_vec()]);
    assert_eq!((r[1].columnas.clone(), r[1].filas.len()), (vec!["id".to_string()], 0));
    let r = comun("UPDATE personas SET alta = \"1/2/2026\" WHERE id = 1; UPDATE personas SET alta = '31/01/2026' WHERE alta = '2026-02-01'").await.unwrap();
    assert_eq!(r.iter().map(|r| r.afectados).collect::<Vec<_>>(), [1, 1]);
    assert!(comun("SELECT 1 AS a; SELECT nada FROM personas").await.unwrap_err().to_string().contains("Orden 2 de 2"));
}
