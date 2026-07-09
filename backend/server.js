// ============================================================
// server.js — Backend del Sistema San Lucas (versión nube)
// ============================================================
// Servidor HTTP con el módulo nativo "http" (sin Express). La
// única dependencia externa de todo el proyecto es "pg", el
// cliente oficial de PostgreSQL para Node.js (necesario porque
// ahora la base de datos vive en Supabase, no en un archivo local).
// ============================================================
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const idx = t.indexOf('=');
    if (idx === -1) continue;
    const key = t.slice(0, idx).trim();
    let val = t.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadEnvFile();

const { pool, query, one, many, hashPassword, verifyPassword, initDatabase } = require('./db');

const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
const ROLES_VALIDOS = new Set(['admin', 'vendedor', 'consulta', 'conductor']);

// ------------------------------------------------------------
// Helpers de respuesta
// ------------------------------------------------------------
function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  });
  res.end(body);
}
function ok(res, data, status = 200) {
  const payload = { ok: true };
  if (data !== undefined) payload.data = data;
  sendJSON(res, status, payload);
}
function fail(res, msg, status = 400) {
  sendJSON(res, status, { ok: false, error: msg });
}
function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { resolve({}); }
    });
  });
}
function userPublic(u) {
  if (!u) return u;
  const { passHash, ...rest } = u;
  return rest;
}
function hoy() {
  return new Date().toISOString().split('T')[0];
}

async function pushLog(op, tabla, detalle, estado = 'OK') {
  await query('INSERT INTO dblog(ts,op,tabla,detalle,estado) VALUES ($1,$2,$3,$4,$5)',
    [new Date().toISOString(), op, tabla, detalle, estado]);
  await query(`DELETE FROM dblog WHERE id NOT IN (SELECT id FROM dblog ORDER BY id DESC LIMIT 200)`);
}
async function addActivity(texto) {
  await query('INSERT INTO activity(ts,texto) VALUES ($1,$2)', [new Date().toISOString(), texto]);
  await query(`DELETE FROM activity WHERE id NOT IN (SELECT id FROM activity ORDER BY id DESC LIMIT 50)`);
}

// ------------------------------------------------------------
// Router simple (sin dependencias)
// ------------------------------------------------------------
const routes = [];
function route(method, pattern, handler) {
  const paramNames = [];
  const regexStr = '^' + pattern.replace(/:[^/]+/g, (m) => {
    paramNames.push(m.slice(1));
    return '([^/]+)';
  }) + '/?$';
  routes.push({ method, regex: new RegExp(regexStr), paramNames, handler });
}

// ============================================================
// AUTH
// ============================================================
route('POST', '/api/login', async (req, res) => {
  const b = await readBody(req);
  const loginVal = (b.login || '').trim();
  const pass = (b.pass || '').trim();
  const row = await one('SELECT * FROM users WHERE login=$1 AND activo=true', [loginVal]);
  if (!row || !verifyPassword(pass, row.passHash)) {
    await pushLog('SELECT', 'users', `Intento de login fallido: ${loginVal}`, 'ERROR');
    return fail(res, 'Usuario o contraseña incorrectos', 401);
  }
  await addActivity(`Inicio de sesión: <strong>${row.nombres}</strong>`);
  await pushLog('SELECT', 'users', `Login: ${row.login} (${row.rol})`);
  ok(res, { user: userPublic(row) });
});

// ============================================================
// USUARIOS
// ============================================================
route('GET', '/api/usuarios', async (req, res) => {
  const rows = await many('SELECT * FROM users ORDER BY id');
  ok(res, rows.map(userPublic));
});

