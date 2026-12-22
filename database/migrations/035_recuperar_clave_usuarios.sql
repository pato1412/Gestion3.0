/*
    035 - "Olvidé mi contraseña" para los usuarios propios (UsuariosGestion, migración 014)

    Desde Gestión 3.0 el usuario pide un código, le llega por mail y con ese código elige la clave nueva.
    La clave vieja sigue sirviendo hasta que use el código: pedirlo no deja a nadie sin acceso.
      - CodigoRecuperacionHash: el código, guardado solo como hash con sal (igual que ClaveHash).
      - CodigoRecuperacionVence: hasta cuándo sirve (30 minutos después de pedirlo, hora del servidor).
      - CodigoRecuperacionIntentos: códigos incorrectos para el código vigente; al llegar a 5 deja de servir.

    Desde esta versión los usuarios propios también se pueden registrar en los establecimientos con
    Propio = 1 que trabajan con Simple Tempo. Eso no necesita cambios en la base.

    Requiere 014. Se corre en ENSEMBLE. Se puede volver a correr: cada columna se agrega solo si no existe.
*/
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.UsuariosGestion', N'U') IS NULL
    THROW 50001, N'No existe dbo.UsuariosGestion: correr antes la migración 014, en ENSEMBLE.', 1;
GO

IF COL_LENGTH(N'dbo.UsuariosGestion', N'CodigoRecuperacionHash') IS NULL
BEGIN
    ALTER TABLE dbo.UsuariosGestion ADD CodigoRecuperacionHash VARCHAR(200) NULL;
    PRINT N'Columna CodigoRecuperacionHash agregada.';
END
GO

IF COL_LENGTH(N'dbo.UsuariosGestion', N'CodigoRecuperacionVence') IS NULL
BEGIN
    ALTER TABLE dbo.UsuariosGestion ADD CodigoRecuperacionVence DATETIME NULL;
    PRINT N'Columna CodigoRecuperacionVence agregada.';
END
GO

IF COL_LENGTH(N'dbo.UsuariosGestion', N'CodigoRecuperacionIntentos') IS NULL
BEGIN
    ALTER TABLE dbo.UsuariosGestion ADD CodigoRecuperacionIntentos INT NOT NULL
        CONSTRAINT DF_UsuariosGestion_CodigoRecuperacionIntentos DEFAULT (0);
    PRINT N'Columna CodigoRecuperacionIntentos agregada.';
END
GO
