/*
    023 - Lista de precios para valorizar los conceptos de mermas (ConfigAsientos.ListaPreciosId)

    Algunos conceptos de mermas se valorizan con una lista de precios (por ejemplo "Retiro de influencer"
    con la lista Público), para que el usuario vea en el momento cuánto vale lo que carga, con IVA.
    Los conceptos sin lista (NULL o 0) siguen como hasta ahora.

    Qué hace, en una transacción:
      - Agrega ConfigAsientos.ListaPreciosId INT NULL, con clave foránea a dbo.ListasPrecios.
      - Pone la lista 1 (Público) en "Retiro de influencer" (ConfigId 22).

    Uso de la columna:
      - Gestión 3.0 muestra los conceptos con lista solo a los locales propios (GWREstablecimientos.Propio),
        y valoriza el detalle de la planilla con esa lista.
      - Gestión 2.0 agrega la valorización con la lista al mail y al Excel. El asiento en Simple Tempo
        sigue a costo.

    ORDEN: correrla ANTES de publicar Ensemble con la columna nueva: la consulta de conceptos la lee.

    Se corre en ENSEMBLE. Se puede volver a correr: si la columna ya existe no hace nada, para no pisar
    las listas cambiadas después.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID(N'dbo.ConfigAsientos', N'U') IS NULL
    THROW 50001, N'No existe dbo.ConfigAsientos: correr la migración en ENSEMBLE.', 1;

IF OBJECT_ID(N'dbo.ListasPrecios', N'U') IS NULL
    THROW 50001, N'Falta la migración 005: no existe dbo.ListasPrecios en ENSEMBLE.', 1;

IF COL_LENGTH(N'dbo.ConfigAsientos', N'ListaPreciosId') IS NOT NULL
BEGIN
    PRINT N'ConfigAsientos ya tiene la columna ListaPreciosId: no se cambió nada.';
    RETURN;
END

IF NOT EXISTS (SELECT 1 FROM dbo.ListasPrecios WHERE ListaPrecioId = 1)
    THROW 50002, N'No existe la lista de precios 1 (Público) en ENSEMBLE: no se cambió nada.', 1;

IF NOT EXISTS (SELECT 1 FROM dbo.ConfigAsientos WHERE ConfigId = 22 AND Descripcion = N'Retiro de influencer')
    THROW 50003, N'El ConfigId 22 no es "Retiro de influencer": revisar ConfigAsientos antes de correrla.', 1;

BEGIN TRANSACTION;

-- Todo en un solo lote para que el RETURN de arriba corte la migración entera. La columna nueva no
-- se puede usar en el mismo lote donde se crea: el ALTER y el UPDATE van con EXEC.
EXEC (N'ALTER TABLE dbo.ConfigAsientos ADD ListaPreciosId INT NULL
    CONSTRAINT FK_ConfigAsientos_ListasPrecios REFERENCES dbo.ListasPrecios (ListaPrecioId);');

EXEC (N'UPDATE dbo.ConfigAsientos SET ListaPreciosId = 1 WHERE ConfigId = 22;');

COMMIT TRANSACTION;

PRINT N'ConfigAsientos.ListaPreciosId creada; "Retiro de influencer" valoriza con la lista 1 (Público).';
GO
