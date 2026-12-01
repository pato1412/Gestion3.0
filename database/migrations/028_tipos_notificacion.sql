/*
    028 - Tipos de notificación por mail (RelEstablecimientosNotificaciones)

    RelEstablecimientosNotificaciones tiene los mails a los que se mandan las notificaciones de cada
    establecimiento. Hasta ahora todas las filas eran del tipo 1 y servían para todo (pedidos, inventario,
    mermas, cierre de caja). Esta migración separa los tipos:

      1 Aplicativo de pedidos   pedidos propios y copia de los pedidos a proveedores (lo de siempre)
      2 Ajustes de inventario   inventario, mermas y donaciones
      3 Cierre de caja
      4 Faltantes de pedido     recepción y pickeo
      5 Pedido de influencer    planillas de "Retiro de influencer" de Gestión 3.0

    Qué hace, en una transacción:
      1. Crea dbo.TiposNotificacion con esos 5 tipos.
      2. En RelEstablecimientosNotificaciones:
           - agrega RelNotificacionId (IDENTITY, clave primaria): la tabla no tenía clave;
           - permite EstablecimientoId NULL: un mail con NULL (o 0) vale para todos los establecimientos;
           - agrega las claves foráneas a TiposNotificacion y GWREstablecimientos y un índice único
             (tipo + establecimiento + mail) para que no se repitan.
      3. Copia los mails del tipo 1 a los tipos 2 y 3, porque inventario, mermas y cierre de caja pasan a
         usarlos: así nadie deja de recibir nada y después se depura desde el configurador. Los tipos 4 y 5
         son mails nuevos: arrancan vacíos y se cargan desde el configurador.

    Es compatible con lo que ya está publicado: las filas del tipo 1 no cambian. Correrla antes de publicar
    WSMaestros y Ensemble con los tipos.

    Se corre en ENSEMBLE. Se puede volver a correr: cada paso se hace solo si falta, y la copia solo si el
    tipo 2 o 3 todavía no tiene mails.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID(N'dbo.RelEstablecimientosNotificaciones', N'U') IS NULL
    THROW 50001, N'No existe dbo.RelEstablecimientosNotificaciones: correr la migración en ENSEMBLE.', 1;

-- Sin esto no se pueden crear las claves foráneas ni el índice único
IF EXISTS (SELECT 1 FROM dbo.RelEstablecimientosNotificaciones n
           WHERE n.EstablecimientoId IS NOT NULL AND n.EstablecimientoId <> 0
             AND NOT EXISTS (SELECT 1 FROM dbo.GWREstablecimientos e WHERE e.EstablecimientoId = n.EstablecimientoId))
    THROW 50002, N'Hay mails de establecimientos que no existen en GWREstablecimientos: revisarlos antes de correr. No se cambió nada.', 1;

IF EXISTS (SELECT 1 FROM dbo.RelEstablecimientosNotificaciones
           GROUP BY TipoNotificacionId, EstablecimientoId, Email HAVING COUNT(*) > 1)
    THROW 50003, N'Hay mails repetidos (mismo tipo, establecimiento y mail): dejar uno solo antes de correr. No se cambió nada.', 1;

IF EXISTS (SELECT 1 FROM dbo.RelEstablecimientosNotificaciones WHERE TipoNotificacionId NOT BETWEEN 1 AND 5)
    THROW 50004, N'Hay mails con un TipoNotificacionId fuera de 1 a 5: revisarlos antes de correr. No se cambió nada.', 1;

-- Todo en el mismo lote que las validaciones: si alguna corta, no se cambia nada
BEGIN TRANSACTION;

-- 1. Tipos
IF OBJECT_ID(N'dbo.TiposNotificacion', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TiposNotificacion (
        TipoNotificacionId INT           NOT NULL CONSTRAINT PK_TiposNotificacion PRIMARY KEY,
        Descripcion        NVARCHAR(100) NOT NULL,
        Activo             BIT           NOT NULL CONSTRAINT DF_TiposNotificacion_Activo DEFAULT 1
    );
END

INSERT INTO dbo.TiposNotificacion (TipoNotificacionId, Descripcion)
SELECT t.Id, t.Descripcion
FROM (VALUES (1, N'Aplicativo de pedidos'), (2, N'Ajustes de inventario'), (3, N'Cierre de caja'),
             (4, N'Faltantes de pedido'), (5, N'Pedido de influencer')) t (Id, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposNotificacion x WHERE x.TipoNotificacionId = t.Id);

-- 2. Clave, establecimiento opcional, claves foráneas e índice único
IF COL_LENGTH(N'dbo.RelEstablecimientosNotificaciones', N'RelNotificacionId') IS NULL
    EXEC (N'ALTER TABLE dbo.RelEstablecimientosNotificaciones ADD RelNotificacionId INT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_RelEstablecimientosNotificaciones PRIMARY KEY;');

IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.RelEstablecimientosNotificaciones')
           AND name = N'EstablecimientoId' AND is_nullable = 0)
    EXEC (N'ALTER TABLE dbo.RelEstablecimientosNotificaciones ALTER COLUMN EstablecimientoId INT NULL;');

-- Los 0 que pudiera haber pasan a NULL (los dos significan "todos los establecimientos")
EXEC (N'UPDATE dbo.RelEstablecimientosNotificaciones SET EstablecimientoId = NULL WHERE EstablecimientoId = 0;');

IF OBJECT_ID(N'dbo.FK_RelEstablecimientosNotificaciones_Tipos', N'F') IS NULL
    EXEC (N'ALTER TABLE dbo.RelEstablecimientosNotificaciones ADD CONSTRAINT FK_RelEstablecimientosNotificaciones_Tipos
            FOREIGN KEY (TipoNotificacionId) REFERENCES dbo.TiposNotificacion (TipoNotificacionId);');

IF OBJECT_ID(N'dbo.FK_RelEstablecimientosNotificaciones_Establecimientos', N'F') IS NULL
    EXEC (N'ALTER TABLE dbo.RelEstablecimientosNotificaciones ADD CONSTRAINT FK_RelEstablecimientosNotificaciones_Establecimientos
            FOREIGN KEY (EstablecimientoId) REFERENCES dbo.GWREstablecimientos (EstablecimientoId);');

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.RelEstablecimientosNotificaciones')
               AND name = N'UX_RelEstablecimientosNotificaciones')
    EXEC (N'CREATE UNIQUE INDEX UX_RelEstablecimientosNotificaciones
            ON dbo.RelEstablecimientosNotificaciones (TipoNotificacionId, EstablecimientoId, Email);');

-- 3. Los tipos 2 y 3 arrancan con los mismos mails que el 1
DECLARE @Copiados INT = 0;
EXEC sp_executesql N'
    INSERT INTO dbo.RelEstablecimientosNotificaciones (EstablecimientoId, AplicacionId, TipoNotificacionId, Email)
    SELECT n.EstablecimientoId, n.AplicacionId, t.Tipo, n.Email
    FROM dbo.RelEstablecimientosNotificaciones n
    CROSS JOIN (VALUES (2), (3)) t (Tipo)
    WHERE n.TipoNotificacionId = 1
      AND NOT EXISTS (SELECT 1 FROM dbo.RelEstablecimientosNotificaciones x WHERE x.TipoNotificacionId = t.Tipo);
    SET @Copiados = @@ROWCOUNT;', N'@Copiados INT OUTPUT', @Copiados = @Copiados OUTPUT;

COMMIT TRANSACTION;

DECLARE @Resumen NVARCHAR(400) = (
    SELECT STUFF((SELECT N', ' + t.Descripcion + N': ' + CAST(COUNT(n.TipoNotificacionId) AS NVARCHAR(10))
                  FROM dbo.TiposNotificacion t
                  LEFT JOIN dbo.RelEstablecimientosNotificaciones n ON n.TipoNotificacionId = t.TipoNotificacionId
                  GROUP BY t.TipoNotificacionId, t.Descripcion
                  ORDER BY t.TipoNotificacionId
                  FOR XML PATH('')), 1, 2, N''));
PRINT CONCAT(N'Mails copiados a los tipos 2 y 3: ', @Copiados, N'.');
PRINT N'Mails por tipo: ' + @Resumen + N'.';
GO
