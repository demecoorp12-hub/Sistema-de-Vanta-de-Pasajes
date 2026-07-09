-- ============================================================
-- ESQUEMA DE BASE DE DATOS (PostgreSQL / Supabase) — Sistema San Lucas
-- ============================================================
-- Este archivo se ejecuta UNA VEZ, dentro de Supabase:
-- Panel de Supabase → "SQL Editor" → pegar todo este archivo → "Run".
--
-- Usa "IF NOT EXISTS" y "ON CONFLICT ... DO NOTHING", así que es
-- seguro volver a ejecutarlo sin que borre ni duplique nada.
--
-- Nota: las columnas usan snake_case (fecha_salida, auto_id, etc.)
-- porque así es como PostgreSQL nombra las columnas por dentro. El
-- backend (backend/db.js) las convierte automáticamente a camelCase
-- (fechaSalida, autoId...) antes de enviarlas al frontend, así que
-- no tienes que preocuparte por esto al usar el sistema.
--
-- Nota sobre USUARIOS: las contraseñas NO se insertan aquí. Se crean
-- automáticamente la primera vez que arranca el backend (server.js),
-- porque cada una debe cifrarse con una sal aleatoria distinta.
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    login TEXT UNIQUE NOT NULL,
    pass_hash TEXT NOT NULL,
    nombres TEXT NOT NULL,
    apellidos TEXT,
    rol TEXT NOT NULL DEFAULT 'vendedor',
    oficina TEXT,
    tel TEXT,
    email TEXT,
    activo BOOLEAN NOT NULL DEFAULT true,
    fecha_creacion TEXT
);

CREATE TABLE IF NOT EXISTS autos (
    id SERIAL PRIMARY KEY,
    placa TEXT NOT NULL,
    tipo TEXT NOT NULL,
    conductor TEXT,
    asientos INTEGER NOT NULL DEFAULT 7,
    ruta TEXT,
    terminal TEXT,
    color TEXT,
    estado TEXT NOT NULL DEFAULT 'Disponible',
    propietario TEXT
);

CREATE TABLE IF NOT EXISTS oficinas (
    id SERIAL PRIMARY KEY,
    nombre TEXT NOT NULL,
    ciudad TEXT NOT NULL,
    admin TEXT,
    tel TEXT,
    dir TEXT,
    email TEXT
);

CREATE TABLE IF NOT EXISTS pasajes (
    id SERIAL PRIMARY KEY,
    boleto TEXT UNIQUE NOT NULL,
    nombres TEXT NOT NULL,
    apellidos TEXT,
    ci TEXT,
    telefono TEXT,
    edad INTEGER,
    auto_id INTEGER REFERENCES autos(id),
    tipo TEXT,
    origen TEXT,
    destino TEXT,
    asiento INTEGER,
    ubicacion TEXT,
    hora_salida TEXT,
    fecha_salida TEXT,
    precio NUMERIC NOT NULL DEFAULT 0,
    vendedor TEXT,
    oficina TEXT,
    fecha_reg TEXT,
    estado TEXT NOT NULL DEFAULT 'Confirmado',
    pago TEXT NOT NULL DEFAULT 'Pagado'
);

CREATE TABLE IF NOT EXISTS activity (
    id SERIAL PRIMARY KEY,
    ts TEXT,
    texto TEXT
);

CREATE TABLE IF NOT EXISTS dblog (
    id SERIAL PRIMARY KEY,
    ts TEXT,
    op TEXT,
    tabla TEXT,
    detalle TEXT,
    estado TEXT
);

-- ============================================================
-- DATOS INICIALES (ids fijos + ON CONFLICT DO NOTHING para que
-- nunca se dupliquen si este archivo se ejecuta más de una vez)
-- ============================================================

INSERT INTO autos (id, placa, tipo, conductor, asientos, ruta, terminal, color, estado, propietario) VALUES
 (1, '2680HHG', 'Noah',    'Flavio Condori', 7,  'San Lucas → Sucre',   'Sucre',     'Blanco',   'Disponible', 'Flavio Condori'),
 (2, '4273EFN', 'Noah',    'Renan Ninaja',   7,  'Sucre → San Lucas',   'San Lucas', 'Plateado', 'Disponible', 'Renan Ninaja'),
 (3, '5625PG',  'Minivan', 'Rodrigo Guispe', 10, 'San Lucas → Tarija',  'Tarija',    'Blanco',   'Disponible', 'Rodrigo Guispe'),
 (4, '2884HJC', 'Noah',    'Rene Avalos',    7,  'Tarija → San Lucas',  'San Lucas', 'Perla',    'En ruta',    'Rene Avalos'),
 (5, '2615DAL', 'Ipsum',   'Miguel Choque',  7,  'Sucre → Puna',        'Sucre',     'Azul',     'Disponible', 'Miguel Choque'),
 (6, '2197GXC', 'Noah',    'Victor Condori', 7,  'San Lucas → Camargo', 'San Lucas', 'Café',     'Disponible', 'Victor Condori')
ON CONFLICT (id) DO NOTHING;

