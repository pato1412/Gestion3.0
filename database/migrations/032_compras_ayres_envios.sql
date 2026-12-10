/*
    032 - Control de los documentos de compra enviados a Ayres

    Gestión 2.0 (recepción de documentos de Ensemble) carga cada documento en Ayres como remito + compra. La
    compra recién aparece en GET /compras cuando la procesa la sucursal y Ayres no controla duplicados: mientras
    tanto el documento seguía figurando como pendiente y se podía volver a mandar (el 9056-1053512 de prueba
    quedó tres veces). Esta tabla registra cada envío: no se manda dos veces y queda constancia de lo enviado.

    Estado:
      R = se cargó el remito pero no la compra (hay que eliminar el remito en el POS y liberar el envío)
      E = remito y compra aceptados; en procesamiento hasta que la compra aparece en GET /compras
      P = procesado: la compra ya aparece en Ayres (IdCompraAyres es el id que muestra GET /compras)
      L = liberado: el documento se puede volver a mandar (se borró el remito o la compra en el POS)

    Un documento se identifica por establecimiento, clase (FC o NC, las dos primeras letras del tipo), punto de
    venta y número, como en la sincronización de pendientes. Solo puede haber un envío no liberado por documento.

    Se corre en ENSEMBLE, antes de publicar Ensemble, WSIntegraTempo y Gestión 2.0 con el control.
    Se puede volver a correr: la tabla se crea solo si no existe.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;   -- lo exige el índice filtrado
SET ANSI_NULLS ON;
GO

IF OBJECT_ID(N'dbo.ComprasAyresEnvios', N'U') IS NULL
BEGIN
    BEGIN TRANSACTION;

    CREATE TABLE dbo.ComprasAyresEnvios (
        EnvioId           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ComprasAyresEnvios PRIMARY KEY,
        EstablecimientoId INT               NOT NULL
            CONSTRAINT FK_ComprasAyresEnvios_Establecimientos REFERENCES dbo.GWREstablecimientos (EstablecimientoId),
        TipoDocumentoId   VARCHAR(5)        NOT NULL,   -- como se mandó (FCA, FCB, ...)
        Clase             CHAR(2)           NOT NULL,   -- FC o NC
        SucursalId        INT               NOT NULL,   -- punto de venta del documento de Ensemble
        Numero            INT               NOT NULL,
        Fecha             DATE              NOT NULL,   -- fecha del documento (fecha contable en Ayres)
        Total             DECIMAL(18,2)     NOT NULL,
        ProveedorAyresId  INT               NOT NULL,
        IdRemito          INT               NULL,       -- devuelto por POST /remitos
        IdCompra          INT               NULL,       -- devuelto por POST /compras
        IdCompraAyres     INT               NULL,       -- el de GET /compras cuando la procesa la sucursal
        Estado            CHAR(1)           NOT NULL
            CONSTRAINT CK_ComprasAyresEnvios_Estado CHECK (Estado IN ('R', 'E', 'P', 'L')),
        FechaEnvio        DATETIME          NOT NULL CONSTRAINT DF_ComprasAyresEnvios_FechaEnvio DEFAULT GETDATE(),
        UsuarioEnvio      NVARCHAR(150)     NULL,
        FechaProcesado    DATETIME          NULL,
        FechaLiberado     DATETIME          NULL,
        UsuarioLibero     NVARCHAR(150)     NULL,
        MotivoLiberado    NVARCHAR(250)     NULL
    );

    -- Un solo envío vigente por documento
    CREATE UNIQUE INDEX UX_ComprasAyresEnvios_Documento
        ON dbo.ComprasAyresEnvios (EstablecimientoId, Clase, SucursalId, Numero)
        WHERE Estado <> 'L';

    CREATE INDEX IX_ComprasAyresEnvios_FechaEnvio ON dbo.ComprasAyresEnvios (EstablecimientoId, FechaEnvio);

    COMMIT TRANSACTION;
    PRINT N'Tabla ComprasAyresEnvios creada.';
END
ELSE
    PRINT N'Ya existe ComprasAyresEnvios: no se cambió nada.';
GO
