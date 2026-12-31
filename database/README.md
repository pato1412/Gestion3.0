# Scripts de base de datos

Scripts de SQL Server que necesita Gestión, organizados como migraciones
numeradas.

## Bases de datos

| Base | Qué es | Uso |
|------|--------|-----|
| **ENSEMBLE** | Base propia de Luz Azul. | Acá se desarrollan todos los proyectos: las migraciones de esta carpeta se corren en ENSEMBLE. |
| **EMP001** | Base del ERP viejo (TEMPO_ERP). | Tiene productos y algunas configuraciones. Desde ENSEMBLE se consulta, no se modifica. |

## Conexión al servidor

Los datos de conexión van en `conexion.env`, que **no se versiona** (está en
`.gitignore`). Para crearlo, copiá `conexion.env.example` como `conexion.env`
y completá servidor, usuario, clave y los nombres de las dos bases. Si algo
cambia, se edita solo ese archivo.

`sql.ps1` usa esos datos para correr consultas o scripts. La clave se le pasa
a `sqlcmd` por variable de entorno, así que no queda en la línea de comandos
ni en el historial. Las bases se indican por alias: `Ensemble` o `Tempo`
(EMP001).

```powershell
.\database\sql.ps1 -Base Tempo -Query "SELECT name FROM sys.tables ORDER BY name"
.\database\sql.ps1 -Base Ensemble -Archivo .\database\migrations\001_clasificaciones_tablas.sql
```

Si Windows no deja ejecutar el script por la política de ejecución:
`powershell -ExecutionPolicy Bypass -File .\database\sql.ps1 ...`

### Otras instancias

Además de la nuestra, `sql.ps1 -Instancia Propionico` consulta la instancia del
franquiciado Propionico (su propia ENSEMBLE y su EMP001, con sus productos). Sus
datos van en `conexion.env` con el prefijo `PROPIONICO_` (ver
`conexion.env.example`). Sin `-Instancia`, se usa la nuestra.

```powershell
.\database\sql.ps1 -Instancia Propionico -Base Ensemble -Archivo .\database\diagnostico_ensemble.sql
```

- `crear_usuario_lectura.sql`: crea en una instancia el usuario de solo lectura
  (`claude_user`: lectura y definiciones en ENSEMBLE y EMP001, sin escritura).
  Lo corre un administrador después de reemplazar `<CLAVE>`; la clave va solo a
  `conexion.env`.
- `diagnostico_ensemble.sql`: muestra qué migraciones tiene una ENSEMBLE (útil
  para instancias copiadas de la nuestra en algún momento).

## Cómo correrlos

Correr los archivos de `migrations/` **en orden**, conectado a **ENSEMBLE**.
Desde SSMS, abrí cada archivo y ejecutalo. Desde la terminal:

```powershell
.\database\sql.ps1 -Base Ensemble -Archivo .\database\migrations\001_clasificaciones_tablas.sql
.\database\sql.ps1 -Base Ensemble -Archivo .\database\migrations\002_clasificaciones_procedimientos.sql
```

El script corta ante el primer error. Para crear objetos hace falta un usuario
con permisos de escritura: `claude_user` es solo de lectura.

Todos los scripts se pueden **volver a correr sin error**: si un objeto ya
existe, no se vuelve a crear. Si un script falla a la mitad, corregí el
problema y corrélo de nuevo.

## Reglas para agregar scripts

- Un cambio nuevo es un archivo nuevo con el número siguiente:
  `003_<descripcion>.sql`. **No se modifican scripts que ya se corrieron en
  producción**; los cambios van en una migración nueva.
- Tablas, índices y constraints: dentro de `IF OBJECT_ID(...) IS NULL` o
  `IF NOT EXISTS (SELECT 1 FROM sys...)`.
- Procedimientos y vistas: `CREATE OR ALTER`.
- Datos iniciales: `INSERT ... WHERE NOT EXISTS`.
- Sin `USE <base>`: el script corre sobre la base a la que te conectás.
- Separar cada objeto con `GO`.

