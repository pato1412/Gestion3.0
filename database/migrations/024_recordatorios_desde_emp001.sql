/*
    024 - Fechas y días de los recordatorios desde el Tempo ERP (EMP001)

    Los recordatorios se siguieron usando en el Tempo ERP después de la carga inicial (004): ahí
    está la última fecha de cada uno, y algunos cambiaron de día. Esta migración trae esos datos a
    CalendarioRecordatorios.

    Origen (EMP001.dbo.RelClientesContactos, la misma consulta que se usaba en el Tempo ERP):
      - Contacto tipo 6 del cliente: Celular = EstablecimientoId.
      - Contactos tipo 7 del mismo cliente: un recordatorio cada uno.
        Nombre = clasificación, Telefono = 'día;...;frecuencia', Celular = última fecha (dd/mm/aaaa).
      - Solo establecimientos dados de alta, con centro de distribución, y sin los
        100, 101, 104, 139 y 202.

    Qué hace, en una transacción:
      1. Valida el origen: día reconocible, frecuencia y fecha válidas, y una sola clasificación del
         tipo 1 (Recordatorios) con ese nombre (sin distinguir mayúsculas ni acentos). Si algo no
         cierra, corta sin cambiar nada y lista los casos.
      2. Une las filas repetidas del origen (mismo local, clasificación y día) y toma la fecha
         más reciente.
      3. Para cada local + clasificación que está en el Tempo ERP, deja CalendarioRecordatorios
         igual que allá:
           - Mismo día: actualiza UltimaFecha si la del Tempo ERP es más nueva.
           - Otro día: al recordatorio que sobra en ENSEMBLE le pone el día, la frecuencia y la
             fecha del que falta, emparejando en orden de lunes a domingo.
           - Si en ENSEMBLE sobran recordatorios de ese local y clasificación, los borra; si faltan,
             los agrega.
         Lo que no está en el Tempo ERP no se toca (por ejemplo, "Cagnoli a pedido", "Quesos esp a
         pedido", "Tonadita a pedido" y "Veganos", que se cargaron en la 004 desde otro origen).

    Se corre en ENSEMBLE, con un usuario que pueda leer EMP001 (misma instancia).
    Se puede volver a correr: lo que ya coincide no cambia, y las fechas nunca vuelven atrás.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Temporales de una corrida anterior en la misma sesión (de esta migración o de otra): se borran en un
-- lote aparte, porque si existen el lote principal se compila contra ellas y falla con 'Invalid column name'.
IF OBJECT_ID(N'tempdb..#Tempo') IS NOT NULL DROP TABLE #Tempo;
IF OBJECT_ID(N'tempdb..#Normalizado') IS NOT NULL DROP TABLE #Normalizado;
IF OBJECT_ID(N'tempdb..#Origen') IS NOT NULL DROP TABLE #Origen;
IF OBJECT_ID(N'tempdb..#Destino') IS NOT NULL DROP TABLE #Destino;
IF OBJECT_ID(N'tempdb..#OrigenSinPar') IS NOT NULL DROP TABLE #OrigenSinPar;
IF OBJECT_ID(N'tempdb..#DestinoSinPar') IS NOT NULL DROP TABLE #DestinoSinPar;
GO

IF OBJECT_ID(N'dbo.CalendarioRecordatorios', N'U') IS NULL
    THROW 50001, N'Falta la migración 003: no existe dbo.CalendarioRecordatorios en ENSEMBLE.', 1;

IF DB_ID(N'EMP001') IS NULL
    THROW 50001, N'No se encuentra la base EMP001 en esta instancia.', 1;

DECLARE @TipoRecordatorios INT = 1;

-- Días como los guarda el webservice: sin acentos y con mayúscula inicial
DECLARE @Dias TABLE (Orden INT NOT NULL PRIMARY KEY, Dia VARCHAR(50) NOT NULL);
INSERT INTO @Dias (Orden, Dia) VALUES
    (1, 'Lunes'), (2, 'Martes'), (3, 'Miercoles'), (4, 'Jueves'), (5, 'Viernes'), (6, 'Sabado'), (7, 'Domingo');

-- 1. Recordatorios del Tempo ERP

SELECT e.EstablecimientoId,
       e.Descripcion AS Establecimiento,
       LTRIM(RTRIM(rr.Nombre)) AS Nombre,
       CASE WHEN CHARINDEX(';', rr.Telefono) > 0
            THEN LTRIM(RTRIM(LEFT(rr.Telefono, CHARINDEX(';', rr.Telefono) - 1))) END AS DiaTempo,
       CASE WHEN CHARINDEX(';', rr.Telefono) > 0
            THEN LTRIM(RTRIM(REVERSE(LEFT(REVERSE(rr.Telefono), CHARINDEX(';', REVERSE(rr.Telefono)) - 1)))) END AS FrecuenciaTempo,
       LTRIM(RTRIM(rr.Celular)) AS FechaTempo
INTO #Tempo
FROM dbo.GWREstablecimientos e
JOIN dbo.GWREstablecimientos cd ON cd.EstablecimientoId = e.EstablecimientoIdDistribuye
JOIN EMP001.dbo.RelClientesContactos re
  ON re.TipoContactoClienteId = 6 AND TRY_CONVERT(INT, re.Celular) = e.EstablecimientoId
JOIN EMP001.dbo.RelClientesContactos rr
  ON rr.ClienteId = re.ClienteId AND rr.TipoContactoClienteId = 7
WHERE e.Alta = 1
  AND e.EstablecimientoId NOT IN (100, 101, 104, 139, 202);


SELECT t.EstablecimientoId, t.Establecimiento, t.Nombre, t.DiaTempo, t.FrecuenciaTempo, t.FechaTempo,
       d.Orden, d.Dia,
       TRY_CONVERT(INT, t.FrecuenciaTempo) AS Frecuencia,
       TRY_CONVERT(DATE, t.FechaTempo, 103) AS UltimaFecha,
       c.Cantidad AS ClasificacionesConEseNombre,
       c.ClasificacionId
INTO #Normalizado
FROM #Tempo t
LEFT JOIN @Dias d ON d.Dia COLLATE Latin1_General_CI_AI = t.DiaTempo COLLATE Latin1_General_CI_AI
OUTER APPLY (
    SELECT COUNT(*) AS Cantidad, MIN(x.ClasificacionId) AS ClasificacionId
    FROM dbo.Clasificaciones x
    WHERE x.TipoClasificacion = @TipoRecordatorios
      AND x.Descripcion COLLATE Latin1_General_CI_AI = t.Nombre COLLATE Latin1_General_CI_AI
) c;

-- Validación: si una fila no se puede interpretar, no se cambia nada
DECLARE @Errores NVARCHAR(2000) = STUFF((
    SELECT TOP 20 N'; ' + n.Establecimiento + N' / ' + ISNULL(n.Nombre, N'(sin nombre)') + N': '
         + CASE WHEN n.ClasificacionesConEseNombre = 0 THEN N'no existe la clasificación'
                WHEN n.ClasificacionesConEseNombre > 1 THEN N'hay varias clasificaciones con ese nombre'
                WHEN n.Orden IS NULL THEN N'día "' + ISNULL(n.DiaTempo, N'') + N'" no reconocido'
                WHEN n.Frecuencia IS NULL OR n.Frecuencia <= 0 THEN N'frecuencia "' + ISNULL(n.FrecuenciaTempo, N'') + N'" no válida'
                ELSE N'fecha "' + ISNULL(n.FechaTempo, N'') + N'" no válida' END
    FROM #Normalizado n
    WHERE n.ClasificacionesConEseNombre <> 1 OR n.Orden IS NULL
       OR n.Frecuencia IS NULL OR n.Frecuencia <= 0 OR n.UltimaFecha IS NULL
    ORDER BY n.Establecimiento, n.Nombre
    FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(2000)'), 1, 2, N'');

IF @Errores IS NOT NULL
BEGIN
    DECLARE @MsgErrores NVARCHAR(2048) = N'Hay recordatorios del Tempo ERP que no se pueden pasar: ' + @Errores + N'. Corregilos y volvé a correr el script. No se cambió nada.';
    THROW 50002, @MsgErrores, 1;
END

-- 2. Origen sin repetidos: si un recordatorio está varias veces, gana la fecha más reciente

SELECT EstablecimientoId, ClasificacionId, Orden, MIN(Dia) AS Dia,
       MAX(Frecuencia) AS Frecuencia, MAX(UltimaFecha) AS UltimaFecha
INTO #Origen
FROM #Normalizado
GROUP BY EstablecimientoId, ClasificacionId, Orden;

-- Recordatorios de ENSEMBLE de los locales + clasificaciones que están en el Tempo ERP

SELECT r.RecordatorioId, r.EstablecimientoId, r.ClasificacionId, ISNULL(d.Orden, 99) AS Orden
INTO #Destino
FROM dbo.CalendarioRecordatorios r
LEFT JOIN @Dias d ON d.Dia COLLATE Latin1_General_CI_AI = r.Dia COLLATE Latin1_General_CI_AI
WHERE EXISTS (SELECT 1 FROM #Origen o
              WHERE o.EstablecimientoId = r.EstablecimientoId AND o.ClasificacionId = r.ClasificacionId);

-- Los que no tienen el mismo día del otro lado, numerados de lunes a domingo para emparejarlos

SELECT o.*, ROW_NUMBER() OVER (PARTITION BY o.EstablecimientoId, o.ClasificacionId ORDER BY o.Orden) AS Nro
INTO #OrigenSinPar
FROM #Origen o
WHERE NOT EXISTS (SELECT 1 FROM #Destino de
                  WHERE de.EstablecimientoId = o.EstablecimientoId AND de.ClasificacionId = o.ClasificacionId
                    AND de.Orden = o.Orden);


SELECT de.*, ROW_NUMBER() OVER (PARTITION BY de.EstablecimientoId, de.ClasificacionId ORDER BY de.Orden, de.RecordatorioId) AS Nro
INTO #DestinoSinPar
FROM #Destino de
WHERE NOT EXISTS (SELECT 1 FROM #Origen o
                  WHERE o.EstablecimientoId = de.EstablecimientoId AND o.ClasificacionId = de.ClasificacionId
                    AND o.Orden = de.Orden);

-- 3. Cambios
DECLARE @Fechas INT, @DiasCambiados INT, @Borrados INT, @Agregados INT;
DECLARE @EnTempo INT = (SELECT COUNT(*) FROM #Origen), @FilasTempo INT = (SELECT COUNT(*) FROM #Tempo);

BEGIN TRANSACTION;

-- Mismo día: la fecha del Tempo ERP, si es más nueva
UPDATE r
SET UltimaFecha = o.UltimaFecha
FROM dbo.CalendarioRecordatorios r
JOIN #Destino de ON de.RecordatorioId = r.RecordatorioId
JOIN #Origen o ON o.EstablecimientoId = de.EstablecimientoId AND o.ClasificacionId = de.ClasificacionId
              AND o.Orden = de.Orden
WHERE r.UltimaFecha IS NULL OR r.UltimaFecha < o.UltimaFecha;
SET @Fechas = @@ROWCOUNT;

-- Otro día: el recordatorio de ENSEMBLE pasa al día, la frecuencia y la fecha del Tempo ERP
UPDATE r
SET Dia = o.Dia, Frecuencia = o.Frecuencia, UltimaFecha = o.UltimaFecha
FROM dbo.CalendarioRecordatorios r
JOIN #DestinoSinPar de ON de.RecordatorioId = r.RecordatorioId
JOIN #OrigenSinPar o ON o.EstablecimientoId = de.EstablecimientoId AND o.ClasificacionId = de.ClasificacionId
                    AND o.Nro = de.Nro;
SET @DiasCambiados = @@ROWCOUNT;

-- Sobran en ENSEMBLE: el Tempo ERP tiene menos días para ese local y clasificación
DELETE r
FROM dbo.CalendarioRecordatorios r
JOIN #DestinoSinPar de ON de.RecordatorioId = r.RecordatorioId
WHERE NOT EXISTS (SELECT 1 FROM #OrigenSinPar o
                  WHERE o.EstablecimientoId = de.EstablecimientoId AND o.ClasificacionId = de.ClasificacionId
                    AND o.Nro = de.Nro);
SET @Borrados = @@ROWCOUNT;

-- Faltan en ENSEMBLE
INSERT INTO dbo.CalendarioRecordatorios (EstablecimientoId, ClasificacionId, Dia, Frecuencia, UltimaFecha)
SELECT o.EstablecimientoId, o.ClasificacionId, o.Dia, o.Frecuencia, o.UltimaFecha
FROM #OrigenSinPar o
WHERE NOT EXISTS (SELECT 1 FROM #DestinoSinPar de
                  WHERE de.EstablecimientoId = o.EstablecimientoId AND de.ClasificacionId = o.ClasificacionId
                    AND de.Nro = o.Nro);
SET @Agregados = @@ROWCOUNT;

COMMIT TRANSACTION;

PRINT CONCAT(N'Recordatorios en el Tempo ERP: ', @EnTempo, N' (', @FilasTempo, N' filas con repetidos).');
PRINT CONCAT(N'Fechas actualizadas: ', @Fechas);
PRINT CONCAT(N'Cambiados de día: ', @DiasCambiados);
PRINT CONCAT(N'Borrados (sobraban): ', @Borrados);
PRINT CONCAT(N'Agregados (faltaban): ', @Agregados);
GO

-- No dejar las temporales en la sesión
IF OBJECT_ID(N'tempdb..#Tempo') IS NOT NULL DROP TABLE #Tempo;
IF OBJECT_ID(N'tempdb..#Normalizado') IS NOT NULL DROP TABLE #Normalizado;
IF OBJECT_ID(N'tempdb..#Origen') IS NOT NULL DROP TABLE #Origen;
IF OBJECT_ID(N'tempdb..#Destino') IS NOT NULL DROP TABLE #Destino;
IF OBJECT_ID(N'tempdb..#OrigenSinPar') IS NOT NULL DROP TABLE #OrigenSinPar;
IF OBJECT_ID(N'tempdb..#DestinoSinPar') IS NOT NULL DROP TABLE #DestinoSinPar;
GO