route('POST', '/api/usuarios', async (req, res) => {
  const b = await readBody(req);
  const loginVal = (b.login || '').trim();
  const pass = (b.pass || '').trim();
  const nombres = (b.nombres || '').trim();
  if (!loginVal || !nombres) return fail(res, 'Login y nombre son requeridos');
  if (pass.length < 6) return fail(res, 'Contraseña mínimo 6 caracteres');
  const rol = ROLES_VALIDOS.has(b.rol) ? b.rol : 'vendedor';
  const existe = await one('SELECT id FROM users WHERE login=$1', [loginVal]);
  if (existe) return fail(res, 'El login ya existe');
  const nuevo = await one(
    `INSERT INTO users(login,pass_hash,nombres,apellidos,rol,oficina,tel,email,activo,fecha_creacion)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,$9) RETURNING id`,
    [loginVal, hashPassword(pass), nombres, b.apellidos || '', rol, b.oficina || '', b.tel || '', b.email || '', new Date().toISOString()]
  );
  await addActivity(`Nuevo usuario creado: <strong>${nombres}</strong> (${rol})`);
  await pushLog('INSERT', 'usuarios', `login=${loginVal} rol=${rol}`);
  ok(res, { id: nuevo.id }, 201);
});

route('PUT', '/api/usuarios/:id', async (req, res, params) => {
  const uid = Number(params.id);
  const b = await readBody(req);
  const row = await one('SELECT * FROM users WHERE id=$1', [uid]);
  if (!row) return fail(res, 'Usuario no encontrado', 404);
  const rol = ROLES_VALIDOS.has(b.rol) ? b.rol : row.rol;
  await query(
    `UPDATE users SET login=$1,nombres=$2,apellidos=$3,rol=$4,oficina=$5,tel=$6,email=$7 WHERE id=$8`,
    [b.login ?? row.login, b.nombres ?? row.nombres, b.apellidos ?? row.apellidos, rol,
      b.oficina ?? row.oficina, b.tel ?? row.tel, b.email ?? row.email, uid]
  );
  if (b.pass) await query('UPDATE users SET pass_hash=$1 WHERE id=$2', [hashPassword(b.pass), uid]);
  await addActivity(`Usuario modificado: <strong>${b.nombres ?? row.nombres}</strong>`);
  await pushLog('UPDATE', 'usuarios', `ID=${uid} login=${b.login ?? row.login}`);
  ok(res);
});

route('DELETE', '/api/usuarios/:id', async (req, res, params) => {
  await query('DELETE FROM users WHERE id=$1', [Number(params.id)]);
  await pushLog('DELETE', 'usuarios', `ID=${params.id}`);
  ok(res);
});

route('PATCH', '/api/usuarios/:id/toggle', async (req, res, params) => {
  const uid = Number(params.id);
  const row = await one('SELECT activo FROM users WHERE id=$1', [uid]);
  if (!row) return fail(res, 'Usuario no encontrado', 404);
  const nuevo = !row.activo;
  await query('UPDATE users SET activo=$1 WHERE id=$2', [nuevo, uid]);
  await pushLog('UPDATE', 'usuarios', `ID=${uid} activo=${nuevo}`);
  ok(res, { activo: nuevo });
});

// ============================================================
// AUTOS
// ============================================================
route('GET', '/api/autos', async (req, res) => {
  ok(res, await many('SELECT * FROM autos ORDER BY id'));
});