## Migraciones

| Archivo | Contenido |
|---------|-----------|
| `001_clasificaciones_tablas.sql` | `TiposClasificacion`, `Clasificaciones` (árbol con orden por usuario, segmentado por tipo), `ProductoClasificaciones`. |
| `002_clasificaciones_procedimientos.sql` | `Clasificaciones_ObtenerArbol`, `_Insertar`, `_Reordenar`, `_Mover`, `_ObtenerProductos`; `ProductoClasificaciones_Guardar`, `_ObtenerPorProducto`. **No se corrió y no hace falta**: esa lógica está en el webservice Ensemble (`ClasificacionesController`). Además usa `OPENJSON`, que necesita compatibilidad 130 y ENSEMBLE tiene 120. |
| `003_calendario_recordatorios.sql` | `CalendarioRecordatorios`: recordatorios por establecimiento asociados a una clasificación (día, frecuencia y última fecha), con FK a `GWREstablecimientos` y `Clasificaciones`. |
| `004_datos_calendario_recordatorios.sql` | Carga inicial de los recordatorios que estaban configurados (658). Crea como raíz las clasificaciones del tipo 1 que falten (las busca sin distinguir mayúsculas ni acentos) y no toca recordatorios que ya existan para el mismo establecimiento, clasificación y día. Corta sin cambiar nada si falta un establecimiento o si una clasificación está repetida. |
| `005_productos_desde_emp001.sql` | `Productos`, `ListasPrecios`, `RelProductosListasPrecios` (+ vista `RelProductosListasPreciosView`), `UnidadesMedida` y `TipoUnidadesMedida`, con la misma estructura e IDs que en EMP001, y copia de sus datos. Proveedor y fórmula quedan como valores sin FK; las cuentas contables (`CuentaIdVtas`, `SubCuentaIdVtas`, `CuentaIdCpras`, `SubCuentaIdCpras`) no se pasan. Re-ejecutable: copia solo lo que falta y avisa cuántos registros difieren de EMP001 (no los pisa). Correrla en el corte del ERP. |
| `006_devoluciones_fk_detalle.sql` | FK de `DevolucionesPlanillasDetalle` a `DevolucionesPlanillas` con `ON DELETE CASCADE` (borrar la planilla borra su detalle) e índice por `DevolucionId`. Corta sin cambiar nada si hay renglones huérfanos. |
| `007_token_api_largo.sql` | Agranda `GWREstablecimientos.TempoAPIToken` de `VARCHAR(100)` a `VARCHAR(2000)`: el token de Ayres POS tiene 242 caracteres y no se podía guardar. |
| `008_devoluciones_fecha_recepcion.sql` | Agrega `DevolucionesPlanillas.FechaRecepcion` (NULL mientras el depósito no recibió la planilla). |
| `009_wslogevents_indice_etiqueta.sql` | Índice de `WSlogEvents` por `EstablecimientoId` + `Etiqueta` (incluye `TipoError` y `Procesado`). Los UPDATE y DELETE de los logs de Hasar recorrían y bloqueaban la tabla entera. Online en Enterprise/Developer; corta a los 30 s si la tabla está bloqueada. |
| `010_permisos_recepcion_administrador.sql` | Agrega a `PermisosGestion` los permisos `RecepcionDevoluciones` y `EsAdministrador` (`BIT NOT NULL DEFAULT 0`: todos los usuarios quedan sin el permiso). Correrla antes de publicar Ensemble. |
| `011_productos_abm.sql` | Para el ABM de productos (después de la 005): `ProductoClasificaciones` acepta los tipos 2 (pedidos) y 3 (precios), una clasificación por tipo (índice único) y FK a `dbo.Productos`; el sinónimo `ProductosEmpresa` pasa a apuntar a `dbo.Productos` de ENSEMBLE. Corta sin cambiar nada si hay datos que lo impiden. |
| `012_devoluciones_envio_mercaderia.sql` | Agrega `DevolucionesPlanillasDetalle.EnvioMercaderia` (`BIT NULL`): en la recepción el depósito indica si la mercadería de cada renglón se envía (1) o se descarta (0). Correrla antes de publicar Ensemble. |
| `013_devoluciones_nota_credito.sql` | Agrega `DevolucionesPlanillas.NotaCredito` (`VARCHAR(50) NULL`): el número de la nota de crédito que carga el depósito; con la nota cargada la planilla queda "Generada". Correrla antes de publicar Ensemble. |
| `014_usuarios_gestion.sql` | Crea `UsuariosGestion` y `UsuariosGestionEstablecimientos`: usuarios propios de los establecimientos con `PlataformaTempo = 'AY'`, porque Ayres no tiene API de usuarios. La clave se guarda solo como hash con sal; los permisos siguen en `PermisosGestion`. |
| `015_sincronizar_productos_desde_emp001.sql` | Deja `Productos`, `RelProductosListasPrecios`, `ListasPrecios`, `UnidadesMedida` y `TipoUnidadesMedida` de ENSEMBLE iguales a EMP001: agrega lo que falta, actualiza lo que cambió y quita los precios que ya no están en EMP001. No toca lo que está solo en ENSEMBLE, pero **pisa los cambios hechos desde el ABM** en lo que también existe en EMP001 (hasta el corte el maestro es EMP001). Todo o nada. Se corre las veces que haga falta y por última vez el día del corte del ERP. |
| `016_sincronizar_productos_procedimiento.sql` | Procedimiento `dbo.SincronizarProductosDesdeEMP001`: lo mismo que la 015, para correr solo cada 6 horas mientras dure la migración a Ayres (los precios se siguen calculando en EMP001). No falla si EMP001 cambia mientras corre (informa lo pendiente para la próxima corrida), no deja correr dos a la vez y devuelve una fila con lo que hizo. Se programa con `jobs/sincronizar_productos_emp001.sql`. Cuando se apague EMP001, borrar el job y el procedimiento. |
| `017_establecimientos_sin_conexion_tempo_erp.sql` | Quita de `GWREstablecimientos` las columnas `Server`, `UID`, `PWD` y `DBNAME` (conexión directa a Tempo ERP escritorio, plataforma DSK, que no usa nadie). **Correrla después de publicar Ensemble, WSMaestros y WSIntegraTempo**: las versiones anteriores piden esas columnas y sin ellas no encuentran ningún establecimiento. Re-ejecutable; corta sin cambiar nada si un índice usa alguna columna. |
| `018_establecimientos_lista_precios.sql` | Agrega `GWREstablecimientos.ListaPrecioId` (NOT NULL, por defecto 8 Franquicias, FK a `ListasPrecios`) y la carga con la lista que hoy tiene cada local en EMP001 (cliente con contacto tipo 6). WSMaestros deja de buscarla en EMP001. **Correrla antes de publicar WSMaestros y Ensemble**: las versiones nuevas leen la columna y, sin ella, todos los locales caerían en la lista 8 y el ABM de listas quedaría vacío. Necesita EMP001 para la carga inicial. Re-ejecutable: si la columna existe no hace nada. |
| `019_productos_sincro_precios_frq.sql` | Agrega `Productos.SincroPreciosFRQ` (BIT NOT NULL, por defecto 0): los productos cuyos precios Gestión 2.0 carga en las licencias de las franquicias. Reemplaza la clasificación 2 "Sincro Precios FRQ" de EMP001 y la carga desde ahí. Recrea `SincronizarProductosDesdeEMP001` (016) para que la mantenga igual a EMP001 hasta el corte. **Correrla antes de publicar WSMaestros**: la versión nueva lee la columna y, sin ella, la actualización de precios no traería productos. Necesita EMP001. Re-ejecutable: si la columna existe no la vuelve a cargar y solo recrea el procedimiento. |
| `020_clasificaciones_ensemble.sql` | Todas las clasificaciones de productos que se usaban de EMP001 pasan a ENSEMBLE, que desde ahí es el maestro. (1) Proveedores del aplicativo de pedidos: "Aa Realizar Pedidos" (139) -> tipo 2 de `Clasificaciones` (empareja por nombre sin prefijo, borra las del tipo 2 que no están en EMP001, copia el proveedor de cada producto a `ProductoClasificaciones` y agrega `ConfigPedidoProveedor.ClasificacionId`). (2) Mails de los proveedores: tabla nueva `ClasificacionEmails`, con mails propios por local (Sucre y Bahía Blanca, que antes estaban fijos en Gestión 2.0). (3) "Ab Combina Pedidos" (354) -> tipo nuevo 4 "Producto combinable". (4) Atributos nuevos de `Productos`: `Almacen`, `PreciosWeb`, `Balanza`, `DiasVencimiento`, `ProductoOpcional`, `PromoChauIVA`, `EsPrueba` y `ElaboradoEnLocal`. (5) `SincronizarProductosDesdeEMP001` deja de sincronizar `SincroPreciosFRQ`. **Correrla antes de publicar WSMaestros, WSHasar, WebsiteWebApp y la versión nueva de Gestión 2.0**. Necesita EMP001. Corta sin cambiar nada si algo no empareja. Re-ejecutable: si `ClasificacionEmails` existe solo recrea el procedimiento. |
| `021_sincronizar_solo_precios.sql` | Corte del Tempo ERP: `SincronizarProductosDesdeEMP001` pasa a traer solo los precios de las listas (actualiza los que cambiaron y agrega los que faltan, de productos y listas que existen en ENSEMBLE), porque el software externo de actualización de precios sigue calculando en EMP001 hasta Ayres. Productos, unidades y listas se editan solo en el configurador; no se borran precios. **Correrla en el corte**, después de una última corrida del procedimiento anterior. No volver a correr la 016 ni la 020 después de esta. Re-ejecutable (CREATE OR ALTER). |
| `022_clasificaciones_precios.sql` | Arma el árbol del Aplicativo de precios (tipo 3 de `Clasificaciones`) con las hijas de "Z Lista precios" (EMP001, 511), con su jerarquía y el orden de creación, y copia a `ProductoClasificaciones` la clasificación de precios de cada producto. Si un producto está en varias, queda la más específica (la de nivel más profundo); si quedan dos del mismo nivel, corta sin cambiar nada. Necesita EMP001. Re-ejecutable: si el tipo 3 ya tiene clasificaciones no hace nada. |
| `023_config_asientos_lista_precios.sql` | Agrega `ConfigAsientos.ListaPreciosId` (NULL, FK a `ListasPrecios`) y pone la lista 1 (Público) en "Retiro de influencer" (ConfigId 22). Los conceptos con lista los ven en Gestión 3.0 solo los locales propios, que ven el detalle valorizado con esa lista y con IVA; Gestión 2.0 suma esa valorización al mail y al Excel (el asiento sigue a costo). **Correrla antes de publicar Ensemble**. Re-ejecutable: si la columna existe no hace nada. |
| `024_recordatorios_desde_emp001.sql` | Trae del Tempo ERP (EMP001, contactos tipo 6/7 de `RelClientesContactos`) la última fecha de cada recordatorio y los cambios de día hechos después de la 004. Para cada local + clasificación que está en el Tempo ERP deja `CalendarioRecordatorios` igual: actualiza la fecha si es más nueva, pasa al día nuevo los que cambiaron, borra los que sobran y agrega los que faltan. Lo que no está en el Tempo ERP (Cagnoli, Quesos esp, Tonadita y Veganos a pedido) no se toca. Si una fila del origen no se puede interpretar, corta sin cambiar nada. Necesita EMP001. Re-ejecutable: las fechas nunca vuelven atrás. |
| `025_mails_recordatorios_desde_emp001.sql` | Pasa a `ClasificacionEmails` los mails del calendario de recordatorios que estaban en el Tempo ERP (contactos tipo 7), como mails propios de cada local en cada clasificación de recordatorios. Si un local tenía varios mails (locales que comparten cliente), quedan solo los que están en sus `RelEstablecimientosNotificaciones`; si ninguno está, no carga nada y lo lista. Correrla después de la 024. Necesita EMP001. Re-ejecutable: no toca los local + clasificación que ya tienen mails. |
| `026_recordatorios_sin_dia_fijo.sql` | Borra de `CalendarioRecordatorios` los recordatorios de "Cagnoli a pedido", "Quesos esp a pedido", "Tonadita a pedido" y "Veganos" (se piden sin día fijo; venían de la 004) y los de PalermoSoho (152, dado de baja). Las clasificaciones no se tocan. Si las clasificaciones no existen una sola vez o el 152 no es PalermoSoho de baja, corta sin borrar. Re-ejecutable. |
| `027_recordatorios_locales_cliente_compartido.sql` | Les crea recordatorios propios a los locales que en el Tempo ERP compartían cliente y recibían los recordatorios del otro local: La Plata C13, C7 y C19 copian los de Ensenada, y Cipolletti los de Cipolletti 2 (mismos días, frecuencias y última fecha), cada uno con su mail en `ClasificacionEmails`. Valida los ids y nombres de los locales; si no coinciden, corta sin cambiar nada. Correrla después de la 026. Re-ejecutable. |
| `028_tipos_notificacion.sql` | Tipos de notificación por mail: crea `TiposNotificacion` (1 Aplicativo de pedidos, 2 Ajustes de inventario, 3 Cierre de caja, 4 Faltantes de pedido, 5 Pedido de influencer); a `RelEstablecimientosNotificaciones` le agrega clave primaria (`RelNotificacionId`), `EstablecimientoId` NULL (= todos los establecimientos, se suma a los mails propios), claves foráneas e índice único (tipo + establecimiento + mail), y copia los mails del tipo 1 a los tipos 2 y 3. Compatible con lo publicado. **Correrla antes de publicar WSMaestros, Ensemble y Gestión 2.0** con los tipos. Re-ejecutable. |
| `029_config_asientos_tipo_notificacion.sql` | Agrega `ConfigAsientos.TipoNotificacionId` (NULL, FK a `TiposNotificacion`): el concepto avisa por mail cuando el local guarda la planilla de mermas en Gestión 3.0, con el detalle valorizado con su lista (Ensemble lo manda al guardar el detalle). Pone el tipo 5 (Pedido de influencer) en "Retiro de influencer" (ConfigId 22). Requiere 023 y 028. **Correrla antes de publicar Ensemble**. Re-ejecutable: si la columna existe no hace nada. |
| `030_carga_insumos.sql` | Carga de insumos de la fábrica: tablas `InsumosSectores`, `RelInsumosSectoresProductos` (concepto de `ConfigAsientos` de cada producto por sector; `SectorId` NULL = cualquier sector, `ConfigId` NULL = se descuenta por fórmula, se carga pero no se procesa), `InsumosPlanillas` e `InsumosPlanillasDetalle` (guarda el concepto al guardar); tipo de notificación 6 "Notificación de insumos" y permiso `PermisosGestion.CargaInsumos`. **Correrla antes de publicar Ensemble** (GetPermisosUsuarios lee la columna nueva). Re-ejecutable. |
| `031_datos_carga_insumos.sql` | Datos iniciales de la carga de insumos desde la planilla "Proyecto entrega de insumos digital 200526": 14 sectores y 364 asociaciones de 327 productos, con los conceptos cruzados contra `ConfigAsientos`. Valida conceptos y productos; si algo no coincide, corta sin cambiar nada. Re-ejecutable: no toca las asociaciones que ya existen. |
| `032_compras_ayres_envios.sql` | Control de los documentos de compra enviados a Ayres (recepción de documentos de Gestión 2.0): crea `ComprasAyresEnvios`, un registro por envío con estado R (remito sin compra), E (en procesamiento), P (procesado, ya aparece en GET /compras) o L (liberado para reenviar), quién lo mandó y quién lo liberó. Índice único filtrado: un solo envío no liberado por establecimiento + clase (FC/NC) + punto de venta + número, así el documento no se manda dos veces. **Correrla antes de publicar Ensemble, WSIntegraTempo y Gestión 2.0** con el control. Re-ejecutable. |
| `033_recepcion_insumos.sql` | Recepción de insumos (Gestión 3.0, Casa Central > Recepción de insumos): a `InsumosPlanillas` le agrega estado 0 cargada / 1 procesando / 2 procesada / 3 con errores / 9 rechazada (CHECK), quién confirmó o rechazó, asiento de Simple Tempo con su importe, error y motivo del rechazo; a `InsumosPlanillasDetalle` le agrega renglones agregados, quitados y modificados (con los valores originales), precio sin IVA usado y el resultado del movimiento de stock de cada renglón (un reintento no vuelve a descontar); permiso `PermisosGestion.ConfirmaInsumos`. Requiere 030. **Correrla antes de publicar Ensemble** (la consulta de permisos lee la columna nueva: sin ella nadie tendría permisos en Gestión 3.0). Re-ejecutable. |
| `034_concepto_donaciones.sql` | "Donaciones y Muestras" (ConfigId 2) en la carga de mermas de Gestión 3.0, como "Retiro de influencer": le pone la lista 1 (Público) y el tipo de notificación nuevo 7 "Notificación de Donaciones" (los destinatarios se cargan en el configurador). Requiere 023, 028 y 029. El concepto aparece en los locales propios apenas se corre, sin publicar nada. Re-ejecutable: si el tipo 7 existe no hace nada. |
| `035_recuperar_clave_usuarios.sql` | "Olvidé mi contraseña" de los usuarios propios (Gestión 3.0): a `UsuariosGestion` le agrega el código de recuperación (solo el hash con sal), su vencimiento (30 minutos) y los intentos fallidos (5 como máximo). La clave vieja sigue sirviendo hasta que se usa el código. Requiere 014. Re-ejecutable. |
| `036_bajas_fabrica.sql` | Bajas de Ezeiza (Gestión 3.0, Casa Central > Bajas de Ezeiza; en el código y la base, "bajas de fábrica"): columna `ConfigAsientos.Formulario` (NULL = conceptos de siempre; `BAJAS_FABRICA` = solo este formulario, no aparecen en mermas, inventario ni insumos) y marca los dos conceptos "Rotura u otros de VIVET" y "Rotura u otros de OPENSEA"; tablas `BajasFabricaPlanillas` y `BajasFabricaPlanillasDetalle` (precios sin y con IVA de la lista del concepto fijados al guardar, estado 1 procesando / 2 procesada / 3 con errores, asiento y resultado del movimiento de stock de cada renglón); permiso `PermisosGestion.BajasFabrica`; tipo de notificación 8 si falta. Requiere 023 y 029. **Correrla antes de publicar Ensemble** (la consulta de permisos y la de conceptos leen las columnas nuevas). Re-ejecutable. |
| `037_mails_recordatorios_pizza.sql` | Mails de los recordatorios de "Pizza a pedido" (clasificación 77): se habían cargado 64 recordatorios sin ningún mail y el Apps Script no generaba el calendario (un error por recordatorio sin mail). Le copia a cada local el mail que ya recibe en sus otros recordatorios y al final lista los que sigan sin mail. Valida que la 77 sea "Pizza a pedido" de tipo 1 activa. Re-ejecutable: no toca los locales que ya tienen mail para esa clasificación. |