INSERT INTO oficinas (id, nombre, ciudad, admin, tel, dir, email) VALUES
 (1, 'Oficina Sucre',     'Sucre',     'Juan Demetrio García Espino', '72892186', 'Plaza El Reloj, Sucre',        'sucre@sanlucas.com'),
 (2, 'Oficina San Lucas', 'San Lucas', 'Administrador San Lucas',     '74403397', 'Plaza Trigo Arce, San Lucas',  'sanlucas@sanlucas.com'),
 (3, 'Oficina Puna',      'Puna',      'Aleyda Atao',                 '75728759', 'Plaza Central, Puna',          'puna@sanlucas.com'),
 (4, 'Oficina Tarija',    'Tarija',    'Paola Nieve',                 '71892051', 'Parada El Norte, Tarija',      'tarija@sanlucas.com'),
 (5, 'Oficina Camargo',   'Camargo',   'Richard Garcia',              '68594250', 'Parada de Sindicatos, Camargo','camargo@sanlucas.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO pasajes (id, boleto, nombres, apellidos, ci, telefono, edad, auto_id, tipo, origen, destino, asiento, ubicacion, hora_salida, fecha_salida, precio, vendedor, oficina, fecha_reg, estado, pago) VALUES
 (1000, 'BL-001000', 'Daniela',   'González',        '74617605',  '', 28, 1, 'Noah',    'San Lucas', 'Sucre',   3, 'Ventana', '10:00', to_char(now(),'YYYY-MM-DD'), 60, 'admin',     'San Lucas', now()::text, 'Confirmado', 'Pagado'),
 (1001, 'BL-001001', 'Francisco', 'Hurtado Garrín',  '1226235',   '', 35, 1, 'Noah',    'San Lucas', 'Sucre',   2, 'Pasillo', '10:00', to_char(now(),'YYYY-MM-DD'), 60, 'admin',     'San Lucas', now()::text, 'Confirmado', 'Pagado'),
 (1002, 'BL-001002', 'Miguel',    'Choque Durán',    '105548466', '', 22, 2, 'Noah',    'Sucre',     'San Lucas', 1, 'Ventana', '14:00', to_char(now(),'YYYY-MM-DD'), 60, 'vendedor1', 'Sucre',     now()::text, 'Confirmado', 'Pagado'),
 (1003, 'BL-001003', 'Oscar',     'Montecino',       '16266216',  '', 40, 3, 'Minivan', 'San Lucas', 'Tarija',  6, 'Pasillo', '06:00', to_char(now(),'YYYY-MM-DD'), 80, 'vendedor1', 'San Lucas', now()::text, 'Confirmado', 'Pagado')
ON CONFLICT (id) DO NOTHING;

INSERT INTO activity (id, ts, texto) VALUES
 (1, now()::text, 'Sistema inicializado con datos de ejemplo')
ON CONFLICT (id) DO NOTHING;

-- Ajustar los contadores automáticos (SERIAL) para que el próximo
-- id generado continúe después de los ids fijos de arriba, y no
-- choque con ellos.
SELECT setval(pg_get_serial_sequence('autos','id'),   COALESCE((SELECT MAX(id) FROM autos), 1));
SELECT setval(pg_get_serial_sequence('oficinas','id'),COALESCE((SELECT MAX(id) FROM oficinas), 1));
SELECT setval(pg_get_serial_sequence('pasajes','id'), COALESCE((SELECT MAX(id) FROM pasajes), 1));
SELECT setval(pg_get_serial_sequence('activity','id'),COALESCE((SELECT MAX(id) FROM activity), 1));

-- ============================================================
-- TIEMPO REAL (Supabase Realtime) — opcional
-- ============================================================
-- Esta parte permite que la pantalla de todos los vendedores se
-- actualice sola cuando alguien más vende un pasaje, SIN exponer
-- datos personales (nombres, CI, teléfono) por el canal en vivo.
--
-- Cómo funciona: cada vez que se inserta o elimina un pasaje, un
-- disparador ("trigger") copia SOLO el dato del asiento (auto,
-- fecha, número de asiento) a esta tabla aparte. El frontend
-- escucha cambios en esta tabla liviana, nunca en la tabla
-- "pasajes" completa — así el navegador de un desconocido con la
-- llave pública nunca puede leer nombres ni carnets de identidad.
-- ============================================================

CREATE TABLE IF NOT EXISTS asientos_eventos (
    id SERIAL PRIMARY KEY,
    auto_id INTEGER,
    fecha_salida TEXT,
    asiento INTEGER,
    accion TEXT,           -- 'ocupado' o 'liberado'
    ts TEXT DEFAULT now()::text
);

CREATE OR REPLACE FUNCTION notificar_cambio_asiento() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO asientos_eventos(auto_id, fecha_salida, asiento, accion, ts)
    VALUES (NEW.auto_id, NEW.fecha_salida, NEW.asiento, 'ocupado', now()::text);
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO asientos_eventos(auto_id, fecha_salida, asiento, accion, ts)
    VALUES (OLD.auto_id, OLD.fecha_salida, OLD.asiento, 'liberado', now()::text);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_asientos_eventos ON pasajes;
CREATE TRIGGER trg_asientos_eventos
AFTER INSERT OR DELETE ON pasajes
FOR EACH ROW EXECUTE FUNCTION notificar_cambio_asiento();

-- Solo permitimos LEER esta tabla (nunca escribir) desde el navegador.
-- Escribir en ella solo lo hace el trigger de arriba, con permisos de servidor.
ALTER TABLE asientos_eventos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "lectura publica de eventos de asientos" ON asientos_eventos;
CREATE POLICY "lectura publica de eventos de asientos"
  ON asientos_eventos FOR SELECT USING (true);

-- Prendemos el "en vivo" solo para esta tabla liviana (no para "pasajes").
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'asientos_eventos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE asientos_eventos;
  END IF;
END $$;

-- Mantenemos la tabla pequeña (solo necesitamos los eventos recientes).
DELETE FROM asientos_eventos WHERE id NOT IN (
  SELECT id FROM asientos_eventos ORDER BY id DESC LIMIT 500
);