route('POST', '/api/autos', async (req, res) => {
  const b = await readBody(req);
  const placa = (b.placa || '').trim();
  if (!placa) return fail(res, 'La placa es requerida');
  const nuevo = await one(
    `INSERT INTO autos(placa,tipo,conductor,asientos,ruta,terminal,color,estado,propietario)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [placa, b.tipo || 'Noah', b.conductor || '', Number(b.asientos) || 7,
      b.ruta || '', b.terminal || '', b.color || '', b.estado || 'Disponible', b.propietario || '']
  );
  await addActivity(`Nuevo auto registrado: <strong>${placa}</strong> (${b.tipo || ''})`);
  await pushLog('INSERT', 'autos', `placa=${placa} tipo=${b.tipo || ''}`);
  ok(res, { id: nuevo.id }, 201);
});

route('PUT', '/api/autos/:id', async (req, res, params) => {
  const aid = Number(params.id);
  const b = await readBody(req);
  const row = await one('SELECT * FROM autos WHERE id=$1', [aid]);
  if (!row) return fail(res, 'Auto no encontrado', 404);
  await query(
    `UPDATE autos SET placa=$1,tipo=$2,conductor=$3,asientos=$4,ruta=$5,terminal=$6,color=$7,estado=$8,propietario=$9 WHERE id=$10`,
    [b.placa ?? row.placa, b.tipo ?? row.tipo, b.conductor ?? row.conductor,
      Number(b.asientos ?? row.asientos), b.ruta ?? row.ruta, b.terminal ?? row.terminal,
      b.color ?? row.color, b.estado ?? row.estado, b.propietario ?? row.propietario, aid]
  );
  await pushLog('UPDATE', 'autos', `ID=${aid} placa=${b.placa ?? row.placa}`);
  ok(res);
});

route('DELETE', '/api/autos/:id', async (req, res, params) => {
  await query('DELETE FROM autos WHERE id=$1', [Number(params.id)]);
  await pushLog('DELETE', 'autos', `ID=${params.id}`);
  ok(res);
});

// ============================================================
// OFICINAS
// ============================================================
route('GET', '/api/oficinas', async (req, res) => {
  ok(res, await many('SELECT * FROM oficinas ORDER BY id'));
});

route('POST', '/api/oficinas', async (req, res) => {
  const b = await readBody(req);
  const nombre = (b.nombre || '').trim();
  const ciudad = (b.ciudad || '').trim();
  if (!nombre || !ciudad) return fail(res, 'Nombre y ciudad son requeridos');
  const nuevo = await one(
    `INSERT INTO oficinas(nombre,ciudad,admin,tel,dir,email) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [nombre, ciudad, b.admin || '', b.tel || '', b.dir || '', b.email || '']
  );
  await addActivity(`Nueva oficina: <strong>${nombre}</strong> (${ciudad})`);
  await pushLog('INSERT', 'oficinas', `nombre=${nombre} ciudad=${ciudad}`);
  ok(res, { id: nuevo.id }, 201);
});

route('PUT', '/api/oficinas/:id', async (req, res, params) => {
  const oid = Number(params.id);
  const b = await readBody(req);
  const row = await one('SELECT * FROM oficinas WHERE id=$1', [oid]);
  if (!row) return fail(res, 'Oficina no encontrada', 404);
  await query(
    'UPDATE oficinas SET nombre=$1,ciudad=$2,admin=$3,tel=$4,dir=$5,email=$6 WHERE id=$7',
    [b.nombre ?? row.nombre, b.ciudad ?? row.ciudad, b.admin ?? row.admin,
      b.tel ?? row.tel, b.dir ?? row.dir, b.email ?? row.email, oid]
  );
  await addActivity(`Oficina actualizada: <strong>${b.nombre ?? row.nombre}</strong>`);
  await pushLog('UPDATE', 'oficinas', `ID=${oid} nombre=${b.nombre ?? row.nombre}`);
  ok(res);
});

route('DELETE', '/api/oficinas/:id', async (req, res, params) => {
  await query('DELETE FROM oficinas WHERE id=$1', [Number(params.id)]);
  await pushLog('DELETE', 'oficinas', `ID=${params.id}`);
  ok(res);
});

// ============================================================
// PASAJES
// ============================================================
async function asientoOcupado(autoId, fecha, asiento, excludeId) {
  let q = 'SELECT id FROM pasajes WHERE auto_id=$1 AND fecha_salida=$2 AND asiento=$3';
  const p = [autoId, fecha, asiento];
  if (excludeId) { p.push(excludeId); q += ` AND id<>$${p.length}`; }
  const row = await one(q, p);
  return !!row;
}
function generarBoleto(id) {
  return 'BL-' + String(id).padStart(6, '0');
}

