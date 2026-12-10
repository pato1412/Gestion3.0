/*
    033 - Recepción de insumos (segundo paso de la carga de insumos de la 030)

    En Gestión 3.0, Casa Central > Recepción de insumos, quien tiene el permiso ConfirmaInsumos revisa las
    planillas cargadas en cualquier establecimiento: puede cambiar cantidad, sector, lote y observación, quitar
    renglones o agregar nuevos. Al confirmar, Ensemble procesa la planilla en Simple Tempo con el establecimiento
    y el depósito donde se cargó:
      - un movimiento de stock negativo por cada renglón con concepto;
      - cuando todos los movimientos salieron bien, un único asiento: un débito por concepto (STCuentaIdDebe) y
        los créditos agrupados por cuenta (STCuentaIdHaber), valorizado con la lista de costo (ListaPrecioCostoId,
        la 8 Franquicias) o, si el producto no tiene precio en esa lista, con su precio de compra.
    Los renglones "se descuenta por fórmula" (ConfigId NULL) y los quitados no mueven stock ni van al asiento.

    Qué hace, en una transacción:
      1. dbo.InsumosPlanillas: estado nuevo y datos de la confirmación, del asiento y del rechazo.
           Estado: 0 = cargada, 1 = procesando, 2 = procesada, 3 = procesada con errores (se reintenta),
                   9 = rechazada.
      2. dbo.InsumosPlanillasDetalle: valores originales de los renglones que se cambiaron en la recepción,
         renglones agregados y quitados, precio usado y resultado del movimiento de stock de cada renglón (así un
         reintento no vuelve a descontar lo que ya se movió).
      3. Permiso PermisosGestion.ConfirmaInsumos (BIT NOT NULL, por defecto 0).

    Requiere la 030. Se corre en ENSEMBLE, ANTES de publicar Ensemble: la consulta de permisos lee
    ConfirmaInsumos y, si la columna no existe, vuelve vacía (nadie tendría permisos en Gestión 3.0).
    Se puede volver a correr: cada columna y restricción se crea solo si no existe.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID(N'dbo.InsumosPlanillas', N'U') IS NULL OR OBJECT_ID(N'dbo.InsumosPlanillasDetalle', N'U') IS NULL
    THROW 50001, N'Falta la migración 030: no existen las tablas de la carga de insumos.', 1;
IF OBJECT_ID(N'dbo.PermisosGestion', N'U') IS NULL
    THROW 50001, N'No existe dbo.PermisosGestion: correr la migración en ENSEMBLE.', 1;

BEGIN TRANSACTION;

-- 1. Cabecera
IF COL_LENGTH(N'dbo.InsumosPlanillas', N'UsuarioConfirmo') IS NULL
    EXEC (N'ALTER TABLE dbo.InsumosPlanillas ADD
        UsuarioConfirmo   NVARCHAR(150)  NULL,     -- mail de quien la confirmó o la rechazó
        FechaConfirmacion DATETIME       NULL,
        ProcesandoDesde   DATETIME       NULL,     -- inicio del último procesamiento (estado 1)
        FechaProcesado    DATETIME       NULL,     -- cuándo quedó procesada (estado 2)
        AsientoId         INT            NULL,     -- asiento de Simple Tempo
        ImporteAsiento    DECIMAL(18,2)  NULL,
        ErrorProceso      NVARCHAR(500)  NULL,     -- último error del procesamiento (estado 3)
        MotivoRechazo     NVARCHAR(250)  NULL;');

IF OBJECT_ID(N'dbo.CK_InsumosPlanillas_Estado', N'C') IS NULL
    EXEC (N'ALTER TABLE dbo.InsumosPlanillas ADD CONSTRAINT CK_InsumosPlanillas_Estado CHECK (Estado IN (0, 1, 2, 3, 9));');

-- 2. Detalle
IF COL_LENGTH(N'dbo.InsumosPlanillasDetalle', N'Quitado') IS NULL
    EXEC (N'ALTER TABLE dbo.InsumosPlanillasDetalle ADD
        Agregado              BIT            NOT NULL CONSTRAINT DF_InsumosPlanillasDetalle_Agregado DEFAULT 0,   -- se agregó en la recepción
        Quitado               BIT            NOT NULL CONSTRAINT DF_InsumosPlanillasDetalle_Quitado DEFAULT 0,    -- se quitó en la recepción
        Modificado            BIT            NOT NULL CONSTRAINT DF_InsumosPlanillasDetalle_Modificado DEFAULT 0, -- se cambió en la recepción
        CantidadOriginal      DECIMAL(18,4)  NULL,     -- lo que cargó el usuario, si se cambió
        SectorIdOriginal      INT            NULL
            CONSTRAINT FK_InsumosPlanillasDetalle_SectorOriginal REFERENCES dbo.InsumosSectores (SectorId),
        LoteOriginal          NVARCHAR(50)   NULL,
        ObservacionesOriginal NVARCHAR(250)  NULL,
        PrecioUnitario        DECIMAL(18,4)  NULL,     -- precio sin IVA con el que se valorizó
        OrigenPrecio          VARCHAR(10)    NULL,     -- LISTA o COMPRA
        MovimientoOK          BIT            NOT NULL CONSTRAINT DF_InsumosPlanillasDetalle_MovimientoOK DEFAULT 0,
        FechaMovimiento       DATETIME       NULL,
        ErrorMovimiento       NVARCHAR(250)  NULL;');

-- 3. Permiso
IF COL_LENGTH(N'dbo.PermisosGestion', N'ConfirmaInsumos') IS NULL
    EXEC (N'ALTER TABLE dbo.PermisosGestion ADD ConfirmaInsumos BIT NOT NULL
            CONSTRAINT DF_PermisosGestion_ConfirmaInsumos DEFAULT (0);');

COMMIT TRANSACTION;
PRINT N'Recepción de insumos: columnas nuevas y permiso ConfirmaInsumos listos.';
GO
