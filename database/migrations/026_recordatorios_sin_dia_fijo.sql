/*
    026 - Borrar recordatorios que no corresponden

    Borra de CalendarioRecordatorios:
      - Los de "Cagnoli a pedido", "Quesos esp a pedido", "Tonadita a pedido" y "Veganos": se piden
        sin un día fijo, así que no llevan recordatorio. Se cargaron en la 004 y nunca estuvieron en el
        calendario del Tempo ERP.
      - Los de PalermoSoho (EstablecimientoId 152), que está dado de baja.

    Las clasificaciones no se tocan (siguen activas). El calendario solo genera recordatorios para lo
    que queda en la tabla, así que si más adelante se carga uno de esas clasificaciones desde el
    configurador, vuelve a salir.

    Valida antes de borrar: cada clasificación existe una sola vez en el tipo 1 (Recordatorios) y el
    152 es PalermoSoho dado de baja. Si algo no coincide, corta sin borrar nada.

    Se corre en ENSEMBLE. Se puede volver a correr: si ya no hay nada que borrar, no hace nada.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

DECLARE @TipoRecordatorios INT = 1;
DECLARE @PalermoSoho INT = 152;

DECLARE @Clasificaciones TABLE (Descripcion NVARCHAR(100) NOT NULL PRIMARY KEY, ClasificacionId INT NULL, Cantidad INT NULL);
INSERT INTO @Clasificaciones (Descripcion) VALUES
    (N'Cagnoli a pedido'), (N'Quesos esp a pedido'), (N'Tonadita a pedido'), (N'Veganos');

UPDATE l
SET Cantidad = x.Cantidad, ClasificacionId = x.ClasificacionId
FROM @Clasificaciones l
CROSS APPLY (SELECT COUNT(*) AS Cantidad, MIN(c.ClasificacionId) AS ClasificacionId
             FROM dbo.Clasificaciones c
             WHERE c.TipoClasificacion = @TipoRecordatorios
               AND c.Descripcion COLLATE Latin1_General_CI_AI = l.Descripcion COLLATE Latin1_General_CI_AI) x;

IF EXISTS (SELECT 1 FROM @Clasificaciones WHERE Cantidad <> 1)
BEGIN
    DECLARE @Mal NVARCHAR(1000) = STUFF((SELECT N', ' + Descripcion + N' (' + CAST(Cantidad AS NVARCHAR(5)) + N')'
                                         FROM @Clasificaciones WHERE Cantidad <> 1 FOR XML PATH('')), 1, 2, N'');
    DECLARE @MsgClas NVARCHAR(2048) = N'Estas clasificaciones de Recordatorios no existen o están repetidas: ' + @Mal + N'. No se borró nada.';
    THROW 50001, @MsgClas, 1;
END

IF NOT EXISTS (SELECT 1 FROM dbo.GWREstablecimientos WHERE EstablecimientoId = @PalermoSoho AND Descripcion = N'PalermoSoho' AND Alta = 0)
    THROW 50002, N'El establecimiento 152 no es PalermoSoho dado de baja: revisar antes de correr. No se borró nada.', 1;

DECLARE @Borrados INT;

BEGIN TRANSACTION;

DELETE r
FROM dbo.CalendarioRecordatorios r
WHERE r.EstablecimientoId = @PalermoSoho
   OR r.ClasificacionId IN (SELECT ClasificacionId FROM @Clasificaciones);
SET @Borrados = @@ROWCOUNT;

COMMIT TRANSACTION;

DECLARE @Quedan INT = (SELECT COUNT(*) FROM dbo.CalendarioRecordatorios);
PRINT CONCAT(N'Recordatorios borrados: ', @Borrados, N'. Quedan: ', @Quedan, N'.');
GO
