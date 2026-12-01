/*
    027 - Recordatorios propios para los locales que compartían cliente en el Tempo ERP

    En el Tempo ERP los recordatorios colgaban del cliente. La Plata C13, La Plata C7 y Cipolletti
    compartían cliente con Ensenada y Cipolletti 2: no tenían recordatorios propios (la consulta del
    calendario los excluía para no duplicar) y les llegaban los de ese otro local, porque sus mails
    estaban entre los invitados. En CalendarioRecordatorios cada local tiene los suyos con su mail, así
    que la 024/025 no les cargó nada y se quedarían sin recordatorios.

    Esta migración les copia los recordatorios del local con el que compartían cliente (mismas
    clasificaciones, días, frecuencias y última fecha) y les carga su mail en ClasificacionEmails:
      - La Plata C13 (100) <- Ensenada (107), laplata@luz-azul.com.ar
      - La Plata C7  (101) <- Ensenada (107), laplata2@luz-azul.com.ar
      - La Plata C19 (202) <- Ensenada (107), laplata4@luz-azul.com.ar (en el Tempo ERP no recibía)
      - Cipolletti   (139) <- Cipolletti 2 (163), cipolletti1@luz-azul.com.ar

    Valida antes: los ids corresponden a esos locales y están dados de alta, y el local de origen
    tiene recordatorios. Si algo no coincide, corta sin cambiar nada.

    Se corre en ENSEMBLE, después de la 024, 025 y 026. Se puede volver a correr: no duplica
    recordatorios (mismo local, clasificación y día) ni toca los local + clasificación que ya tienen
    mails.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

DECLARE @Copias TABLE (
    Destino       INT           NOT NULL PRIMARY KEY,
    NombreDestino NVARCHAR(50)  NOT NULL,
    Origen        INT           NOT NULL,
    NombreOrigen  NVARCHAR(50)  NOT NULL,
    Email         NVARCHAR(100) NOT NULL
);
INSERT INTO @Copias (Destino, NombreDestino, Origen, NombreOrigen, Email) VALUES
    (100, N'La Plata C13', 107, N'Ensenada',     N'laplata@luz-azul.com.ar'),
    (101, N'La Plata C7',  107, N'Ensenada',     N'laplata2@luz-azul.com.ar'),
    (202, N'La Plata C19', 107, N'Ensenada',     N'laplata4@luz-azul.com.ar'),
    (139, N'Cipolletti',   163, N'Cipolletti 2', N'cipolletti1@luz-azul.com.ar');

DECLARE @Errores NVARCHAR(2000) = STUFF((
    SELECT N'; ' + x.Problema
    FROM (
        SELECT N'el ' + CAST(c.Destino AS NVARCHAR(10)) + N' no es ' + c.NombreDestino + N' dado de alta' AS Problema
        FROM @Copias c
        WHERE NOT EXISTS (SELECT 1 FROM dbo.GWREstablecimientos e
                          WHERE e.EstablecimientoId = c.Destino AND e.Descripcion = c.NombreDestino AND e.Alta = 1)
        UNION
        SELECT N'el ' + CAST(c.Origen AS NVARCHAR(10)) + N' no es ' + c.NombreOrigen + N' dado de alta'
        FROM @Copias c
        WHERE NOT EXISTS (SELECT 1 FROM dbo.GWREstablecimientos e
                          WHERE e.EstablecimientoId = c.Origen AND e.Descripcion = c.NombreOrigen AND e.Alta = 1)
        UNION
        SELECT c.NombreOrigen + N' no tiene recordatorios'
        FROM @Copias c
        WHERE NOT EXISTS (SELECT 1 FROM dbo.CalendarioRecordatorios r WHERE r.EstablecimientoId = c.Origen)
    ) x
    FOR XML PATH('')), 1, 2, N'');

IF @Errores IS NOT NULL
BEGIN
    DECLARE @Msg NVARCHAR(2048) = N'No se puede copiar: ' + @Errores + N'. No se cambió nada.';
    THROW 50001, @Msg, 1;
END

DECLARE @Recordatorios INT, @Mails INT;

BEGIN TRANSACTION;

INSERT INTO dbo.CalendarioRecordatorios (EstablecimientoId, ClasificacionId, Dia, Frecuencia, UltimaFecha)
SELECT c.Destino, r.ClasificacionId, r.Dia, r.Frecuencia, r.UltimaFecha
FROM @Copias c
JOIN dbo.CalendarioRecordatorios r ON r.EstablecimientoId = c.Origen
WHERE NOT EXISTS (SELECT 1 FROM dbo.CalendarioRecordatorios x
                  WHERE x.EstablecimientoId = c.Destino AND x.ClasificacionId = r.ClasificacionId AND x.Dia = r.Dia);
SET @Recordatorios = @@ROWCOUNT;

-- Un mail por cada clasificación de recordatorios que tiene el local (las copiadas y las que ya tuviera)
INSERT INTO dbo.ClasificacionEmails (ClasificacionId, EstablecimientoId, Email)
SELECT DISTINCT r.ClasificacionId, c.Destino, c.Email
FROM @Copias c
JOIN dbo.CalendarioRecordatorios r ON r.EstablecimientoId = c.Destino
WHERE NOT EXISTS (SELECT 1 FROM dbo.ClasificacionEmails ce
                  WHERE ce.ClasificacionId = r.ClasificacionId AND ce.EstablecimientoId = c.Destino);
SET @Mails = @@ROWCOUNT;

COMMIT TRANSACTION;

PRINT CONCAT(N'Recordatorios copiados: ', @Recordatorios, N'. Mails agregados: ', @Mails, N'.');
GO