## Jobs

En `jobs/` van los scripts que crean tareas programadas del Agente de SQL Server. No son migraciones:
se corren una vez, en `msdb`, con un usuario que pueda crear jobs, y solo si el Agente está iniciado.

| Script | Qué hace |
|--------|----------|
| `jobs/sincronizar_productos_emp001.sql` | Corre `dbo.SincronizarProductosDesdeEMP001` (016) cada 6 horas. Si el job ya existe, le actualiza la frecuencia. Temporal hasta la migración a Ayres. |

## Bases externas

Los productos están en la base **EMP001** (`EMP001.dbo.Productos`). Se
acceden siempre por el sinónimo `dbo.ProductosEmpresa`, creado en `001`.

- Si en un ambiente la base de productos se llama distinto, se cambia solo el
  sinónimo:
  ```sql
  DROP SYNONYM dbo.ProductosEmpresa;
  CREATE SYNONYM dbo.ProductosEmpresa FOR <OtraBase>.dbo.Productos;
  ```
- EMP001 tiene que estar en la **misma instancia** de SQL Server. Si estuviera
  en otro servidor, el sinónimo tendría que apuntar a un linked server
  (`<Servidor>.EMP001.dbo.Productos`).
- El usuario con el que se conecta la API necesita permiso de `SELECT` sobre
  `EMP001.dbo.Productos`. El encadenamiento de permisos entre bases viene
  desactivado por defecto, así que no alcanza con tener permiso para ejecutar
  el procedimiento.
