/*
    036 - Bajas de fábrica (Gestión 3.0, Casa Central > Bajas de fábrica)

    Quien tiene el permiso BajasFabrica carga una planilla con un concepto de baja ("Rotura u otros de VIVET" u
    "OPENSEA") y los productos, valorizados con la lista del concepto (la 8 Franquicias). No necesita aprobación:
    al guardarla, Ensemble la procesa en Simple Tempo con el establecimiento y el depósito donde se cargó:
      - un movimiento de stock negativo por cada renglón (el resultado queda en el renglón: un reintento solo
        manda los que faltan);
      - cuando todos los movimientos salieron bien, un único asiento sin IVA: débito en la cuenta del concepto
        (STCuentaIdDebe) y crédito en STCuentaIdHaber;
      - el mail del tipo de notificación del concepto (8 "Notificacion de Bajas de fabrica") con el resultado.
    El endpoint GetPlanillasBajasFabrica de Ensemble devuelve el detalle de las planillas para el informe semanal.

    Qué hace, en una transacción:
      1. dbo.ConfigAsientos.Formulario: NULL = el concepto se usa como hasta ahora (mermas, ajustes de stock,
         insumos); 'BAJAS_FABRICA' = solo en este formulario. Marca los dos conceptos de bajas (se buscan por
         descripción: Pablo los cargó a mano en producción como ConfigId 23 y 24).
      2. dbo.BajasFabricaPlanillas y dbo.BajasFabricaPlanillasDetalle.
           Estado: 1 = procesando, 2 = procesada, 3 = procesada con errores (se reintenta).
           Los precios se guardan al cargar (sin IVA para el asiento y con IVA para el mail y el informe).
      3. Permiso PermisosGestion.BajasFabrica (BIT NOT NULL, por defecto 0).
      4. Tipo de notificación 8, si no existe (en producción ya está).

    Requiere 023 (ConfigAsientos.ListaPreciosId) y 029 (ConfigAsientos.TipoNotificacionId).
    Se corre en ENSEMBLE, ANTES de publicar Ensemble: la consulta de permisos lee BajasFabrica y, si la columna no
    existe, vuelve vacía (nadie tendría permisos en Gestión 3.0); la de conceptos lee Formulario.
    Se puede volver a correr: cada objeto se crea solo si no existe.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF COL_LENGTH(N'dbo.ConfigAsientos', N'ListaPreciosId') IS NULL OR COL_LENGTH(N'dbo.ConfigAsientos', N'TipoNotificacionId') IS NULL
    THROW 50001, N'Faltan las migraciones 023 y 029: ConfigAsientos no tiene ListaPreciosId o TipoNotificacionId.', 1;
IF OBJECT_ID(N'dbo.PermisosGestion', N'U') IS NULL OR OBJECT_ID(N'dbo.TiposNotificacion', N'U') IS NULL
    THROW 50001, N'No existe dbo.PermisosGestion o dbo.TiposNotificacion: correr la migración en ENSEMBLE.', 1;

BEGIN TRANSACTION;

-- 1. Conceptos que se usan solo en un formulario
IF COL_LENGTH(N'dbo.ConfigAsientos', N'Formulario') IS NULL
    EXEC (N'ALTER TABLE dbo.ConfigAsientos ADD Formulario VARCHAR(30) NULL;');

EXEC (N'UPDATE dbo.ConfigAsientos SET Formulario = ''BAJAS_FABRICA''
      WHERE Descripcion IN (''Rotura u otros de VIVET'', ''Rotura u otros de OPENSEA'', ''Rotura o otros de VIVET'', ''Rotura o otros de OPENSEA'') AND Formulario IS NULL;');

-- 2. Planillas
IF OBJECT_ID(N'dbo.BajasFabricaPlanillas', N'U') IS NULL
    EXEC (N'CREATE TABLE dbo.BajasFabricaPlanillas (
        BajaFabricaPlanillaId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_BajasFabricaPlanillas PRIMARY KEY,
        EstablecimientoId     INT               NOT NULL
            CONSTRAINT FK_BajasFabricaPlanillas_Establecimientos REFERENCES dbo.GWREstablecimientos (EstablecimientoId),
        DepositoId            INT               NOT NULL,
        ConfigId              INT               NOT NULL
            CONSTRAINT FK_BajasFabricaPlanillas_ConfigAsientos REFERENCES dbo.ConfigAsientos (ConfigId),
        ListaPreciosId        INT               NOT NULL,   -- lista con la que se valorizó (la del concepto al guardar)
        Usuario               NVARCHAR(100)     NOT NULL,   -- nombre de quien la cargó
        UsuarioEmail          NVARCHAR(150)     NULL,
        FechaInicio           DATETIME          NOT NULL,   -- cuándo empezó a cargarla
        Fecha                 DATETIME          NOT NULL CONSTRAINT DF_BajasFabricaPlanillas_Fecha DEFAULT GETDATE(), -- cuándo la guardó
        Observaciones         NVARCHAR(500)     NULL,
        Estado                TINYINT           NOT NULL CONSTRAINT DF_BajasFabricaPlanillas_Estado DEFAULT 1
            CONSTRAINT CK_BajasFabricaPlanillas_Estado CHECK (Estado IN (1, 2, 3)),
        ProcesandoDesde       DATETIME          NULL,       -- inicio del último procesamiento (estado 1)
        FechaProcesado        DATETIME          NULL,       -- cuándo quedó procesada (estado 2)
        AsientoId             INT               NULL,       -- asiento de Simple Tempo
        ImporteAsiento        DECIMAL(18,2)     NULL,       -- sin IVA
        ErrorProceso          NVARCHAR(500)     NULL        -- último error del procesamiento (estado 3)
    );
    CREATE INDEX IX_BajasFabricaPlanillas_Fecha ON dbo.BajasFabricaPlanillas (Fecha);');

IF OBJECT_ID(N'dbo.BajasFabricaPlanillasDetalle', N'U') IS NULL
    EXEC (N'CREATE TABLE dbo.BajasFabricaPlanillasDetalle (
        BajaFabricaDetalleId  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_BajasFabricaPlanillasDetalle PRIMARY KEY,
        BajaFabricaPlanillaId INT               NOT NULL
            CONSTRAINT FK_BajasFabricaPlanillasDetalle_Planillas REFERENCES dbo.BajasFabricaPlanillas (BajaFabricaPlanillaId),
        Renglon               INT               NOT NULL,   -- orden de carga
        ProductoId            VARCHAR(25)       NOT NULL,   -- código de Simple Tempo (sin FK: puede no estar en dbo.Productos)
        Producto              NVARCHAR(200)     NULL,       -- descripción al guardar
        Cantidad              DECIMAL(18,4)     NOT NULL CONSTRAINT CK_BajasFabricaPlanillasDetalle_Cantidad CHECK (Cantidad > 0),
        PrecioUnitario        DECIMAL(18,4)     NOT NULL,   -- sin IVA, de la lista: el del asiento
        PrecioUnitarioConIVA  DECIMAL(18,4)     NOT NULL,
        MovimientoOK          BIT               NOT NULL CONSTRAINT DF_BajasFabricaPlanillasDetalle_MovimientoOK DEFAULT 0,
        FechaMovimiento       DATETIME          NULL,
        ErrorMovimiento       NVARCHAR(250)     NULL,
        CONSTRAINT UQ_BajasFabricaPlanillasDetalle_Renglon UNIQUE (BajaFabricaPlanillaId, Renglon)
    );');

-- 3. Permiso
IF COL_LENGTH(N'dbo.PermisosGestion', N'BajasFabrica') IS NULL
    EXEC (N'ALTER TABLE dbo.PermisosGestion ADD BajasFabrica BIT NOT NULL
            CONSTRAINT DF_PermisosGestion_BajasFabrica DEFAULT (0);');

-- 4. Tipo de notificación
INSERT INTO dbo.TiposNotificacion (TipoNotificacionId, Descripcion, Activo)
SELECT 8, N'Notificacion de Bajas de fabrica', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposNotificacion WHERE TipoNotificacionId = 8);

COMMIT TRANSACTION;
GO

DECLARE @Conceptos INT;
EXEC sp_executesql N'SELECT @n = COUNT(*) FROM dbo.ConfigAsientos WHERE Formulario = ''BAJAS_FABRICA''', N'@n INT OUTPUT', @n = @Conceptos OUTPUT;
IF @Conceptos = 2
    PRINT N'Bajas de fábrica: tablas, permiso BajasFabrica y los 2 conceptos listos.';
ELSE
    PRINT N'Bajas de fábrica: tablas y permiso listos. ATENCIÓN: hay ' + CAST(@Conceptos AS NVARCHAR(10))
        + N' conceptos con Formulario = BAJAS_FABRICA (se esperaban 2: "Rotura u otros de VIVET" y "Rotura u otros de OPENSEA").';
GO
