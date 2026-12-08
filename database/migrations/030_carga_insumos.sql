/*
    030 - Carga de insumos de la fábrica

    Planilla de Gestión 3.0 donde el usuario de la fábrica carga los insumos que entrega (producto, cantidad,
    sector, lote y observaciones). Cada renglón se asocia a un concepto de ConfigAsientos (las cuentas de
    Simple Tempo del asiento salen del concepto, como en las mermas). En un segundo paso otro usuario la
    confirma y se procesa en Simple Tempo (se define más adelante).

    Qué hace, en una transacción:
      1. dbo.InsumosSectores: sectores de la fábrica (Lavadora, Quesería, ...). Se cargan en la 031.
      2. dbo.RelInsumosSectoresProductos: concepto de cada producto según el sector.
           - SectorId NULL = "cualquier sector": el concepto por defecto del producto. Una fila con un sector
             concreto lo reemplaza para ese sector.
           - ConfigId NULL = "se descuenta por fórmula": se puede cargar, pero no se procesa.
           - Los productos que se pueden elegir en la planilla son los que tienen alguna fila acá.
      3. dbo.InsumosPlanillas y dbo.InsumosPlanillasDetalle: las planillas. El detalle guarda el concepto que
         correspondía al guardar (si después cambia la configuración, la planilla no cambia).
      4. Tipo de notificación 6 "Notificación de insumos" (028): el mail que se manda al guardar cada planilla.
      5. Permiso PermisosGestion.CargaInsumos (BIT NOT NULL, por defecto 0): quién ve la carga de insumos.

    Requiere 005 (Productos), 028 (TiposNotificacion) y 029. Se corre en ENSEMBLE, antes de publicar Ensemble:
    GetPermisosUsuarios lee CargaInsumos (si falta la columna, devuelve vacío).
    Se puede volver a correr: cada objeto se crea solo si no existe.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID(N'dbo.Productos', N'U') IS NULL
    THROW 50001, N'Falta la migración 005: no existe dbo.Productos en ENSEMBLE.', 1;
IF OBJECT_ID(N'dbo.TiposNotificacion', N'U') IS NULL
    THROW 50001, N'Falta la migración 028: no existe dbo.TiposNotificacion.', 1;
IF OBJECT_ID(N'dbo.PermisosGestion', N'U') IS NULL
    THROW 50001, N'No existe dbo.PermisosGestion: correr la migración en ENSEMBLE.', 1;

BEGIN TRANSACTION;

-- 1. Sectores
IF OBJECT_ID(N'dbo.InsumosSectores', N'U') IS NULL
    EXEC (N'CREATE TABLE dbo.InsumosSectores (
        SectorId    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InsumosSectores PRIMARY KEY,
        Descripcion NVARCHAR(50)      NOT NULL CONSTRAINT UX_InsumosSectores_Descripcion UNIQUE,
        Activo      BIT               NOT NULL CONSTRAINT DF_InsumosSectores_Activo DEFAULT 1
    );');

-- 2. Concepto de cada producto según el sector
IF OBJECT_ID(N'dbo.RelInsumosSectoresProductos', N'U') IS NULL
    EXEC (N'CREATE TABLE dbo.RelInsumosSectoresProductos (
        RelInsumoId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_RelInsumosSectoresProductos PRIMARY KEY,
        ProductoId  VARCHAR(25)       NOT NULL
            CONSTRAINT FK_RelInsumosSectoresProductos_Productos REFERENCES dbo.Productos (ProductoId),
        SectorId    INT               NULL      -- NULL = cualquier sector (concepto por defecto)
            CONSTRAINT FK_RelInsumosSectoresProductos_Sectores REFERENCES dbo.InsumosSectores (SectorId),
        ConfigId    INT               NULL      -- NULL = se descuenta por fórmula (no se procesa)
            CONSTRAINT FK_RelInsumosSectoresProductos_ConfigAsientos REFERENCES dbo.ConfigAsientos (ConfigId)
    );
    CREATE UNIQUE INDEX UX_RelInsumosSectoresProductos ON dbo.RelInsumosSectoresProductos (ProductoId, SectorId);');

-- 3. Planillas
IF OBJECT_ID(N'dbo.InsumosPlanillas', N'U') IS NULL
    EXEC (N'CREATE TABLE dbo.InsumosPlanillas (
        InsumosPlanillaId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InsumosPlanillas PRIMARY KEY,
        EstablecimientoId INT               NOT NULL
            CONSTRAINT FK_InsumosPlanillas_Establecimientos REFERENCES dbo.GWREstablecimientos (EstablecimientoId),
        DepositoId        INT               NOT NULL,
        Usuario           NVARCHAR(100)     NOT NULL,   -- nombre de quien la cargó
        UsuarioEmail      NVARCHAR(150)     NULL,
        FechaInicio       DATETIME          NOT NULL,   -- cuándo empezó a cargarla
        Fecha             DATETIME          NOT NULL CONSTRAINT DF_InsumosPlanillas_Fecha DEFAULT GETDATE(), -- cuándo la guardó
        Observaciones     NVARCHAR(500)     NULL,
        Estado            TINYINT           NOT NULL CONSTRAINT DF_InsumosPlanillas_Estado DEFAULT 0
            -- 0 = cargada; la confirmación y el procesamiento se agregan en el segundo paso
    );
    CREATE INDEX IX_InsumosPlanillas_Establecimiento ON dbo.InsumosPlanillas (EstablecimientoId, Fecha);');

IF OBJECT_ID(N'dbo.InsumosPlanillasDetalle', N'U') IS NULL
    EXEC (N'CREATE TABLE dbo.InsumosPlanillasDetalle (
        InsumosPlanillaDetalleId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InsumosPlanillasDetalle PRIMARY KEY,
        InsumosPlanillaId        INT               NOT NULL
            CONSTRAINT FK_InsumosPlanillasDetalle_Planillas REFERENCES dbo.InsumosPlanillas (InsumosPlanillaId),
        Renglon                  INT               NOT NULL,   -- orden de carga
        ProductoId               VARCHAR(25)       NOT NULL
            CONSTRAINT FK_InsumosPlanillasDetalle_Productos REFERENCES dbo.Productos (ProductoId),
        Cantidad                 DECIMAL(18,4)     NOT NULL CONSTRAINT CK_InsumosPlanillasDetalle_Cantidad CHECK (Cantidad > 0),
        SectorId                 INT               NOT NULL
            CONSTRAINT FK_InsumosPlanillasDetalle_Sectores REFERENCES dbo.InsumosSectores (SectorId),
        ConfigId                 INT               NULL        -- concepto al guardar; NULL = se descuenta por fórmula
            CONSTRAINT FK_InsumosPlanillasDetalle_ConfigAsientos REFERENCES dbo.ConfigAsientos (ConfigId),
        Lote                     NVARCHAR(50)      NULL,
        Observaciones            NVARCHAR(250)     NULL
    );
    CREATE INDEX IX_InsumosPlanillasDetalle_Planilla ON dbo.InsumosPlanillasDetalle (InsumosPlanillaId);');

-- 4. Tipo de notificación
INSERT INTO dbo.TiposNotificacion (TipoNotificacionId, Descripcion)
SELECT 6, N'Notificación de insumos'
WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposNotificacion WHERE TipoNotificacionId = 6);

-- 5. Permiso
IF COL_LENGTH(N'dbo.PermisosGestion', N'CargaInsumos') IS NULL
    EXEC (N'ALTER TABLE dbo.PermisosGestion ADD CargaInsumos BIT NOT NULL
            CONSTRAINT DF_PermisosGestion_CargaInsumos DEFAULT (0);');

COMMIT TRANSACTION;

PRINT N'Carga de insumos: tablas, tipo de notificación 6 y permiso CargaInsumos listos.';
GO
