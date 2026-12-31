/*
    037 - Mails de los recordatorios de "Pizza a pedido"

    La clasificación "Pizza a pedido" (77, tipo 1 Recordatorios) se creó el 11/12/2026 y se le cargaron
    64 recordatorios, uno por local, pero ningún mail en ClasificacionEmails. El Apps Script del
    calendario toma cada recordatorio sin mail como un error y, si hay alguno, no genera nada: la
    generación de enero terminó con 64 errores y ninguna serie.

    Esta migración le carga a cada local con recordatorio de "Pizza a pedido" el mismo mail que ya recibe
    en sus otros recordatorios (las demás clasificaciones de tipo 1 del local). Al escribirla, los 64
    locales tenían un único mail, el mismo en todas sus clasificaciones: se agregan 64 filas.

    Valida antes: la clasificación 77 existe, se llama "Pizza a pedido", es de tipo 1 y está activa. Si no,
    corta sin cambiar nada. Un local sin mail en otras clasificaciones queda sin mail y se lista al final
    (hay que cargarlo a mano en el configurador, Mails > Recordatorios).

    Se corre en ENSEMBLE. Se puede volver a correr: no toca los locales que ya tienen algún mail para
    "Pizza a pedido".
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON; -- lo pide el .value del XML (sqlcmd lo trae en OFF)
GO

DECLARE @ClasificacionId INT = 77;
DECLARE @Nombre NVARCHAR(100) = N'Pizza a pedido';

IF NOT EXISTS (SELECT 1 FROM dbo.Clasificaciones
               WHERE ClasificacionId = @ClasificacionId AND Descripcion = @Nombre AND TipoClasificacion = 1 AND Activo = 1)
    THROW 50001, N'La clasificación 77 no es "Pizza a pedido" de tipo 1 activa. No se cambió nada.', 1;

-- Locales con recordatorio de Pizza a pedido que todavía no tienen mail para esa clasificación
DECLARE @Locales TABLE (EstablecimientoId INT NOT NULL PRIMARY KEY);
INSERT INTO @Locales (EstablecimientoId)
SELECT DISTINCT r.EstablecimientoId
FROM dbo.CalendarioRecordatorios r
WHERE r.ClasificacionId = @ClasificacionId
  AND NOT EXISTS (SELECT 1 FROM dbo.ClasificacionEmails ce
                  WHERE ce.ClasificacionId = @ClasificacionId AND ce.EstablecimientoId = r.EstablecimientoId);

-- Mails del local en sus otras clasificaciones de recordatorios, sin repetir
DECLARE @Mails TABLE (EstablecimientoId INT NOT NULL, Email NVARCHAR(200) NOT NULL, PRIMARY KEY (EstablecimientoId, Email));
INSERT INTO @Mails (EstablecimientoId, Email)
SELECT l.EstablecimientoId, MIN(LTRIM(RTRIM(ce.Email)))
FROM @Locales l
JOIN dbo.ClasificacionEmails ce ON ce.EstablecimientoId = l.EstablecimientoId
JOIN dbo.Clasificaciones c ON c.ClasificacionId = ce.ClasificacionId
WHERE c.TipoClasificacion = 1
  AND ce.ClasificacionId <> @ClasificacionId
  AND LTRIM(RTRIM(ce.Email)) <> N''
GROUP BY l.EstablecimientoId, LOWER(LTRIM(RTRIM(ce.Email)));

DECLARE @Agregados INT;
DECLARE @LocalesSinMail INT = (SELECT COUNT(*) FROM @Locales);

BEGIN TRANSACTION;

INSERT INTO dbo.ClasificacionEmails (ClasificacionId, EstablecimientoId, Email)
SELECT @ClasificacionId, m.EstablecimientoId, m.Email
FROM @Mails m;
SET @Agregados = @@ROWCOUNT;

COMMIT TRANSACTION;

PRINT CONCAT(N'Locales sin mail para Pizza a pedido antes de correr: ', @LocalesSinMail,
             N'. Mails agregados: ', @Agregados, N'.');

-- Recordatorios que siguen sin mail (de cualquier clasificación): el calendario no se genera mientras haya alguno
DECLARE @SinMail NVARCHAR(MAX) = STUFF((
    SELECT N', ' + e.Descripcion + N' (' + c.Descripcion + N')'
    FROM dbo.CalendarioRecordatorios r
    JOIN dbo.Clasificaciones c ON c.ClasificacionId = r.ClasificacionId
    JOIN dbo.GWREstablecimientos e ON e.EstablecimientoId = r.EstablecimientoId
    WHERE NOT EXISTS (SELECT 1 FROM dbo.ClasificacionEmails ce
                      WHERE ce.ClasificacionId = r.ClasificacionId
                        AND (ce.EstablecimientoId = r.EstablecimientoId OR ISNULL(ce.EstablecimientoId, 0) = 0))
    ORDER BY e.Descripcion, c.Descripcion
    FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 2, N'');

IF @SinMail IS NULL
    PRINT N'Todos los recordatorios tienen mail: ya se puede generar el calendario.';
ELSE
    PRINT N'Siguen sin mail (cargarlos en el configurador, Mails > Recordatorios): ' + @SinMail;
GO
