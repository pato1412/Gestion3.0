/*
    025 - Mails de los recordatorios desde el Tempo ERP (EMP001)

    El calendario de recordatorios manda cada recordatorio a los mails de su clasificación en
    ClasificacionEmails (los del local si tiene, si no los generales). En el Tempo ERP el mail estaba
    en cada contacto tipo 7 de RelClientesContactos (ver 024). Esta migración los pasa a
    ClasificacionEmails, como mails propios de cada local.

    Mail de cada local:
      - Si en el Tempo ERP tiene un solo mail, ese.
      - Si tiene varios (locales que comparten cliente, como Olavarría o Puerto Madryn: cada local
        recibía los mails de todos), solo los que también están en sus mails de notificaciones
        (RelEstablecimientosNotificaciones).
      - Si tiene varios y ninguno está en sus notificaciones, no se carga nada: se lista al final
        para cargarlo desde el configurador.
    Ese mail se carga en todas las clasificaciones de recordatorios que el local tiene en el Tempo ERP.

    Mismos filtros que la 024: establecimientos dados de alta, con centro de distribución, y sin los
    100, 101, 104, 139 y 202.

    Se corre en ENSEMBLE, después de la 024, con un usuario que pueda leer EMP001 (misma instancia).
    Se puede volver a correr: no toca los local + clasificación que ya tienen mails en
    ClasificacionEmails (para no pisar lo cargado desde el configurador).
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Temporales de una corrida anterior en la misma sesión (de esta migración o de otra): se borran en un
-- lote aparte, porque si existen el lote principal se compila contra ellas y falla con 'Invalid column name'.
IF OBJECT_ID(N'tempdb..#Tempo') IS NOT NULL DROP TABLE #Tempo;
IF OBJECT_ID(N'tempdb..#Normalizado') IS NOT NULL DROP TABLE #Normalizado;
IF OBJECT_ID(N'tempdb..#MailsTempo') IS NOT NULL DROP TABLE #MailsTempo;
IF OBJECT_ID(N'tempdb..#MailLocal') IS NOT NULL DROP TABLE #MailLocal;
IF OBJECT_ID(N'tempdb..#Nuevos') IS NOT NULL DROP TABLE #Nuevos;
GO

IF OBJECT_ID(N'dbo.ClasificacionEmails', N'U') IS NULL
    THROW 50001, N'Falta la migración 020: no existe dbo.ClasificacionEmails en ENSEMBLE.', 1;

IF DB_ID(N'EMP001') IS NULL
    THROW 50001, N'No se encuentra la base EMP001 en esta instancia.', 1;

DECLARE @TipoRecordatorios INT = 1;
DECLARE @LargoEmail INT = 100;   -- ClasificacionEmails.Email NVARCHAR(100)

-- 1. Recordatorios del Tempo ERP con su mail

SELECT e.EstablecimientoId,
       e.Descripcion AS Establecimiento,
       LTRIM(RTRIM(rr.Nombre)) AS Nombre,
       LOWER(LTRIM(RTRIM(rr.Email))) AS Email
INTO #Tempo
FROM dbo.GWREstablecimientos e
JOIN dbo.GWREstablecimientos cd ON cd.EstablecimientoId = e.EstablecimientoIdDistribuye
JOIN EMP001.dbo.RelClientesContactos re
  ON re.TipoContactoClienteId = 6 AND TRY_CONVERT(INT, re.Celular) = e.EstablecimientoId
JOIN EMP001.dbo.RelClientesContactos rr
  ON rr.ClienteId = re.ClienteId AND rr.TipoContactoClienteId = 7
WHERE e.Alta = 1
  AND e.EstablecimientoId NOT IN (100, 101, 104, 139, 202);


SELECT t.EstablecimientoId, t.Establecimiento, t.Nombre, t.Email,
       c.Cantidad AS ClasificacionesConEseNombre, c.ClasificacionId,
       CASE WHEN t.Email IS NULL OR t.Email = '' THEN 0
            WHEN LEN(t.Email) > @LargoEmail THEN 0
            WHEN t.Email LIKE '%[ ;,]%' THEN 0
            WHEN t.Email NOT LIKE '_%@_%._%' OR t.Email LIKE '%@%@%' THEN 0
            ELSE 1 END AS EmailValido
INTO #Normalizado
FROM #Tempo t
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
                ELSE N'mail "' + ISNULL(n.Email, N'') + N'" no válido' END
    FROM #Normalizado n
    WHERE n.ClasificacionesConEseNombre <> 1 OR n.EmailValido = 0
    ORDER BY n.Establecimiento, n.Nombre
    FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(2000)'), 1, 2, N'');

IF @Errores IS NOT NULL
BEGIN
    DECLARE @MsgErrores NVARCHAR(2048) = N'Hay recordatorios del Tempo ERP que no se pueden pasar: ' + @Errores + N'. Corregilos y volvé a correr el script. No se cambió nada.';
    THROW 50002, @MsgErrores, 1;
END

-- 2. Mail de cada local

SELECT DISTINCT n.EstablecimientoId, n.Establecimiento, n.Email,
       CASE WHEN EXISTS (SELECT 1 FROM dbo.RelEstablecimientosNotificaciones r
                         WHERE r.EstablecimientoId = n.EstablecimientoId
                           AND LOWER(LTRIM(RTRIM(r.Email))) = n.Email) THEN 1 ELSE 0 END AS EnNotificaciones
INTO #MailsTempo
FROM #Normalizado n;


SELECT m.EstablecimientoId, m.Email
INTO #MailLocal
FROM #MailsTempo m
JOIN (SELECT EstablecimientoId, COUNT(*) AS Mails, SUM(EnNotificaciones) AS EnNotificaciones
      FROM #MailsTempo GROUP BY EstablecimientoId) x ON x.EstablecimientoId = m.EstablecimientoId
WHERE x.Mails = 1
   OR (x.EnNotificaciones > 0 AND m.EnNotificaciones = 1);

-- Locales con varios mails y ninguno en sus notificaciones: quedan sin mail
DECLARE @SinMail NVARCHAR(2000) = STUFF((
    SELECT N'; ' + m.Establecimiento + N' (' + STUFF((SELECT N', ' + y.Email FROM #MailsTempo y
                                                     WHERE y.EstablecimientoId = m.EstablecimientoId
                                                     ORDER BY y.Email FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(1000)'), 1, 2, N'') + N')'
    FROM (SELECT DISTINCT EstablecimientoId, Establecimiento FROM #MailsTempo) m
    WHERE NOT EXISTS (SELECT 1 FROM #MailLocal l WHERE l.EstablecimientoId = m.EstablecimientoId)
    ORDER BY m.Establecimiento
    FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(2000)'), 1, 2, N'');

-- 3. Un mail por local y clasificación, salvo donde ya hay mails cargados

SELECT DISTINCT c.ClasificacionId, l.EstablecimientoId, l.Email
INTO #Nuevos
FROM (SELECT DISTINCT EstablecimientoId, ClasificacionId FROM #Normalizado) c
JOIN #MailLocal l ON l.EstablecimientoId = c.EstablecimientoId
WHERE NOT EXISTS (SELECT 1 FROM dbo.ClasificacionEmails ce
                  WHERE ce.ClasificacionId = c.ClasificacionId AND ce.EstablecimientoId = c.EstablecimientoId);

DECLARE @Agregados INT;

BEGIN TRANSACTION;

INSERT INTO dbo.ClasificacionEmails (ClasificacionId, EstablecimientoId, Email)
SELECT ClasificacionId, EstablecimientoId, Email
FROM #Nuevos;
SET @Agregados = @@ROWCOUNT;

COMMIT TRANSACTION;

DECLARE @Locales INT = (SELECT COUNT(DISTINCT EstablecimientoId) FROM #MailsTempo);
DECLARE @LocalesVariosMails INT = (SELECT COUNT(*) FROM (SELECT EstablecimientoId FROM #MailsTempo GROUP BY EstablecimientoId HAVING COUNT(*) > 1) z);

PRINT CONCAT(N'Locales con recordatorios en el Tempo ERP: ', @Locales, N' (', @LocalesVariosMails, N' con varios mails).');
PRINT CONCAT(N'Mails agregados (local + clasificación): ', @Agregados);
IF @SinMail IS NOT NULL
    PRINT N'Sin mail, cargarlo desde el configurador: ' + @SinMail;
GO

-- No dejar las temporales en la sesión
IF OBJECT_ID(N'tempdb..#Tempo') IS NOT NULL DROP TABLE #Tempo;
IF OBJECT_ID(N'tempdb..#Normalizado') IS NOT NULL DROP TABLE #Normalizado;
IF OBJECT_ID(N'tempdb..#MailsTempo') IS NOT NULL DROP TABLE #MailsTempo;
IF OBJECT_ID(N'tempdb..#MailLocal') IS NOT NULL DROP TABLE #MailLocal;
IF OBJECT_ID(N'tempdb..#Nuevos') IS NOT NULL DROP TABLE #Nuevos;
GO
