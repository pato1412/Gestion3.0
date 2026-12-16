/*
  Borra las planillas de insumos de prueba, antes de empezar a usarlas en fábrica. Correr en ENSEMBLE.

  - Borra las planillas 1 y 2 (cargadas por Pablo) con sus renglones.
  - La planilla 3 la cargó abolino el 14/12/2026: se borra solo si @BorrarPlanilla3 = 1.
  - No toca la configuración: InsumosSectores, RelInsumosSectoresProductos, ConfigAsientos, permisos y mails.
  - No reinicia la numeración: la próxima planilla es la 4. El número 1 ya está en Simple Tempo, en los
    movimientos de stock y en el asiento de la prueba, y no conviene que se repita en una planilla real.
  - No deshace nada en Simple Tempo: los movimientos y el asiento 1708196 de la planilla 1 se anulan allá.

  Es todo o nada. Solo borra esos números, así que volver a correrlo no afecta a las planillas nuevas.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @BorrarPlanilla3 BIT = 0;   -- 1 = borrar también la planilla 3

DECLARE @Pruebas TABLE (InsumosPlanillaId INT PRIMARY KEY);
INSERT @Pruebas VALUES (1), (2);
IF @BorrarPlanilla3 = 1 INSERT @Pruebas VALUES (3);

DECLARE @Renglones INT, @Planillas INT;

BEGIN TRY
    BEGIN TRANSACTION;

    IF EXISTS (SELECT 1 FROM dbo.InsumosPlanillas p WITH (UPDLOCK, HOLDLOCK)
               JOIN @Pruebas x ON x.InsumosPlanillaId = p.InsumosPlanillaId WHERE p.Estado = 1)
        THROW 50001, 'Una de las planillas se está procesando: esperá a que termine y volvé a correr el script.', 1;

    DELETE d FROM dbo.InsumosPlanillasDetalle d JOIN @Pruebas x ON x.InsumosPlanillaId = d.InsumosPlanillaId;
    SET @Renglones = @@ROWCOUNT;

    DELETE p FROM dbo.InsumosPlanillas p JOIN @Pruebas x ON x.InsumosPlanillaId = p.InsumosPlanillaId;
    SET @Planillas = @@ROWCOUNT;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT @Planillas AS PlanillasBorradas, @Renglones AS RenglonesBorrados,
       (SELECT COUNT(*) FROM dbo.InsumosPlanillas) AS PlanillasQueQuedan,
       (SELECT COUNT(*) FROM dbo.InsumosSectores) AS Sectores,
       (SELECT COUNT(*) FROM dbo.RelInsumosSectoresProductos) AS ProductosPorSector;