route('GET', '/api/pasajes', async (req, res, params, query_) => {
  const { destino = '', fecha = '', oficina = '', tipo = '', q = '', qtype = 'nombre' } = query_;
  let sql = 'SELECT * FROM pasajes WHERE 1=1';
  const p = [];
  if (destino) { p.push(destino); sql += ` AND destino=$${p.length}`; }
  if (fecha) { p.push(fecha); sql += ` AND fecha_salida=$${p.length}`; }
  if (oficina) { p.push(oficina); sql += ` AND oficina=$${p.length}`; }
  if (tipo) { p.push(tipo); sql += ` AND tipo=$${p.length}`; }
  sql += ' ORDER BY id DESC';
  let rows = await many(sql, p);

  if (q) {
    const qq = q.toLowerCase();
    rows = rows.filter((r) => {
      if (qtype === 'ci') return (r.ci || '').toLowerCase().includes(qq);
      if (qtype === 'boleto') return (r.boleto || '').toLowerCase().includes(qq);
      if (qtype === 'destino') return (r.destino || '').toLowerCase().includes(qq);
      return `${r.nombres} ${r.apellidos}`.toLowerCase().includes(qq);
    });
  }
  ok(res, rows);
});

route('GET', '/api/pasajes/asientos-ocupados', async (req, res, params, query_) => {
  const autoId = Number(query_.autoId);
  const fecha = query_.fecha || '';
  const excludeId = query_.excludeId ? Number(query_.excludeId) : null;
  if (!autoId || !fecha) return ok(res, []);
  let sql = 'SELECT asiento FROM pasajes WHERE auto_id=$1 AND fecha_salida=$2';
  const p = [autoId, fecha];
  if (excludeId) { p.push(excludeId); sql += ` AND id<>$${p.length}`; }
  const rows = await many(sql, p);
  ok(res, rows.map((r) => r.asiento));
});

