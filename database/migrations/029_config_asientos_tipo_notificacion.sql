/*
    029 - Mail al guardar planillas de mermas de ciertos conceptos (ConfigAsientos.TipoNotificacionId)

    Algunos conceptos de mermas avisan por mail en el momento en que el local guarda la planilla en
    Gestión 3.0, con el detalle valorizado con la lista de precios del concepto (ListaPreciosId, 023).
    El primero es "Retiro de influencer" (ConfigId 22), que avisa al tipo 5 "Pedido de influencer".

    Qué hace, en una transacción:
      - Agrega ConfigAsientos.TipoNotificacionId INT NULL, con clave foránea a dbo.TiposNotificacion (028).
        NULL = el concepto no manda mail al guardar la planilla (como hasta ahora).
      - Pone el tipo 5 (Pedido de influencer) en "Retiro de influencer" (ConfigId 22).

    Los destinatarios son los mails del tipo 5 del local más los de "Todos los locales"
    (RelEstablecimientosNotificaciones; se cargan desde el configurador, pantalla Notificaciones).

    Requiere 023 y 028. Se corre en ENSEMBLE. Correrla antes de publicar Ensemble con el mail de la planilla.
    Se puede volver a correr: si la columna ya existe no hace nada, para no pisar lo cambiado después.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID(N'dbo.ConfigAsientos', N'U') IS NULL
    THROW 50001, N'No existe dbo.ConfigAsientos: correr la migración en ENSEMBLE.', 1;

IF OBJECT_ID(N'dbo.TiposNotificacion', N'U') IS NULL
    THROW 50001, N'Falta la migración 028: no existe dbo.TiposNotificacion.', 1;

IF COL_LENGTH(N'dbo.ConfigAsientos', N'TipoNotificacionId') IS NOT NULL
BEGIN
    PRINT N'ConfigAsientos ya tiene la columna TipoNotificacionId: no se cambió nada.';
    RETURN;
END

IF NOT EXISTS (SELECT 1 FROM dbo.TiposNotificacion WHERE TipoNotificacionId = 5)
    THROW 50002, N'No existe el tipo de notificación 5 (Pedido de influencer): revisar la 028. No se cambió nada.', 1;

IF NOT EXISTS (SELECT 1 FROM dbo.ConfigAsientos WHERE ConfigId = 22 AND Descripcion = N'Retiro de influencer')
    THROW 50003, N'El ConfigId 22 no es "Retiro de influencer": revisar ConfigAsientos antes de correrla.', 1;

BEGIN TRANSACTION;

-- Todo en un solo lote para que el RETURN de arriba corte la migración entera. La columna nueva no
-- se puede usar en el mismo lote donde se crea: el ALTER y el UPDATE van con EXEC.
EXEC (N'ALTER TABLE dbo.ConfigAsientos ADD TipoNotificacionId INT NULL
    CONSTRAINT FK_ConfigAsientos_TiposNotificacion REFERENCES dbo.TiposNotificacion (TipoNotificacionId);');

EXEC (N'UPDATE dbo.ConfigAsientos SET TipoNotificacionId = 5 WHERE ConfigId = 22;');

COMMIT TRANSACTION;

PRINT N'ConfigAsientos.TipoNotificacionId creada; "Retiro de influencer" avisa al tipo 5 (Pedido de influencer).';
GO
