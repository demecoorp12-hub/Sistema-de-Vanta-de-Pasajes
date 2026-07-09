// ============================================================
// db.js — Conexión a la base de datos en la nube (Supabase/Postgres)
// ============================================================
// Usa el driver oficial "pg" (el estándar de la industria para
// conectar Node.js a PostgreSQL). Es la ÚNICA dependencia externa
// de todo el proyecto — es indispensable porque Node.js no trae
// un cliente de PostgreSQL incorporado (a diferencia de SQLite).
//
// Las contraseñas se guardan con "scrypt" (módulo nativo
// "node:crypto"), sin librerías externas para eso.
// ============================================================
const crypto = require('node:crypto');
const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('❌ Falta la variable de entorno DATABASE_URL.');
  console.error('   Copia la cadena de conexión desde Supabase → Project Settings → Database');
  console.error('   y colócala en tu archivo .env como: DATABASE_URL=postgresql://...');
  process.exit(1);
}

// Supabase (y la mayoría de Postgres en la nube) requieren SSL.
// Para una base de datos local sin SSL, deja DATABASE_URL sin
// "sslmode=require" y esto lo detecta automáticamente.
const necesitaSSL = /supabase|render\.com|railway|amazonaws|sslmode=require/i.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: necesitaSSL ? { rejectUnauthorized: false } : false,
  max: 5, // Supabase free tier acepta pocas conexiones simultáneas
});

pool.on('error', (err) => {
  console.error('❌ Error inesperado en el pool de PostgreSQL:', err.message);
});

// ------------------------------------------------------------
// snake_case (Postgres) <-> camelCase (JavaScript/JSON)
// ------------------------------------------------------------
function toCamelKey(key) {
  return key.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}
function toCamel(row) {
  if (!row) return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) out[toCamelKey(k)] = v;
  return out;
}
function rowsToCamel(rows) {
  return rows.map(toCamel);
}

// ------------------------------------------------------------
// Helper central de consultas: query(sql, params) -> filas en camelCase
// ------------------------------------------------------------
async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result;
}
async function one(sql, params = []) {
  const result = await pool.query(sql, params);
  return toCamel(result.rows[0]);
}
async function many(sql, params = []) {
  const result = await pool.query(sql, params);
  return rowsToCamel(result.rows);
}

// ------------------------------------------------------------
// Contraseñas seguras (hash + sal, sin librerías externas)
// ------------------------------------------------------------
function hashPassword(plainText) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plainText, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(plainText, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const check = crypto.scryptSync(plainText, salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(check, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ------------------------------------------------------------
// Inicialización: crea usuarios de prueba si la tabla está vacía
// (las tablas en sí se crean pegando base-datos/esquema.sql en el
// "SQL Editor" de Supabase — ver el tutorial en README.md)
// ------------------------------------------------------------
async function initDatabase() {
  try {
    await pool.query('SELECT 1'); // valida que la conexión funciona
  } catch (err) {
    console.error('❌ No se pudo conectar a la base de datos:', err.message);
    console.error('   Revisa que DATABASE_URL sea correcto y que ya hayas');
    console.error('   ejecutado base-datos/esquema.sql en el SQL Editor de Supabase.');
    process.exit(1);
  }
  await seedUsuariosDePrueba();
  console.log('✅ Conectado a la base de datos en la nube (Supabase/Postgres)');
}

async function seedUsuariosDePrueba() {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM users');
  if (rows[0].total > 0) return; // ya hay usuarios, no crear de nuevo

  const usuarios = [
    ['admin', 'admin123', 'Juan Demetrio', 'García Espino', 'admin', 'San Lucas', '74435525', 'admin@sanlucas.com'],
    ['vendedor1', 'vend123', 'Aleyda', 'Atao Mamani', 'vendedor', 'Sucre', '72892186', 'vendedor@sanlucas.com'],
    ['consulta', 'cons123', 'Daniela', 'González Figuero', 'consulta', 'Tarija', '71892051', 'consulta@sanlucas.com'],
    ['conductor1', 'cond123', 'Miguel', 'Choque Huanca', 'conductor', 'San Lucas', '75728759', 'conductor@sanlucas.com'],
    ['superadmin', 'super2024', 'Administrador', 'San Lucas', 'admin', 'San Lucas', '74403397', 'super@sanlucas.com'],
  ];
  for (const [login, pass, nombres, apellidos, rol, oficina, tel, email] of usuarios) {
    await pool.query(
      `INSERT INTO users (login, pass_hash, nombres, apellidos, rol, oficina, tel, email, activo, fecha_creacion)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,$9)`,
      [login, hashPassword(pass), nombres, apellidos, rol, oficina, tel, email, new Date().toISOString()]
    );
  }
  console.log('✅ Usuarios de prueba creados (ver README.md para las contraseñas)');
}

module.exports = {
  pool, query, one, many, toCamel, rowsToCamel,
  initDatabase, hashPassword, verifyPassword,
};