- No puede haber FK entre bases: `ProductoClasificaciones_Guardar` valida que
  el producto exista. Si un producto se borra en EMP001, sus filas en
  `ProductoClasificaciones` quedan huérfanas (no se borran solas).

## Clasificaciones

Árbol genérico para categorías, etiquetas, rubros, etc.

- Cada clasificación tiene un `TipoClasificacion` (catálogo en
  `TiposClasificacion`: 1 = Recordatorios, 2 = Aplicativo de pedidos,
  3 = Aplicativo de precios). Un árbol nunca mezcla tipos: la base exige que la madre sea del
  mismo tipo que la hija.
- Profundidad ilimitada, con `ClasificacionPadreId` (`NULL` = raíz).
- `Orden` define el orden entre hermanos; lo cambia `Clasificaciones_Reordenar`
  a partir de la lista de IDs que manda el front.
- Para mover una clasificación de lugar se usa `Clasificaciones_Mover`, que
  impide ciclos (moverla dentro de una de sus hijas).
- Baja lógica con `Activo = 0`; no se borran filas.
- Para clasificar otro concepto (clientes, proveedores...), agregar un tipo en
  `TiposClasificacion` y una tabla de asociación como `ProductoClasificaciones`.

- A un producto se le puede asignar cualquier nivel del árbol, no solo las
  hojas. `ProductoClasificaciones_Guardar` reemplaza la selección de un tipo
  sin tocar las de otros tipos.

- `ProductoId` es `VARCHAR(25)`, igual que en `EMP001.dbo.Productos`. Si
  alguna vez cambia allá, hay que cambiarlo acá también (en una migración
  nueva) y en los parámetros `@ProductoId` de los procedimientos.
- Si una consulta nueva hace `JOIN` entre `ProductoClasificaciones` y
  `dbo.ProductosEmpresa` y las dos bases tienen distinta intercalación
  (collation), va a fallar con *"Cannot resolve the collation conflict"*. En
  ese caso agregar `COLLATE DATABASE_DEFAULT` en la condición:
  `ON pe.ProductoId COLLATE DATABASE_DEFAULT = pc.ProductoId`.

## Archivos

Los `.sql` se guardan en UTF-8 **con BOM**, para que SSMS y `sqlcmd` lean bien
los acentos sin opciones extra.
