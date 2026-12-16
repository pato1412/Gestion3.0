/*
    034 - "Donaciones y Muestras" en Gestión 3.0

    El concepto "Donaciones y Muestras" (ConfigId 2) pasa a cargarse en la planilla de mermas de Gestión 3.0,
    igual que "Retiro de influencer" (023 y 029): lo ven solo los locales propios, el detalle se valoriza con
    la lista 1 (Público) con IVA y avisa por mail al guardar la planilla.

    Qué hace, en una transacción:
      - Agrega el tipo de notificación 7 "Notificación de Donaciones".
      - Pone en "Donaciones y Muestras" (ConfigId 2) la lista 1 y el tipo 7.

    El tipo 7 queda sin destinatarios: se cargan desde el configurador, pantalla Notificaciones.

    Requiere 023, 028 y 029. Se corre en ENSEMBLE. No hace falta publicar nada: es un concepto de fábrica
    (ConceptoFabrica = 1) y, al tener lista de precios, aparece en los locales propios apenas se corre.
    Se puede volver a correr: si el tipo 7 ya existe no hace nada, para no pisar lo cambiado después.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID(N'dbo.ConfigAsientos', N'U') IS NULL
    THROW 50001, N'No existe dbo.ConfigAsientos: correr la migración en ENSEMBLE.', 1;

IF COL_LENGTH(N'dbo.ConfigAsientos', N'ListaPreciosId') IS NULL OR COL_LENGTH(N'dbo.ConfigAsientos', N'TipoNotificacionId') IS NULL
    THROW 50001, N'Faltan las migraciones 023 o 029: ConfigAsientos no tiene ListaPreciosId o TipoNotificacionId.', 1;

IF EXISTS (SELECT 1 FROM dbo.TiposNotificacion WHERE TipoNotificacionId = 7 AND Descripcion <> N'Notificación de Donaciones')
    THROW 50002, N'El tipo de notificación 7 ya existe con otro nombre: revisar TiposNotificacion. No se cambió nada.', 1;

IF EXISTS (SELECT 1 FROM dbo.TiposNotificacion WHERE TipoNotificacionId = 7)
BEGIN
    PRINT N'El tipo 7 "Notificación de Donaciones" ya existe: no se cambió nada.';
    RETURN;
END

IF NOT EXISTS (SELECT 1 FROM dbo.ListasPrecios WHERE ListaPrecioId = 1 AND Descripcion IN (N'Publico', N'Público'))
    THROW 50003, N'La lista de precios 1 no es "Público": revisar ListasPrecios. No se cambió nada.', 1;

IF NOT EXISTS (SELECT 1 FROM dbo.ConfigAsientos WHERE ConfigId = 2 AND Descripcion = N'Donaciones y Muestras')
    THROW 50004, N'El ConfigId 2 no es "Donaciones y Muestras": revisar ConfigAsientos. No se cambió nada.', 1;

BEGIN TRANSACTION;

INSERT INTO dbo.TiposNotificacion (TipoNotificacionId, Descripcion) VALUES (7, N'Notificación de Donaciones');

UPDATE dbo.ConfigAsientos SET ListaPreciosId = 1, TipoNotificacionId = 7 WHERE ConfigId = 2;

COMMIT TRANSACTION;

PRINT N'"Donaciones y Muestras" habilitado en Gestión 3.0 con la lista 1 y la notificación 7.';
GO
