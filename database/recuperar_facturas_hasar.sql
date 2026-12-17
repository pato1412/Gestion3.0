/*
  Devuelve a la cola de pendientes las facturas de Hasar que quedaron como "Advertencia" porque Simple Tempo
  no devolvió el cliente (15 al 17/12/2026). Como Advertencia, "Procesar Pendientes" no las reintenta.
  Correr en ENSEMBLE, DESPUÉS de publicar Ensemble y WSHasar con los arreglos: con la versión anterior, si
  vuelve a fallar el cliente, la factura sale otra vez de la cola.

  Pasos:
    1. Correrlo como está: solo muestra las facturas, no cambia nada.
    2. Probar con una: poner su ErrorId en @SoloErrorId y @Confirmar = 1. Después, en Gestión 2.0 (Cierre de Caja
       del local), "Procesar Pendientes", y revisar en Simple Tempo que la factura esté una sola vez.
    3. Recuperar el resto: @SoloErrorId = NULL y @Confirmar = 1.

  - Solo cambia TipoError. No crea facturas: las crea el local cuando procesa sus pendientes.
  - Si una factura ya está en Simple Tempo no se duplica: antes de crearla se busca por punto de venta y número,
    y queda como procesada.
  - Deja afuera las que ya tienen otro registro de Facturacion con la misma etiqueta: se resuelven con ese.
  - Se puede volver a correr: las que ya se recuperaron no vuelven a aparecer.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET LOCK_TIMEOUT 30000;

DECLARE @Confirmar   BIT = 0;       -- 1 = hacer el cambio
DECLARE @SoloErrorId INT = NULL;    -- un ErrorId = solo esa factura; NULL = todas

DECLARE @Facturas TABLE (ErrorId INT PRIMARY KEY);

INSERT @Facturas (ErrorId)
SELECT L.ErrorId
FROM dbo.WSlogEvents L
WHERE L.TipoError = 'Advertencia'
  AND L.Procesado = 0
  AND L.Aplicacion = 'SetDocumentosHasar'
  AND L.Etiqueta LIKE 'FC[AB]-%'
  AND L.Observaciones LIKE 'No se pudo obtener la informaci_n del cliente de Simple Tempo%'
  AND (@SoloErrorId IS NULL OR L.ErrorId = @SoloErrorId)
  AND NOT EXISTS (SELECT 1 FROM dbo.WSlogEvents F
                  WHERE F.EstablecimientoId = L.EstablecimientoId
                    AND F.Etiqueta = L.Etiqueta
                    AND F.TipoError = 'Facturacion');

IF @Confirmar = 1
BEGIN
    UPDATE L
    SET L.TipoError = 'Facturacion'
    FROM dbo.WSlogEvents L
    JOIN @Facturas X ON X.ErrorId = L.ErrorId
    WHERE L.TipoError = 'Advertencia' AND L.Procesado = 0;

    SELECT @@ROWCOUNT AS FacturasDevueltasALaCola;
END
ELSE
    SELECT COUNT(*) AS FacturasARecuperar FROM @Facturas;

SELECT L.ErrorId, E.Descripcion AS Local, L.Etiqueta, L.Fecha AS FechaError, L.TipoError,
       TRY_CAST(JSON_VALUE(L.Body, '$.totales.importeTotal') AS DECIMAL(18, 2)) AS Importe
FROM @Facturas X
JOIN dbo.WSlogEvents L ON L.ErrorId = X.ErrorId
LEFT JOIN dbo.GWREstablecimientos E ON E.EstablecimientoId = L.EstablecimientoId
ORDER BY E.Descripcion, L.ErrorId;
