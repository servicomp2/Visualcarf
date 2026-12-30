//! Las mismas pruebas para cada motor. PostgreSQL y MariaDB se prueban si existen
//! VCARF_PRUEBA_PG y VCARF_PRUEBA_MARIADB, con el formato servidor:puerto:base:usuario:contraseña. La base debe estar vacía:
//! herramientas/pruebas.sh prepara un servidor temporal.

use serde_json::{Value, json};
use vcarf_datos::*;

fn col(nombre: &str, tipo: Tipo) -> Columna {
    Columna {
        nombre: nombre.into(),
        tipo,
        nativo: String::new(),
        obligatoria: false,
        clave: false,
        automatica: false,
        referencia: None,
    }
}

fn fila(v: Value) -> Fila {
    v.as_object().unwrap().clone()
}

fn numero(v: &Value) -> f64 {
    v.as_str().unwrap().parse().unwrap()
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
    })
    .await
    .unwrap();
    b.crear_tabla(&Tabla {
        nombre: "Ventas".into(),
        columnas: vec![id, Columna { referencia: Some("Clientes".into()), ..col("cliente", Tipo::Entero) }],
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
    if !matches!(b, Base::Sqlite(_)) {
        b.eliminar_columna("Ventas", "otro").await.unwrap();
    }
    assert!(b.eliminar_columna("Clientes", "id").await.is_err());
    let obligatoria = Columna { obligatoria: true, ..col("z", Tipo::Texto) };
    assert!(b.agregar_columna("Clientes", &obligatoria).await.is_err());
    assert!(b.agregar_columna("Clientes", &col("a b", Tipo::Texto)).await.is_err());

    b.eliminar("Clientes", &json!(2)).await.unwrap();
    assert!(b.eliminar("Clientes", &json!(2)).await.is_err());
    b.eliminar_tabla("Ventas").await.unwrap();
    b.eliminar_tabla("Clientes").await.unwrap();
    assert!(b.esquema().await.unwrap().is_empty());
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
    let archivo = std::env::temp_dir().join(format!("vcarf-prueba-{}.db", std::process::id()));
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