route('POST', '/api/pasajes', async (req, res) => {
  const b = await readBody(req);
  const nombres = (b.nombres || '').trim();
  const apellidos = (b.apellidos || '').trim();
  const ci = (b.ci || '').trim();
  const autoId = Number(b.autoId);
  const asiento = Number(b.asiento);
  const fecha = b.fechaSalida || hoy();

  if (!nombres || !apellidos || !ci) return fail(res, 'Nombres, apellidos y CI son requeridos');
  if (!autoId) return fail(res, 'Seleccione un auto');
  if (!asiento) return fail(res, 'Seleccione un asiento');

  const auto = await one('SELECT * FROM autos WHERE id=$1', [autoId]);
  if (!auto) return fail(res, 'Auto no encontrado', 404);
  if (await asientoOcupado(autoId, fecha, asiento)) {
    return fail(res, 'Ese asiento ya está ocupado para la fecha seleccionada', 409);
  }

  const esPublica = !!b.esPublica;
  const estado = esPublica ? 'Reservado' : 'Confirmado';
  const pago = esPublica ? 'Pendiente' : 'Pagado';
  const vendedor = esPublica ? 'Venta publica web' : (b.vendedor || 'sistema');
  const oficina = esPublica ? 'Web' : (b.oficina || 'San Lucas');
  const ahora = new Date().toISOString();

  const inserted = await one(
    `INSERT INTO pasajes(boleto,nombres,apellidos,ci,telefono,edad,auto_id,tipo,origen,destino,
     asiento,ubicacion,hora_salida,fecha_salida,precio,vendedor,oficina,fecha_reg,estado,pago)
     VALUES ('TEMP',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
    [nombres, apellidos, ci, b.telefono || '', Number(b.edad) || 0, autoId, auto.tipo,
      b.origen || '', b.destino || '', asiento, b.ubicacion || '', b.horaSalida || '', fecha,
      Number(b.precio) || 60, vendedor, oficina, ahora, estado, pago]
  );
  const boleto = generarBoleto(inserted.id);
  await query('UPDATE pasajes SET boleto=$1 WHERE id=$2', [boleto, inserted.id]);
  const pasaje = await one('SELECT * FROM pasajes WHERE id=$1', [inserted.id]);

  if (esPublica) {
    await addActivity(`Reserva web: <strong>${nombres} ${apellidos}</strong> → ${b.destino || ''} (${boleto})`);
    await pushLog('INSERT', 'pasajes', `RESERVA PUBLICA: ${boleto} ${nombres} ${apellidos} → ${b.destino || ''}`);
  } else {
    await addActivity(`Nuevo pasaje: <strong>${nombres} ${apellidos}</strong> → ${b.destino || ''} (${boleto})`);
    await pushLog('INSERT', 'pasajes', `boleto=${boleto} dest=${b.destino || ''}`);
  }
  ok(res, { pasaje }, 201);
});

route('PUT', '/api/pasajes/:id', async (req, res, params) => {
  const pid = Number(params.id);
  const b = await readBody(req);
  const row = await one('SELECT * FROM pasajes WHERE id=$1', [pid]);
  if (!row) return fail(res, 'Pasaje no encontrado', 404);

  const autoId = Number(b.autoId ?? row.autoId);
  const fecha = b.fechaSalida ?? row.fechaSalida;
  const asiento = Number(b.asiento ?? row.asiento);
  if (await asientoOcupado(autoId, fecha, asiento, pid)) {
    return fail(res, 'Ese asiento ya está ocupado para la fecha seleccionada', 409);
  }
  const auto = await one('SELECT tipo FROM autos WHERE id=$1', [autoId]);
  const tipo = auto ? auto.tipo : row.tipo;

  await query(
    `UPDATE pasajes SET nombres=$1,apellidos=$2,ci=$3,telefono=$4,edad=$5,auto_id=$6,tipo=$7,origen=$8,destino=$9,
     asiento=$10,ubicacion=$11,hora_salida=$12,fecha_salida=$13,precio=$14 WHERE id=$15`,
    [b.nombres ?? row.nombres, b.apellidos ?? row.apellidos, b.ci ?? row.ci,
      b.telefono ?? row.telefono, Number(b.edad ?? row.edad) || 0, autoId, tipo,
      b.origen ?? row.origen, b.destino ?? row.destino, asiento, b.ubicacion ?? row.ubicacion,
      b.horaSalida ?? row.horaSalida, fecha, Number(b.precio ?? row.precio), pid]
  );
  const updated = await one('SELECT * FROM pasajes WHERE id=$1', [pid]);
  await addActivity(`Pasaje modificado: <strong>${updated.nombres} ${updated.apellidos}</strong> → ${updated.destino}`);
  await pushLog('UPDATE', 'pasajes', `ID=${pid}`);
  ok(res, { pasaje: updated });
});

route('DELETE', '/api/pasajes/:id', async (req, res, params) => {
  const row = await one('SELECT boleto FROM pasajes WHERE id=$1', [Number(params.id)]);
  await query('DELETE FROM pasajes WHERE id=$1', [Number(params.id)]);
  await pushLog('DELETE', 'pasajes', `ID=${params.id} boleto=${row ? row.boleto : '?'}`);
  ok(res);
});

route('PATCH', '/api/pasajes/:id/confirmar-pago', async (req, res, params) => {
  const pid = Number(params.id);
  const row = await one('SELECT boleto FROM pasajes WHERE id=$1', [pid]);
  if (!row) return fail(res, 'Pasaje no encontrado', 404);
  await query(`UPDATE pasajes SET estado='Confirmado', pago='Pagado' WHERE id=$1`, [pid]);
  await pushLog('UPDATE', 'pasajes', `Pago confirmado ID=${pid} boleto=${row.boleto}`);
  ok(res);
});

route('GET', '/api/pasajes/:id/boleto', async (req, res, params) => {
  const p = await one('SELECT * FROM pasajes WHERE id=$1', [Number(params.id)]);
  if (!p) return fail(res, 'Pasaje no encontrado', 404);
  const auto = await one('SELECT * FROM autos WHERE id=$1', [p.autoId]);
  ok(res, { pasaje: p, auto });
});

// ============================================================
// REPORTES / ANÁLISIS
// ============================================================
route('GET', '/api/reportes', async (req, res, params, query_) => {
  const { fecha = '', oficina = '', tipoAuto = '' } = query_;
  let sql = 'SELECT * FROM pasajes WHERE 1=1';
  const p = [];
  if (fecha) { p.push(fecha); sql += ` AND fecha_salida=$${p.length}`; }
  if (oficina) { p.push(oficina); sql += ` AND oficina=$${p.length}`; }
  if (tipoAuto) { p.push(tipoAuto); sql += ` AND tipo=$${p.length}`; }
  const rows = await many(sql, p);
  const total = rows.reduce((s, r) => s + Number(r.precio), 0);
  ok(res, { pasajes: rows, count: rows.length, total });
});

route('GET', '/api/analisis', async (req, res) => {
  const pasajes = await many('SELECT * FROM pasajes');
  const autos = await many('SELECT * FROM autos');
  const users = await many('SELECT * FROM users');
  const oficinasCount = (await one('SELECT COUNT(*)::int AS c FROM oficinas')).c;

  const today = hoy();
  const total = pasajes.length;
  const ingresos = pasajes.reduce((s, p) => s + Number(p.precio), 0);
  const hoyList = pasajes.filter((p) => p.fechaSalida === today);

  const agrupar = (campo) => {
    const d = {};
    for (const p of pasajes) { const k = p[campo] || '—'; d[k] = (d[k] || 0) + 1; }
    return d;
  };

  ok(res, {
    total,
    ingresos,
    hoy: hoyList.length,
    ingresosHoy: hoyList.reduce((s, p) => s + Number(p.precio), 0),
    promedio: total ? Math.round(ingresos / total) : 0,
    porDestino: agrupar('destino'),
    porTipo: agrupar('tipo'),
    porHorario: agrupar('horaSalida'),
    porOficina: agrupar('oficina'),
    autosDisponibles: autos.filter((a) => a.estado === 'Disponible').length,
    autosTotal: autos.length,
    usuariosActivos: users.filter((u) => u.activo).length,
    usuariosTotal: users.length,
    oficinasCount,
  });
});

route('GET', '/api/activity', async (req, res, params, query_) => {
  const limit = Number(query_.limit) || 6;
  ok(res, await many('SELECT * FROM activity ORDER BY id DESC LIMIT $1', [limit]));
});

// ============================================================
// PANEL DE BASE DE DATOS / LOG / EXPORTAR
// ============================================================
route('GET', '/api/dbinfo', async (req, res) => {
  const pasajesInfo = await one('SELECT COUNT(*)::int AS c, COALESCE(SUM(precio),0)::float AS s FROM pasajes');
  const usersCount = (await one('SELECT COUNT(*)::int AS c FROM users')).c;
  const autosCount = (await one('SELECT COUNT(*)::int AS c FROM autos')).c;
  const oficinasCount = (await one('SELECT COUNT(*)::int AS c FROM oficinas')).c;
  const activityCount = (await one('SELECT COUNT(*)::int AS c FROM activity')).c;
  const maxIdRow = await one('SELECT MAX(id) AS m FROM pasajes');
  const dbSize = await one("SELECT pg_size_pretty(pg_database_size(current_database())) AS size");
  ok(res, {
    pasajesCount: pasajesInfo.c,
    ingresosTotal: pasajesInfo.s,
    usersCount, autosCount, oficinasCount, activityCount,
    nextId: (maxIdRow.m || 1000) + 1,
    dbSizeKB: dbSize.size, // en Postgres mostramos el tamaño legible (ej. "8192 kB")
  });
});

route('GET', '/api/dblog', async (req, res) => {
  ok(res, await many('SELECT * FROM dblog ORDER BY id DESC'));
});

route('DELETE', '/api/dblog', async (req, res) => {
  await query('DELETE FROM dblog');
  ok(res);
});

route('GET', '/api/export/csv', async (req, res) => {
  const rows = await many('SELECT * FROM pasajes ORDER BY id');
  const headers = ['Boleto', 'Nombres', 'Apellidos', 'CI', 'Tipo', 'Origen', 'Destino', 'Asiento',
    'Ubicacion', 'HoraSalida', 'FechaSalida', 'Precio', 'Vendedor', 'Oficina'];
  const lines = [headers.join(',')];
  for (const p of rows) {
    const vals = [p.boleto, p.nombres, p.apellidos, p.ci, p.tipo, p.origen, p.destino,
      p.asiento, p.ubicacion, p.horaSalida, p.fechaSalida, p.precio, p.vendedor, p.oficina];
    lines.push(vals.map((v) => `"${v}"`).join(','));
  }
  await pushLog('EXPORT', 'pasajes', 'Exportación CSV de pasajes');
  const bodyCsv = lines.join('\n');
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename=pasajes_sanlucas.csv',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(bodyCsv);
});

route('GET', '/api/export/json', async (req, res) => {
  const data = {
    usuarios: (await many('SELECT * FROM users')).map(userPublic),
    autos: await many('SELECT * FROM autos'),
    oficinas: await many('SELECT * FROM oficinas'),
    pasajes: await many('SELECT * FROM pasajes'),
    exportadoEn: new Date().toISOString(),
  };
  await pushLog('EXPORT', 'sanlucas_db', 'Exportación completa de la base de datos (JSON)');
  ok(res, data);
});

// ============================================================
// SERVIR EL FRONTEND (solo se usa si corres todo junto en local;
// en producción el frontend vive aparte, en Vercel)
// ============================================================
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};
function serveStatic(req, res, pathname) {
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(FRONTEND_DIR, safePath === '/' ? 'index.html' : safePath);
  if (!filePath.startsWith(FRONTEND_DIR)) filePath = path.join(FRONTEND_DIR, 'index.html');
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(FRONTEND_DIR, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

// ============================================================
// SERVIDOR HTTP PRINCIPAL
// ============================================================
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;
    const queryObj = Object.fromEntries(url.searchParams.entries());

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      });
      return res.end();
    }

    // Endpoint simple para verificar que el backend está vivo
    // (útil para probar la URL de Render/Railway desde el navegador)
    if (pathname === '/api/health') return ok(res, { status: 'ok', time: new Date().toISOString() });

    if (pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = pathname.match(r.regex);
        if (!m) continue;
        const params = {};
        r.paramNames.forEach((name, i) => { params[name] = decodeURIComponent(m[i + 1]); });
        return await r.handler(req, res, params, queryObj);
      }
      return fail(res, 'Ruta de API no encontrada: ' + pathname, 404);
    }

    if (req.method === 'GET' && fs.existsSync(FRONTEND_DIR)) return serveStatic(req, res, pathname);
    return fail(res, 'Método no soportado', 405);
  } catch (err) {
    console.error('❌ Error en el servidor:', err);
    fail(res, 'Error interno del servidor', 500);
  }
});

initDatabase().then(() => {
  server.listen(PORT, () => {
    console.log('============================================================');
    console.log(' Sistema San Lucas — backend en marcha (Supabase/Postgres)');
    console.log(' Puerto: ' + PORT);
    console.log(' Prueba de vida: /api/health');
    console.log('============================================================');
  });
});
