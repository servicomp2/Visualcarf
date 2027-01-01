/// Ejecuta la misma expresión sobre el motor que corresponda.
macro_rules! en_motor {
    ($tipo:ident, $base:expr, $modulo:ident, $pool:ident => $cuerpo:expr) => {
        match $base {
            #[cfg(feature = "sqlite")]
            $tipo::Sqlite($pool) => {
                #[allow(unused_imports)]
                use crate::sqlite as $modulo;
                $cuerpo
            }
            #[cfg(feature = "postgres")]
            $tipo::Postgres($pool) => {
                #[allow(unused_imports)]
                use crate::postgres as $modulo;
                $cuerpo
            }
            #[cfg(feature = "mariadb")]
            $tipo::Mariadb($pool) => {
                #[allow(unused_imports)]
                use crate::mariadb as $modulo;
                $cuerpo
            }
        }
    };
}
