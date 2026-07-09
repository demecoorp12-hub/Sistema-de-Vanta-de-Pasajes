// ==================================================================
// SISTEMA SAN LUCAS — FRONTEND (conectado a API REST + SQLite)
// ==================================================================
// Antes: todo se guardaba en localStorage.
// Ahora: todo se guarda en el backend (Flask + SQLite) vía fetch().
//
// Para apuntar este frontend a OTRO servidor (ej. desplegado en la nube,
// o si sirves este HTML por separado de un frontend en React/otro server),
// simplemente define window.API_BASE ANTES de este script, por ejemplo:
//   <script>window.API_BASE = "https://mi-servidor.com/api";</script>
// Si no se define, se usa el mismo origen donde se sirve esta página + /api
// (funciona automáticamente cuando Flask sirve frontend y backend juntos).
// ==================================================================
const API_BASE = window.API_BASE || (location.origin + '/api');

async function api(method, path, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(API_BASE + path, opts);
  } catch (e) {
    showToast('No se pudo conectar con el servidor API (' + API_BASE + ')', 'error');
    throw e;
  }
  let json = null;
  try { json = await res.json(); } catch (e) { json = null; }
  if (!res.ok || (json && json.ok === false)) {
    const msg = (json && json.error) || ('Error ' + res.status);
    showToast(msg, 'error');
    throw new Error(msg);
  }
  return json ? json.data : null;
}

// Cache en memoria de la última lista cargada de cada entidad (evita
// pedir el dato de nuevo al backend solo para abrir un modal de edición,
// igual que el sistema original consultaba su objeto DB en memoria).
const CACHE = { usuarios: [], autos: [], oficinas: [], pasajes: [] };

let currentUser = null;
let selectedSeat = null;
let lastBoletoId = null;

// ===========================
// AUTH
// ===========================
function setLogin(u, p) {
  document.getElementById('loginUser').value = u;
  document.getElementById('loginPass').value = p;
}

async function doLogin() {
  const u = document.getElementById('loginUser').value.trim();
  const p = document.getElementById('loginPass').value.trim();
  try {
    const data = await api('POST', '/login', { login: u, pass: p });
    currentUser = data.user;
    document.getElementById('loginError').style.display = 'none';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    document.getElementById('userAvatar').textContent = currentUser.nombres.charAt(0).toUpperCase();
    document.getElementById('userName').textContent = currentUser.nombres + ' ' + currentUser.apellidos;
    document.getElementById('userRol').textContent = ({ admin: 'Administrador', vendedor: 'Vendedor', consulta: 'Solo Consulta', conductor: 'Conductor' })[currentUser.rol] || currentUser.rol;
    if (currentUser.rol === 'admin') document.getElementById('analisisNav').style.display = 'block';
    showSection('dash');
    showToast('¡Bienvenido, ' + currentUser.nombres + '!', 'success');
  } catch (e) {
    document.getElementById('loginError').style.display = 'block';
  }
}

function doLogout() {
  currentUser = null;
  document.getElementById('app').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';
}

document.getElementById('loginUser').addEventListener('keypress', e => { if (e.key === 'Enter') document.getElementById('loginPass').focus(); });
document.getElementById('loginPass').addEventListener('keypress', e => { if (e.key === 'Enter') doLogin(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('.modal-overlay.show').forEach(m => m.classList.remove('show'));
});

// ===========================
// NAVIGATION
// ===========================
function showSection(sec) {
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const sectionMap = { dash: 'dashSection', usuarios: 'usuariosSection', autos: 'autosSection', oficinas: 'oficinasSection', pasajes: 'pasajesSection', consultas: 'consultasSection', reportes: 'reportesSection', analisis: 'analisisSection', rutas: 'rutasSection', dbreport: 'dbreportSection' };
  const s = document.getElementById(sectionMap[sec]);
  if (s) s.classList.add('active');
  if (sec === 'dash') { renderDash(); }
  if (sec === 'usuarios') { renderUsuarios(); }
  if (sec === 'autos') { renderAutos(); }
  if (sec === 'oficinas') { renderOficinas(); }
  if (sec === 'pasajes') { renderPasajes(); }
  if (sec === 'consultas') { renderNomina(); }
  if (sec === 'reportes') { populateReportFilters(); }
  if (sec === 'analisis') { renderAnalisis(); }
  if (sec === 'dbreport') { renderDBReport(); }
}

function focusSearch(id) { setTimeout(() => { const el = document.getElementById(id); if (el) el.focus(); }, 100); }

// ===========================
// DASHBOARD
// ===========================
async function renderDash() {
  const now = new Date();
  const today = now.toISOString().split('T')[0];
  document.getElementById('dashDate').textContent = now.toLocaleDateString('es-BO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const [autos, pasajes, actList] = await Promise.all([
    api('GET', '/autos'), api('GET', '/pasajes'), api('GET', '/activity?limit=6')
  ]);
  CACHE.autos = autos; CACHE.pasajes = pasajes;

  const todayP = pasajes.filter(p => p.fechaSalida === today);
  document.getElementById('totalBoletos').textContent = pasajes.length;
  document.getElementById('totalIngresos').textContent = pasajes.reduce((s, p) => s + p.precio, 0).toLocaleString();
  document.getElementById('totalAutos').textContent = autos.length;
  const reservas = pasajes.filter(p => p.estado === 'Reservado');
  document.getElementById('totalReservas').textContent = reservas.length;
  document.getElementById('boletosHoyBadge').textContent = '+' + todayP.length + ' hoy';
  document.getElementById('ingresosHoyBadge').textContent = 'Bs ' + todayP.reduce((s, p) => s + p.precio, 0) + ' hoy';
  if (document.getElementById('cpHoyCount')) document.getElementById('cpHoyCount').textContent = todayP.length;
  if (document.getElementById('cpClock')) document.getElementById('cpClock').textContent = now.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
  if (document.getElementById('cpAnalisisBtn')) document.getElementById('cpAnalisisBtn').style.display = (currentUser && currentUser.rol === 'admin') ? 'flex' : 'none';
  if (document.getElementById('fleetNoahCount')) document.getElementById('fleetNoahCount').textContent = autos.filter(a => a.tipo === 'Noah').length;
  if (document.getElementById('fleetOtroCount')) document.getElementById('fleetOtroCount').textContent = autos.filter(a => a.tipo !== 'Noah').length;

  if (reservas.length > 0) {
    document.getElementById('reservasStrip').style.display = 'block';
    document.getElementById('reservasList').innerHTML = reservas.slice(0, 5).map(r => `
      <div class="res-item">
        <span class="res-boleto">${r.boleto}</span>
        <span class="res-name">${r.nombres} ${r.apellidos}</span>
        <span class="res-dest">→ ${r.destino}</span>
        <span class="res-monto">Bs ${r.precio}</span>
        <span class="reserva-badge badge-pendiente">⏳ Pago Pendiente</span>
        <button class="btn btn-xs btn-primary" onclick="confirmarPago(${r.id})" style="margin-left:6px"><i class="fas fa-check"></i> Confirmar</button>
      </div>`).join('');
  } else { document.getElementById('reservasStrip').style.display = 'none'; }

  const actEl = document.getElementById('dashActivity');
  actEl.innerHTML = (actList || []).map(a => `<div class="act-item"><div class="act-dot" style="background:var(--verde2)"></div><div class="act-text">${a.texto}</div></div>`).join('') || '<div class="no-data" style="padding:16px 0"><i class="fas fa-clock"></i><p>Sin actividad reciente</p></div>';

  const destinos = {};
  pasajes.filter(p => p.fechaSalida === today).forEach(p => { destinos[p.destino] = (destinos[p.destino] || 0) + 1; });
  const destEl = document.getElementById('dashBarChart');
  const maxD = Math.max(...Object.values(destinos), 1);
  destEl.innerHTML = Object.entries(destinos).map(([d, v]) => `
    <div class="bar-item">
      <div class="bar-label">${d}</div>
      <div class="bar-track"><div class="bar-fill green" style="width:${Math.max(8, (v / maxD) * 100)}%">${v}</div></div>
    </div>`).join('') || '<p style="color:var(--gris3);font-size:13px;padding:8px 0">Sin ventas hoy</p>';
}

// ===========================
// USUARIOS
// ===========================
async function renderUsuarios() {
  const list = await api('GET', '/usuarios');
  CACHE.usuarios = list;
  const roleLabels = { admin: '👑 Administrador', vendedor: '🎫 Vendedor', consulta: '🔍 Solo Consulta', conductor: '🚗 Conductor' };
  const roleBadge = { admin: 'badge-red', vendedor: 'badge-green', consulta: 'badge-blue', conductor: 'badge-yellow' };
  document.getElementById('tableUsuarios').innerHTML = list.map(u => `
    <tr>
      <td>${u.id}</td>
      <td class="td-bold">${u.login}</td>
      <td>${u.nombres}</td>
      <td>${u.apellidos}</td>
      <td><span class="badge ${roleBadge[u.rol] || 'badge-gray'}">${roleLabels[u.rol] || u.rol}</span></td>
      <td>${u.oficina || '—'}</td>
      <td>${u.tel || '—'}</td>
      <td>${u.email || '—'}</td>
      <td><span class="badge ${u.activo ? 'badge-green' : 'badge-red'}">${u.activo ? '✅ Activo' : '❌ Inactivo'}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn-warning btn-xs" onclick="editUsuario(${u.id})"><i class="fas fa-edit"></i></button>
        ${u.id !== currentUser?.id ? `<button class="btn btn-danger btn-xs" onclick="deleteUsuario(${u.id})"><i class="fas fa-trash"></i></button>` : ''}
        <button class="btn btn-secondary btn-xs" onclick="toggleUsuario(${u.id})">${u.activo ? '<i class="fas fa-ban"></i>' : '<i class="fas fa-check"></i>'}</button>
      </td>
    </tr>`).join('');
}

async function saveUsuario() {
  const login = document.getElementById('u_login').value.trim();
  const pass = document.getElementById('u_pass').value.trim();
  const nombres = document.getElementById('u_nombres').value.trim();
  const apellidos = document.getElementById('u_apellidos').value.trim();
  const rol = document.getElementById('u_rol').value;
  const oficina = document.getElementById('u_oficina').value;
  const tel = document.getElementById('u_telefono').value.trim();
  const email = document.getElementById('u_email').value.trim();
  const editId = document.getElementById('u_edit_id').value;
  if (!login || !nombres) { showToast('Login y nombre son requeridos', 'error'); return; }
  if (!editId && (!pass || pass.length < 6)) { showToast('Contraseña mínimo 6 caracteres', 'error'); return; }
  try {
    const body = { login, nombres, apellidos, rol, oficina, tel, email };
    if (pass) body.pass = pass;
    if (editId) {
      await api('PUT', '/usuarios/' + editId, body);
      showToast('Usuario actualizado correctamente', 'success');
    } else {
      await api('POST', '/usuarios', body);
      showToast('Usuario creado exitosamente', 'success');
    }
    closeModal('modalUsuario');
    renderUsuarios();
  } catch (e) { /* error ya mostrado por api() */ }
}

function editUsuario(id) {
  const u = CACHE.usuarios.find(x => x.id === id); if (!u) return;
  document.getElementById('usuarioModalTitle').innerHTML = '<i class="fas fa-edit"></i> Editar Usuario';
  document.getElementById('u_login').value = u.login;
  document.getElementById('u_pass').value = '';
  document.getElementById('u_nombres').value = u.nombres;
  document.getElementById('u_apellidos').value = u.apellidos;
  document.getElementById('u_rol').value = u.rol;
  document.getElementById('u_oficina').value = u.oficina;
  document.getElementById('u_telefono').value = u.tel;
  document.getElementById('u_email').value = u.email;
  document.getElementById('u_edit_id').value = id;
  openModal('modalUsuario');
}

async function deleteUsuario(id) {
  if (!confirm('¿Eliminar este usuario?')) return;
  await api('DELETE', '/usuarios/' + id);
  renderUsuarios(); showToast('Usuario eliminado', 'warning');
}

async function toggleUsuario(id) {
  const data = await api('PATCH', '/usuarios/' + id + '/toggle');
  renderUsuarios();
  showToast(data.activo ? 'Usuario activado' : 'Usuario desactivado', data.activo ? 'success' : 'warning');
}

// ===========================
// AUTOS
// ===========================
function autoSetAsientos(tipo) {
  const n = { 'Noah': 7, 'Minivan': 10, 'Ipsum': 7 };
  document.getElementById('a_asientos').value = n[tipo] || 7;
}

async function renderAutos() {
  const list = await api('GET', '/autos');
  CACHE.autos = list;
  const stBadge = { 'Disponible': 'badge-green', 'En ruta': 'badge-yellow', 'Mantenimiento': 'badge-orange', 'Fuera de servicio': 'badge-red' };
  const typeEmoji = { 'Noah': '🚐', 'Minivan': '🚌', 'Ipsum': '🚗' };
  document.getElementById('tableAutos').innerHTML = list.map(a => `
    <tr>
      <td>${a.id}</td>
      <td class="td-bold">${a.placa}</td>
      <td><span class="badge badge-blue">${typeEmoji[a.tipo] || '🚗'} ${a.tipo}</span></td>
      <td>${a.conductor}</td>
      <td style="text-align:center;font-weight:700;">${a.asientos}</td>
      <td>${a.ruta}</td>
      <td>${a.terminal}</td>
      <td><span class="badge ${stBadge[a.estado] || 'badge-gray'}">${a.estado}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn-warning btn-xs" onclick="editAuto(${a.id})"><i class="fas fa-edit"></i></button>
        <button class="btn btn-danger btn-xs" onclick="deleteAuto(${a.id})"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('');
}

async function saveAuto() {
  const placa = document.getElementById('a_placa').value.trim();
  const tipo = document.getElementById('a_tipo').value;
  const conductor = document.getElementById('a_conductor').value.trim();
  const asientos = parseInt(document.getElementById('a_asientos').value) || 7;
  const ruta = document.getElementById('a_ruta').value;
  const terminal = document.getElementById('a_terminal').value;
  const color = document.getElementById('a_color').value.trim();
  const estado = document.getElementById('a_estado').value;
  const propietario = document.getElementById('a_propietario').value.trim();
  const editId = document.getElementById('a_edit_id').value;
  if (!placa) { showToast('La placa es requerida', 'error'); return; }
  try {
    const body = { placa, tipo, conductor, asientos, ruta, terminal, color, estado, propietario };
    if (editId) { await api('PUT', '/autos/' + editId, body); showToast('Auto actualizado', 'success'); }
    else { await api('POST', '/autos', body); showToast('Auto registrado', 'success'); }
    closeModal('modalAuto'); renderAutos();
  } catch (e) { }
}

function editAuto(id) {
  const a = CACHE.autos.find(x => x.id === id); if (!a) return;
  document.getElementById('autoModalTitle').innerHTML = '<i class="fas fa-edit"></i> Editar Auto';
  document.getElementById('a_placa').value = a.placa;
  document.getElementById('a_tipo').value = a.tipo;
  document.getElementById('a_conductor').value = a.conductor;
  document.getElementById('a_asientos').value = a.asientos;
  document.getElementById('a_ruta').value = a.ruta;
  document.getElementById('a_terminal').value = a.terminal;
  document.getElementById('a_color').value = a.color || '';
  document.getElementById('a_estado').value = a.estado;
  document.getElementById('a_propietario').value = a.propietario || '';
  document.getElementById('a_edit_id').value = id;
  openModal('modalAuto');
}

async function deleteAuto(id) {
  if (!confirm('¿Eliminar este auto del registro?')) return;
  await api('DELETE', '/autos/' + id);
  renderAutos(); showToast('Auto eliminado', 'warning');
}

// ===========================
// OFICINAS
// ===========================
async function renderOficinas() {
  const list = await api('GET', '/oficinas');
  CACHE.oficinas = list;
  document.getElementById('tableOficinas').innerHTML = list.map(o => `
    <tr>
      <td>${o.id}</td>
      <td class="td-bold">🏢 ${o.nombre}</td>
      <td>${o.ciudad}</td>
      <td>${o.admin || '—'}</td>
      <td>${o.dir || '—'}</td>
      <td>${o.tel || '—'}</td>
      <td>${o.email || '—'}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-warning btn-xs" onclick="editOficina(${o.id})"><i class="fas fa-edit"></i></button>
        <button class="btn btn-danger btn-xs" onclick="deleteOficina(${o.id})"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('');
}

async function saveOficina() {
  const nombre = document.getElementById('o_nombre').value.trim();
  const ciudad = document.getElementById('o_ciudad').value.trim();
  const admin = document.getElementById('o_admin').value.trim();
  const tel = document.getElementById('o_telefono').value.trim();
  const dir = document.getElementById('o_direccion').value.trim();
  const email = document.getElementById('o_email').value.trim();
  const editId = document.getElementById('o_edit_id').value;
  if (!nombre || !ciudad) { showToast('Nombre y ciudad son requeridos', 'error'); return; }
  try {
    const body = { nombre, ciudad, admin, tel, dir, email };
    if (editId) { await api('PUT', '/oficinas/' + editId, body); showToast('Oficina actualizada', 'success'); }
    else { await api('POST', '/oficinas', body); showToast('Oficina registrada', 'success'); }
    closeModal('modalOficina'); renderOficinas();
  } catch (e) { }
}

function editOficina(id) {
  const o = CACHE.oficinas.find(x => x.id === id); if (!o) return;
  document.getElementById('o_nombre').value = o.nombre;
  document.getElementById('o_ciudad').value = o.ciudad;
  document.getElementById('o_admin').value = o.admin || '';
  document.getElementById('o_telefono').value = o.tel || '';
  document.getElementById('o_direccion').value = o.dir || '';
  document.getElementById('o_email').value = o.email || '';
  document.getElementById('o_edit_id').value = id;
  openModal('modalOficina');
}

async function deleteOficina(id) {
  if (!confirm('¿Eliminar esta oficina?')) return;
  await api('DELETE', '/oficinas/' + id);
  renderOficinas(); showToast('Oficina eliminada', 'warning');
}

// ===========================
// PASAJES
// ===========================
async function renderPasajes() {
  const list = await api('GET', '/pasajes');
  CACHE.pasajes = list;
  const typeEmoji = { 'Noah': '🚐', 'Minivan': '🚌', 'Ipsum': '🚗' };
  document.getElementById('tablePasajes').innerHTML = list.map(p => `
    <tr>
      <td class="td-bold" style="color:var(--verde2)">${p.boleto}${p.estado === 'Reservado' ? '<br><span class="badge badge-yellow" style="font-size:9px">⏳ Reservado</span>' : ''}</td>
      <td>${p.nombres} ${p.apellidos}</td>
      <td>${p.ci}</td>
      <td><span class="badge badge-blue">${typeEmoji[p.tipo] || '🚗'} ${p.tipo}</span></td>
      <td>${p.origen}</td>
      <td><strong>${p.destino}</strong></td>
      <td style="text-align:center"><span class="badge badge-green">${p.asiento}</span> <small style="color:var(--gris3)">${p.ubicacion}</small></td>
      <td>${p.horaSalida}</td>
      <td>${p.fechaSalida}</td>
      <td style="color:var(--verde);font-weight:700">Bs ${p.precio}${p.pago === 'Pendiente' ? '<br><span style="color:var(--naranja);font-size:10px">⚠️ Pago pendiente</span>' : ''}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-blue btn-xs" onclick="verBoleto(${p.id})"><i class="fas fa-ticket-alt"></i></button>
        <button class="btn btn-warning btn-xs" onclick="editPasaje(${p.id})"><i class="fas fa-edit"></i></button>
        ${p.estado === 'Reservado' ? `<button class="btn btn-primary btn-xs" onclick="confirmarPago(${p.id})" title="Confirmar pago"><i class="fas fa-check"></i></button>` : ''}
        <button class="btn btn-danger btn-xs" onclick="deletePasaje(${p.id})"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('');
  document.getElementById('pasajeCount').textContent = list.length + ' pasajes (' + list.filter(p => p.estado === 'Reservado').length + ' reservas)';
  const destinos = [...new Set(list.map(p => p.destino))];
  const sel = document.getElementById('filterDestino');
  const curr = sel.value;
  sel.innerHTML = '<option value="">Todos los destinos</option>' + destinos.map(d => `<option ${d === curr ? 'selected' : ''}>${d}</option>`).join('');
}

function filterPasajes() {
  const dest = document.getElementById('filterDestino').value;
  const rows = document.querySelectorAll('#tablePasajes tr');
  rows.forEach(r => {
    if (!dest) { r.style.display = ''; return; }
    const destCell = r.cells[5];
    r.style.display = (destCell && destCell.textContent.trim() === dest) ? '' : 'none';
  });
}

async function abrirVentaPasaje() {
  document.getElementById('p_edit_id').value = '';
  document.getElementById('p_nombres').value = '';
  document.getElementById('p_apellidos').value = '';
  document.getElementById('p_ci').value = '';
  document.getElementById('p_telefono').value = '';
  document.getElementById('p_edad').value = '';
  document.getElementById('p_precio').value = 60;
  document.getElementById('p_fecha').value = new Date().toISOString().split('T')[0];
  document.getElementById('p_tipo').value = '';
  document.getElementById('p_origen').value = '';
  document.getElementById('p_destino').value = '';
  document.getElementById('p_hora').value = '';
  document.getElementById('p_asiento').value = '';
  document.getElementById('p_ubicacion').value = '';
  document.getElementById('selectedSeatInfo').style.display = 'none';
  selectedSeat = null;
  const autos = await api('GET', '/autos');
  CACHE.autos = autos;
  const autoSel = document.getElementById('p_auto');
  autoSel.innerHTML = '<option value="">-- Seleccione un auto --</option>' + autos.filter(a => a.estado === 'Disponible' || a.estado === 'En ruta').map(a => `<option value="${a.id}">[${a.tipo}] ${a.placa} — ${a.ruta} (${a.conductor})</option>`).join('');
  document.getElementById('seatContainer').innerHTML = '<div class="no-data" style="padding:30px 0;"><i class="fas fa-car" style="font-size:36px"></i><p>Seleccione un auto para ver los asientos</p></div>';
  openModal('modalPasaje');
}

function cargarDatosAuto() {
  const autoId = parseInt(document.getElementById('p_auto').value);
  const auto = CACHE.autos.find(a => a.id === autoId);
  if (!auto) { return; }
  document.getElementById('p_tipo').value = auto.tipo;
  const ruta = auto.ruta.split('→');
  document.getElementById('p_origen').value = (ruta[0] || '').trim();
  document.getElementById('p_destino').value = (ruta[1] || '').trim();
  document.getElementById('p_hora').value = '10:00';
  selectedSeat = null;
  document.getElementById('p_asiento').value = '';
  document.getElementById('p_ubicacion').value = '';
  document.getElementById('selectedSeatInfo').style.display = 'none';
  renderSeats(auto);
}

async function renderSeats(auto) {
  const fecha = document.getElementById('p_fecha').value;
  const editId = parseInt(document.getElementById('p_edit_id').value) || 0;
  let qs = `autoId=${auto.id}&fecha=${fecha}`;
  if (editId) qs += `&excludeId=${editId}`;
  const ocupados = await api('GET', '/pasajes/asientos-ocupados?' + qs);

  let html = '<div class="seat-legend"><div class="seat-leg"><div class="seat-leg-box sl-libre"></div>Libre</div><div class="seat-leg"><div class="seat-leg-box sl-ocupado"></div>Ocupado</div><div class="seat-leg"><div class="seat-leg-box sl-chofer"></div>Chofer</div><div class="seat-leg"><div class="seat-leg-box sl-sel"></div>Seleccionado</div></div>';
  html += '<div class="seats-container">';
  if (auto.tipo === 'Noah' || auto.tipo === 'Ipsum') {
    html += seatRow(['chofer', 1], ['Adelante']);
    html += seatRow([2, 3, 4], ['Medio'], ocupados);
    html += seatRow([5, 6, 7], ['Atrás'], ocupados);
  } else {
    html += seatRow(['chofer', 1], ['Adelante']);
    html += seatRow([2, 3, 4, 5], ['Medio'], ocupados);
    html += seatRow([6, 7, 8], ['Medio'], ocupados);
    html += seatRow([9, 10], ['Atrás'], ocupados);
  }
  html += '</div>';
  document.getElementById('seatContainer').innerHTML = html;
}

function seatRow(seats, labels, ocupados) {
  let html = '<div class="seat-row">';
  seats.forEach(s => {
    if (s === 'chofer') {
      html += `<button class="seat-btn seat-chofer" disabled title="Chofer">🚗</button>`;
    } else if (ocupados && ocupados.includes(s)) {
      html += `<button class="seat-btn seat-ocupado" disabled title="Ocupado">${s}</button>`;
    } else {
      html += `<button class="seat-btn seat-libre" onclick="selectSeat(${s},this)" title="Asiento ${s}">${s}</button>`;
    }
  });
  html += '</div>';
  return html;
}

function selectSeat(num, btn) {
  document.querySelectorAll('.seat-btn.seat-selected').forEach(b => { b.classList.remove('seat-selected'); b.classList.add('seat-libre'); });
  btn.classList.remove('seat-libre');
  btn.classList.add('seat-selected');
  selectedSeat = num;
  let ubic = 'Pasillo';
  if (num === 1 || num === 5 || num === 9) ubic = 'Ventana';
  if (num === 2 || num === 6 || num === 10) ubic = 'Ventana';
  if (num === 4 || num === 7) ubic = 'Ventana';
  document.getElementById('p_asiento').value = num;
  document.getElementById('p_ubicacion').value = ubic;
  document.getElementById('selectedSeatNum').textContent = num;
  document.getElementById('selectedSeatUbic').textContent = ubic;
  document.getElementById('selectedSeatInfo').style.display = 'block';
}

async function savePasaje() {
  const nombres = document.getElementById('p_nombres').value.trim();
  const apellidos = document.getElementById('p_apellidos').value.trim();
  const ci = document.getElementById('p_ci').value.trim();
  const telefono = document.getElementById('p_telefono').value.trim();
  const edad = parseInt(document.getElementById('p_edad').value) || 0;
  const autoId = parseInt(document.getElementById('p_auto').value);
  const precio = parseFloat(document.getElementById('p_precio').value) || 60;
  const fecha = document.getElementById('p_fecha').value;
  const hora = document.getElementById('p_hora').value;
  const editId = parseInt(document.getElementById('p_edit_id').value) || 0;
  if (!nombres || !apellidos || !ci) { showToast('Nombres, apellidos y CI son requeridos', 'error'); return; }
  if (!autoId) { showToast('Seleccione un auto', 'error'); return; }
  if (!selectedSeat && !editId) { showToast('Seleccione un asiento', 'error'); return; }
  const origen = document.getElementById('p_origen').value;
  const destino = document.getElementById('p_destino').value;
  const asiento = selectedSeat || parseInt(document.getElementById('p_asiento').value);
  const ubicacion = document.getElementById('p_ubicacion').value;

  const body = { nombres, apellidos, ci, telefono, edad, autoId, origen, destino, asiento, ubicacion, horaSalida: hora, fechaSalida: fecha, precio };
  try {
    let resultId;
    if (editId) {
      const data = await api('PUT', '/pasajes/' + editId, body);
      resultId = editId;
      showToast('Pasaje actualizado correctamente', 'success');
    } else {
      body.vendedor = currentUser?.login || 'sistema';
      body.oficina = currentUser?.oficina || 'San Lucas';
      const data = await api('POST', '/pasajes', body);
      resultId = data.pasaje.id;
      showToast('✅ Pasaje registrado — Boleto: ' + data.pasaje.boleto, 'success');
    }
    lastBoletoId = resultId;
    closeModal('modalPasaje');
    renderPasajes();
    setTimeout(() => verBoleto(lastBoletoId), 300);
  } catch (e) { /* error ya mostrado */ }
}

async function editPasaje(id) {
  const p = CACHE.pasajes.find(x => x.id === id); if (!p) return;
  const autos = await api('GET', '/autos');
  CACHE.autos = autos;
  const autoSel = document.getElementById('p_auto');
  autoSel.innerHTML = '<option value="">-- Seleccione un auto --</option>' + autos.map(a => `<option value="${a.id}" ${a.id === p.autoId ? 'selected' : ''}>[${a.tipo}] ${a.placa} — ${a.ruta} (${a.conductor})</option>`).join('');
  document.getElementById('p_edit_id').value = p.id;
  document.getElementById('p_nombres').value = p.nombres;
  document.getElementById('p_apellidos').value = p.apellidos;
  document.getElementById('p_ci').value = p.ci;
  document.getElementById('p_telefono').value = p.telefono || '';
  document.getElementById('p_edad').value = p.edad || '';
  document.getElementById('p_precio').value = p.precio;
  document.getElementById('p_fecha').value = p.fechaSalida;
  document.getElementById('p_tipo').value = p.tipo;
  document.getElementById('p_origen').value = p.origen;
  document.getElementById('p_destino').value = p.destino;
  document.getElementById('p_hora').value = p.horaSalida;
  document.getElementById('p_asiento').value = p.asiento;
  document.getElementById('p_ubicacion').value = p.ubicacion;
  selectedSeat = p.asiento;
  document.getElementById('selectedSeatNum').textContent = p.asiento;
  document.getElementById('selectedSeatUbic').textContent = p.ubicacion;
  document.getElementById('selectedSeatInfo').style.display = 'block';
  const auto = autos.find(a => a.id === p.autoId);
  if (auto) renderSeats(auto);
  openModal('modalPasaje');
}

async function deletePasaje(id) {
  if (!confirm('¿Eliminar este pasaje?')) return;
  await api('DELETE', '/pasajes/' + id);
  renderPasajes(); showToast('Pasaje eliminado', 'warning');
}

// ===========================
// BOLETO
// ===========================
async function verBoleto(id) {
  const data = await api('GET', '/pasajes/' + id + '/boleto');
  const html = generarHTMLBoleto(data.pasaje, data.auto, data.pasaje.estado === 'Reservado');
  document.getElementById('boletoContent').innerHTML = html;
  openModal('modalBoleto');
}

function nuevoPasaje() { closeModal('modalBoleto'); setTimeout(abrirVentaPasaje, 200); }

// ===========================
// CONSULTAS
// ===========================
async function renderNomina() {
  const list = await api('GET', '/pasajes');
  document.getElementById('tableNomina').innerHTML = list.map(p => `
    <tr>
      <td class="td-bold" style="color:var(--verde2)">${p.boleto}</td>
      <td>${p.nombres} ${p.apellidos}</td>
      <td>${p.ci}</td>
      <td><strong>${p.destino}</strong></td>
      <td>${p.tipo}</td>
      <td style="text-align:center">${p.asiento} · ${p.ubicacion}</td>
      <td style="color:var(--verde);font-weight:700">Bs ${p.precio}</td>
      <td>${p.fechaSalida}</td>
    </tr>`).join('');
}

async function buscarConsulta() {
  const tipo = document.getElementById('consultaTipo').value;
  const q = document.getElementById('consultaQuery').value.trim();
  const fecha = document.getElementById('consultaFecha').value;
  const params = new URLSearchParams();
  if (q) { params.set('q', q); params.set('qtype', tipo); }
  if (fecha) params.set('fecha', fecha);
  const results = await api('GET', '/pasajes?' + params.toString());
  document.getElementById('consultaResultados').style.display = 'block';
  document.getElementById('consultaCount').textContent = results.length + ' resultado(s)';
  const typeEmoji = { 'Noah': '🚐', 'Minivan': '🚌', 'Ipsum': '🚗' };
  document.getElementById('tableConsultas').innerHTML = results.map(p => `
    <tr>
      <td class="td-bold" style="color:var(--verde2)">${p.boleto}</td>
      <td>${p.nombres}</td>
      <td>${p.apellidos}</td>
      <td>${p.ci}</td>
      <td><span class="badge badge-blue">${typeEmoji[p.tipo] || '🚗'} ${p.tipo}</span></td>
      <td>${p.origen}</td>
      <td><strong>${p.destino}</strong></td>
      <td>${p.asiento} · ${p.ubicacion}</td>
      <td>${p.horaSalida}</td>
      <td>${p.fechaSalida}</td>
      <td style="color:var(--verde);font-weight:700">Bs ${p.precio}</td>
      <td><button class="btn btn-blue btn-xs" onclick="verBoleto(${p.id})"><i class="fas fa-ticket-alt"></i> Ver</button></td>
    </tr>`).join('');
  if (!results.length) document.getElementById('tableConsultas').innerHTML = '<tr><td colspan="12" class="no-data"><i class="fas fa-search"></i><p>No se encontraron resultados</p></td></tr>';
}

function limpiarConsulta() {
  document.getElementById('consultaQuery').value = '';
  document.getElementById('consultaFecha').value = '';
  document.getElementById('consultaResultados').style.display = 'none';
}

// ===========================
// REPORTES
// ===========================
async function populateReportFilters() {
  const oficinas = await api('GET', '/oficinas');
  const sel = document.getElementById('rptOficina');
  sel.innerHTML = '<option value="">Todas</option>' + oficinas.map(o => `<option>${o.ciudad}</option>`).join('');
  document.getElementById('rptFecha').value = new Date().toISOString().split('T')[0];
}

async function generarReporte() {
  const fecha = document.getElementById('rptFecha').value;
  const oficina = document.getElementById('rptOficina').value;
  const tipoAuto = document.getElementById('rptTipoAuto').value;
  const params = new URLSearchParams();
  if (fecha) params.set('fecha', fecha);
  if (oficina) params.set('oficina', oficina);
  if (tipoAuto) params.set('tipoAuto', tipoAuto);
  const rep = await api('GET', '/reportes?' + params.toString());
  const data = rep.pasajes, total = rep.total;
  const fechaStr = fecha ? fecha : 'Todas las fechas';
  document.getElementById('reportContent').innerHTML = `
  <div style="text-align:center;margin-bottom:20px;padding-bottom:16px;border-bottom:3px solid var(--verde);">
    <div style="font-size:40px;margin-bottom:8px;">🚐</div>
    <h3 style="font-family:'Oswald',sans-serif;font-size:20px;font-weight:700;color:var(--verde3)">SINDICATO MIXTO DE TRANSPORTISTAS INTERPROVINCIALES E INTERDEPARTAMENTALES "SAN LUCAS"</h3>
    <p style="color:var(--gris3);font-size:13px;margin-top:6px;">📋 Lista de Reporte del Día · Fecha: <strong>${fechaStr}</strong> · Generado: ${new Date().toLocaleString('es-BO')}</p>
    <p style="color:var(--gris3);font-size:12px;">Registros: <strong>${data.length}</strong> · Total: <strong style="color:var(--verde)">Bs ${total.toLocaleString()}</strong></p>
  </div>
  <div class="table-container" style="margin-bottom:16px;box-shadow:none;">
    <table>
      <thead><tr><th>Boleto</th><th>Pasajero</th><th>CI</th><th>Auto</th><th>Origen</th><th>Destino</th><th>Asiento</th><th>Ubicación</th><th>Hora</th><th>Fecha</th><th>Precio</th></tr></thead>
      <tbody>
        ${data.map(p => `<tr>
          <td class="td-bold" style="color:var(--verde2)">${p.boleto}</td>
          <td>${p.nombres} ${p.apellidos}</td>
          <td>${p.ci}</td>
          <td>${p.tipo}</td>
          <td>${p.origen}</td>
          <td><strong>${p.destino}</strong></td>
          <td style="text-align:center">${p.asiento}</td>
          <td>${p.ubicacion}</td>
          <td>${p.horaSalida}</td>
          <td>${p.fechaSalida}</td>
          <td style="color:var(--verde);font-weight:700">Bs ${p.precio}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>
  <div style="display:flex;align-items:center;justify-content:flex-end;gap:20px;padding:14px 18px;background:linear-gradient(135deg,rgba(26,122,60,0.08),rgba(26,122,60,0.15));border-radius:12px;border:2px solid var(--verde);">
    <div style="font-family:'Oswald',sans-serif;font-size:15px;color:var(--gris3)">Total de boletos: <strong style="color:var(--gris4)">${data.length}</strong></div>
    <div style="font-family:'Oswald',sans-serif;font-size:22px;font-weight:700;color:var(--verde3)">TOTAL INGRESOS: Bs ${total.toLocaleString()}.-</div>
  </div>`;
}

// ===========================
// ANÁLISIS
// ===========================
async function renderAnalisis() {
  const a = await api('GET', '/analisis');
  document.getElementById('analisisStats').innerHTML = `
  <div class="stat-card stat-green"><div class="stat-top"><div class="stat-icon green"><i class="fas fa-ticket-alt"></i></div></div><div class="stat-num">${a.total}</div><div class="stat-label">Pasajes Totales</div></div>
  <div class="stat-card stat-yellow"><div class="stat-top"><div class="stat-icon yellow"><i class="fas fa-dollar-sign"></i></div></div><div class="stat-num">${a.ingresos.toLocaleString()}</div><div class="stat-label">Ingresos Bs</div></div>
  <div class="stat-card stat-blue"><div class="stat-top"><div class="stat-icon blue"><i class="fas fa-calendar-day"></i></div></div><div class="stat-num">${a.hoy}</div><div class="stat-label">Pasajes Hoy</div></div>
  <div class="stat-card stat-red"><div class="stat-top"><div class="stat-icon red"><i class="fas fa-chart-line"></i></div></div><div class="stat-num">${a.promedio}</div><div class="stat-label">Precio Promedio Bs</div></div>`;

  renderBarChart('analisisBarDestino', a.porDestino, 'green');
  renderBarChart('analisisBarAuto', a.porTipo, 'blue');
  renderBarChart('analisisBarHorario', a.porHorario, 'yellow');
  renderBarChart('analisisBarOficina', a.porOficina, 'red');

  const destPop = Object.entries(a.porDestino).sort((x, y) => y[1] - x[1])[0]?.[0] || '—';
  const tipoPop = Object.entries(a.porTipo).sort((x, y) => y[1] - x[1])[0]?.[0] || '—';
  const metricas = [
    ['Total pasajes vendidos', a.total, '100%', 'badge-green'],
    ['Pasajes hoy', a.hoy, a.total ? Math.round(a.hoy / a.total * 100) + '%' : '0%', 'badge-blue'],
    ['Ingresos totales', 'Bs ' + a.ingresos.toLocaleString(), '—', 'badge-yellow'],
    ['Ingresos hoy', 'Bs ' + a.ingresosHoy, '—', 'badge-blue'],
    ['Precio promedio', 'Bs ' + a.promedio, '—', 'badge-green'],
    ['Autos activos', a.autosDisponibles + '/' + a.autosTotal, Math.round(a.autosDisponibles / Math.max(a.autosTotal, 1) * 100) + '%', 'badge-green'],
    ['Usuarios del sistema', a.usuariosActivos + ' activos / ' + a.usuariosTotal + ' total', '—', 'badge-blue'],
    ['Destino más popular', destPop, '—', 'badge-yellow'],
    ['Tipo auto más usado', tipoPop, '—', 'badge-blue'],
    ['Oficinas registradas', a.oficinasCount, '—', 'badge-gray'],
  ];
  document.getElementById('tablaAnalisis').innerHTML = metricas.map(([m, v, pct, badge]) => `
    <tr><td style="font-weight:700">${m}</td><td>${v}</td><td>${pct}</td><td><span class="badge ${badge}">✓ Calculado</span></td></tr>`).join('');
}

function renderBarChart(containerId, data, colorClass) {
  const el = document.getElementById(containerId);
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...entries.map(e => e[1]), 1);
  el.innerHTML = entries.map(([k, v]) => `
    <div class="bar-item">
      <div class="bar-label">${k}</div>
      <div class="bar-track"><div class="bar-fill ${colorClass}" style="width:${Math.max(8, v / max * 100)}%">${v}</div></div>
    </div>`).join('') || '<p style="color:var(--gris3);font-size:13px">Sin datos</p>';
}

// ===========================
// EXPORTAR CSV
// ===========================
function exportarCSV() {
  const a = document.createElement('a'); a.href = API_BASE + '/export/csv'; a.click();
  showToast('CSV exportado correctamente', 'success');
}

// ===========================
// TABLE FILTER
// ===========================
function filterTable(tbodyId, q) {
  const tbody = document.getElementById(tbodyId);
  const rows = tbody.querySelectorAll('tr');
  q = q.toLowerCase();
  rows.forEach(r => { r.style.display = r.textContent.toLowerCase().includes(q) ? '' : 'none'; });
}

// ===========================
// MODAL HELPERS
// ===========================
function openModal(id, title) {
  const m = document.getElementById(id);
  m.classList.add('show');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('show');
}

document.querySelectorAll('.modal-overlay').forEach(m => {
  m.addEventListener('click', e => { if (e.target === m) m.classList.remove('show'); });
});

// ===========================
// TOAST
// ===========================
function showToast(msg, type = 'info') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  const t = document.createElement('div');
  t.className = 'toast toast-' + type;
  t.innerHTML = `<span class="toast-icon">${icons[type]}</span><span>${msg}</span>`;
  document.getElementById('toastContainer').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(30px)'; t.style.transition = 'all .3s'; setTimeout(() => t.remove(), 300); }, 3800);
}

// ===========================
// VENTA PÚBLICA
// ===========================
let pubSelectedSeat = null;
let pubSelectedAutoId = null;

function showPublicSale() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('app').style.display = 'none';
  document.getElementById('publicScreen').style.display = 'block';
  pubReset();
}

function showPublicAvail() {
  showPublicSale();
  pubNext(1, true);
}

function volverLogin() {
  document.getElementById('publicScreen').style.display = 'none';
  if (currentUser) {
    document.getElementById('app').style.display = 'flex';
    showSection('dash');
  } else {
    document.getElementById('loginScreen').style.display = 'flex';
  }
}

function copyPublicLink() {
  const txt = window.location.href.split('?')[0] + '?pub=1';
  navigator.clipboard ? navigator.clipboard.writeText(txt).then(() => showToast('Link de venta pública copiado', 'success')) : showToast('Abra la pantalla pública desde el botón "Venta Web"', 'info');
}

async function pubReset() {
  pubSelectedSeat = null; pubSelectedAutoId = null;
  ['pub_nombres', 'pub_apellidos', 'pub_ci', 'pub_tel'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  document.getElementById('pub_fecha').value = new Date().toISOString().split('T')[0];
  document.getElementById('pub_precio_show').value = '';
  document.getElementById('pub_ruta_info').style.display = 'none';
  document.getElementById('pub_seat_sel').style.display = 'none';
  document.getElementById('pub_seats').innerHTML = '';
  pubGotoStep(1);
  const autos = await api('GET', '/autos');
  CACHE.autos = autos;
  const sel = document.getElementById('pub_auto');
  sel.innerHTML = '<option value="">-- Seleccione ruta y auto --</option>' +
    autos.filter(a => a.estado === 'Disponible' || a.estado === 'En ruta').map(a => `<option value="${a.id}">[${a.tipo}] ${a.placa} · ${a.ruta} · Bs ${a.tipo === 'Minivan' ? 80 : 60}</option>`).join('');
}

function pubGotoStep(n) {
  [1, 2, 3, 4].forEach(i => {
    document.getElementById('pubPaso' + i).style.display = i === n ? 'block' : 'none';
    const s = document.getElementById('pstep' + i);
    s.className = 'pub-step' + (i < n ? ' done' : i === n ? ' active' : '');
  });
}

function pubNext(from, skipValidation) {
  if (from === 1 && !skipValidation) {
    const n = document.getElementById('pub_nombres').value.trim();
    const a = document.getElementById('pub_apellidos').value.trim();
    const c = document.getElementById('pub_ci').value.trim();
    if (!n || !a || !c) { alert('Por favor complete Nombres, Apellidos y CI'); return; }
  }
  if (from === 2) {
    if (!document.getElementById('pub_auto').value) { alert('Seleccione una ruta'); return; }
    if (!document.getElementById('pub_fecha').value) { alert('Seleccione fecha'); return; }
  }
  if (from === 3) {
    if (!pubSelectedSeat) { alert('Seleccione un asiento'); return; }
    const auto = CACHE.autos.find(a => a.id === pubSelectedAutoId);
    const precio = auto ? (auto.tipo === 'Minivan' ? 80 : 60) : 60;
    document.getElementById('pub_monto_qr').textContent = 'Bs ' + precio + '.-';
    const n = document.getElementById('pub_nombres').value.trim();
    const ap = document.getElementById('pub_apellidos').value.trim();
    const ci = document.getElementById('pub_ci').value.trim();
    const fecha = document.getElementById('pub_fecha').value;
    const ruta = auto ? auto.ruta : '?';
    document.getElementById('pub_resumen_pago').innerHTML = `
      <strong>Pasajero:</strong> ${n} ${ap} · CI: ${ci}<br>
      <strong>Ruta:</strong> ${ruta} · <strong>Fecha:</strong> ${fecha}<br>
      <strong>Asiento:</strong> ${pubSelectedSeat} · <strong>Auto:</strong> ${auto ? auto.placa : '?'}<br>
      <strong>Monto a pagar: Bs ${precio}.-</strong>`;
    const qrEl = document.getElementById('pub_qr_code');
    qrEl.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.width = 140; canvas.height = 140;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 140, 140);
    ctx.strokeStyle = '#062a14'; ctx.lineWidth = 2;
    [[6, 6], [106, 6], [6, 106]].forEach(([x, y]) => {
      ctx.strokeRect(x, y, 28, 28);
      ctx.fillStyle = '#062a14'; ctx.fillRect(x + 4, y + 4, 20, 20);
      ctx.fillStyle = '#fff'; ctx.fillRect(x + 8, y + 8, 12, 12);
      ctx.fillStyle = '#062a14'; ctx.fillRect(x + 11, y + 11, 6, 6);
    });
    ctx.fillStyle = '#062a14';
    const pts = [[40, 40], [50, 40], [60, 40], [40, 50], [60, 50], [40, 60], [50, 60], [70, 40], [80, 40], [90, 40], [100, 40], [70, 50], [90, 50], [100, 50], [70, 60], [80, 60], [40, 70], [50, 70], [60, 70], [80, 70], [90, 70], [40, 80], [60, 80], [80, 80], [100, 80], [50, 90], [60, 90], [70, 90], [90, 90], [100, 90], [40, 100], [50, 100], [70, 100], [80, 100], [90, 100], [100, 100]];
    pts.forEach(([x, y]) => ctx.fillRect(x, y, 8, 8));
    ctx.fillStyle = 'rgba(6,42,20,.08)'; ctx.fillRect(55, 55, 30, 30);
    ctx.fillStyle = '#062a14'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center';
    ctx.fillText('SAN', 70, 68); ctx.fillText('LUCAS', 70, 78);
    qrEl.appendChild(canvas);
  }
  pubGotoStep(from + 1);
}

function pubBack(from) { pubGotoStep(from - 1); }

function pubCargarAuto() {
  const autoId = parseInt(document.getElementById('pub_auto').value);
  const fecha = document.getElementById('pub_fecha').value;
  const auto = CACHE.autos.find(a => a.id === autoId);
  if (!auto) return;
  pubSelectedAutoId = autoId;
  const precio = auto.tipo === 'Minivan' ? 80 : 60;
  document.getElementById('pub_precio_show').value = 'Bs ' + precio;
  document.getElementById('pub_ruta_info').style.display = 'block';
  document.getElementById('pub_ruta_info').innerHTML = `🚐 <strong>${auto.tipo}</strong> · Placa: ${auto.placa} · Conductor: ${auto.conductor}<br>📍 Ruta: <strong>${auto.ruta}</strong> · Terminal: ${auto.terminal}`;
  if (fecha) pubRenderSeats(auto, fecha);
}

async function pubRenderSeats(auto, fecha) {
  const ocupados = await api('GET', `/pasajes/asientos-ocupados?autoId=${auto.id}&fecha=${fecha}`);
  document.getElementById('pub_auto_info').innerHTML = `🚐 ${auto.tipo} · Placa: ${auto.placa} · ${auto.ruta} · ${fecha} · Asientos: ${auto.asientos}`;
  let html = '';
  const renderRow = (seats) => {
    let r = '<div class="pub-seat-row">';
    seats.forEach(s => {
      if (s === 'chofer') r += `<button class="pub-seat-btn pub-seat-chofer" disabled>🚗</button>`;
      else if (ocupados.includes(s)) r += `<button class="pub-seat-btn pub-seat-ocup" disabled>${s}</button>`;
      else r += `<button class="pub-seat-btn pub-seat-libre" onclick="pubSelectSeat(${s},this)">${s}</button>`;
    });
    return r + '</div>';
  };
  if (auto.tipo === 'Noah' || auto.tipo === 'Ipsum') {
    html += renderRow(['chofer', 1]);
    html += renderRow([2, 3, 4]);
    html += renderRow([5, 6, 7]);
  } else {
    html += renderRow(['chofer', 1]);
    html += renderRow([2, 3, 4, 5]);
    html += renderRow([6, 7, 8]);
    html += renderRow([9, 10]);
  }
  document.getElementById('pub_seats').innerHTML = html;
  pubSelectedSeat = null;
  document.getElementById('pub_seat_sel').style.display = 'none';
}

function pubSelectSeat(num, btn) {
  document.querySelectorAll('.pub-seat-btn.pub-seat-sel').forEach(b => { b.classList.remove('pub-seat-sel'); b.classList.add('pub-seat-libre'); });
  btn.classList.remove('pub-seat-libre'); btn.classList.add('pub-seat-sel');
  pubSelectedSeat = num;
  let ubic = 'Pasillo';
  if ([1, 2, 5, 6, 9, 10, 4, 7].includes(num)) ubic = 'Ventana';
  document.getElementById('pub_seat_num').textContent = num;
  document.getElementById('pub_seat_ubic').textContent = ubic;
  document.getElementById('pub_seat_sel').style.display = 'block';
}

async function confirmarReserva() {
  const nombres = document.getElementById('pub_nombres').value.trim();
  const apellidos = document.getElementById('pub_apellidos').value.trim();
  const ci = document.getElementById('pub_ci').value.trim();
  const telefono = document.getElementById('pub_tel').value.trim();
  const autoId = pubSelectedAutoId;
  const fecha = document.getElementById('pub_fecha').value;
  if (!nombres || !apellidos || !ci || !autoId || !pubSelectedSeat) { showToast('Datos incompletos', 'error'); return; }
  const auto = CACHE.autos.find(a => a.id === autoId);
  const ruta = auto ? auto.ruta.split('→') : ['?', '?'];
  const origen = (ruta[0] || '').trim();
  const destino = (ruta[1] || '').trim();
  const precio = auto && auto.tipo === 'Minivan' ? 80 : 60;
  let ubic = 'Pasillo';
  if ([1, 2, 5, 6, 9, 10, 4, 7].includes(pubSelectedSeat)) ubic = 'Ventana';
  const body = {
    nombres, apellidos, ci, telefono, edad: 0, autoId, origen, destino,
    asiento: pubSelectedSeat, ubicacion: ubic, horaSalida: '10:00', fechaSalida: fecha,
    precio, esPublica: true
  };
  try {
    const data = await api('POST', '/pasajes', body);
    closeModal('modalBoletoPublico');
    const html = generarHTMLBoleto(data.pasaje, auto, true);
    document.getElementById('boletoPublicoContent').innerHTML = html;
    document.getElementById('modalBoletoPublico').classList.add('show');
    showToast('✅ Reserva confirmada — ' + data.pasaje.boleto, 'success');
  } catch (e) { /* error ya mostrado */ }
}

async function confirmarPago(id) {
  await api('PATCH', '/pasajes/' + id + '/confirmar-pago');
  showToast('✅ Pago confirmado', 'success');
  renderDash();
}

// ===========================
// DB REPORT
// ===========================
async function renderDBReport() {
  const [info, log] = await Promise.all([api('GET', '/dbinfo'), api('GET', '/dblog')]);
  document.getElementById('dbSizeVal').textContent = info.dbSizeKB + ' KB';
  document.getElementById('db_pasajes_count').textContent = info.pasajesCount;
  document.getElementById('db_pasajes_sub').textContent = `Ingresos totales: Bs ${info.ingresosTotal.toLocaleString()}`;
  document.getElementById('db_users_count').textContent = info.usersCount;
  document.getElementById('db_autos_count').textContent = info.autosCount;
  document.getElementById('db_oficinas_count').textContent = info.oficinasCount;
  document.getElementById('db_last_save').textContent = log.length ? new Date(log[0].ts).toLocaleString('es-BO') : 'Sin cambios aún';
  document.getElementById('db_next_id').textContent = info.nextId;
  document.getElementById('db_activity_count').textContent = info.activityCount + ' entradas';

  const tbody = document.getElementById('dbLogTable');
  if (!log.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--gris3);padding:20px">Sin operaciones registradas aún. Realice inserciones de pasajes, usuarios u otros registros.</td></tr>`;
    return;
  }
  tbody.innerHTML = log.map((l, i) => `
    <tr>
      <td>${log.length - i}</td>
      <td style="font-size:11px;color:var(--gris3)">${new Date(l.ts).toLocaleString('es-BO')}</td>
      <td><span class="badge ${l.op === 'INSERT' ? 'badge-green' : l.op === 'UPDATE' ? 'badge-yellow' : l.op === 'DELETE' ? 'badge-red' : 'badge-blue'}">${l.op}</span></td>
      <td><strong>${l.tabla}</strong></td>
      <td style="font-size:12px;color:var(--gris3)">${l.detalle}</td>
      <td><span class="db-status-ok">✓ ${l.estado}</span></td>
    </tr>`).join('');
}

async function exportarDB() {
  const data = await api('GET', '/export/json');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'sanlucas_backup_' + new Date().toISOString().split('T')[0] + '.json'; a.click();
  URL.revokeObjectURL(url);
  showToast('Base de datos exportada como JSON', 'success');
}

async function limpiarLog() {
  if (!confirm('¿Limpiar el log de operaciones?')) return;
  await api('DELETE', '/dblog');
  renderDBReport();
  showToast('Log limpiado correctamente', 'info');
}

// ===========================
// INIT
// ===========================
window.addEventListener('load', () => {
  console.log('Sistema San Lucas v4.0 (API + SQLite) iniciado', new Date().toLocaleString('es-BO'), '— API:', API_BASE);
});

function generarHTMLBoleto(p, auto, esReserva) {
  const estadoBadge = esReserva ? `<span style="background:rgba(245,197,24,0.2);color:#7a6000;padding:3px 10px;border-radius:50px;font-size:11px;font-weight:700">⏳ RESERVADO — Pago Pendiente</span>` : '';
  return `
  <div class="boleto-preview">
    <div class="boleto-header">
      <div class="boleto-logo"><svg viewBox="0 0 120 80" width="120" height="80" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0d4a1f"/><stop offset="100%" stop-color="#1a7a3c"/></linearGradient>
    <linearGradient id="roadG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#555"/><stop offset="100%" stop-color="#333"/></linearGradient>
    <linearGradient id="carG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#25a550"/><stop offset="100%" stop-color="#0f5428"/></linearGradient>
  </defs>
  <!-- Fondo cielo verde oscuro -->
  <rect width="120" height="80" fill="url(#skyG)" rx="8"/>
  <!-- Montañas de fondo -->
  <path d="M0 55 L18 28 L36 55Z" fill="rgba(255,255,255,.06)"/>
  <path d="M25 55 L48 18 L70 55Z" fill="rgba(255,255,255,.08)"/>
  <path d="M55 55 L78 30 L100 55Z" fill="rgba(255,255,255,.06)"/>
  <path d="M80 55 L102 22 L120 55Z" fill="rgba(255,255,255,.07)"/>
  <!-- Carretera -->
  <rect x="0" y="55" width="120" height="25" fill="url(#roadG)"/>
  <!-- Líneas de carretera -->
  <rect x="10" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/>
  <rect x="38" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/>
  <rect x="66" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/>
  <rect x="94" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/>
  <!-- Borde carretera -->
  <rect x="0" y="55" width="120" height="2" fill="#f5c518" opacity=".5"/>
  <!-- AUTO (Toyota Noah lateral simplificado) -->
  <!-- Carrocería -->
  <rect x="22" y="41" width="76" height="18" rx="4" fill="url(#carG)"/>
  <!-- Cabina/techo -->
  <path d="M35 41 Q38 28 46 26 L74 26 Q82 26 85 41Z" fill="url(#carG)"/>
  <!-- Ventanas -->
  <rect x="48" y="28" width="22" height="12" rx="2" fill="#b3e5fc" opacity=".85"/>
  <path d="M37 40 Q39 30 44 27 L46 27 L46 40Z" fill="#b3e5fc" opacity=".75"/>
  <!-- Faro delantero -->
  <rect x="94" y="46" width="6" height="6" rx="1" fill="#f5c518"/>
  <!-- Faro trasero -->
  <rect x="20" y="46" width="5" height="6" rx="1" fill="#e74c3c"/>
  <!-- Ruedas -->
  <circle cx="40" cy="59" r="8" fill="#1a1a1a"/><circle cx="40" cy="59" r="4" fill="#555"/><circle cx="40" cy="59" r="1.5" fill="#999"/>
  <circle cx="80" cy="59" r="8" fill="#1a1a1a"/><circle cx="80" cy="59" r="4" fill="#555"/><circle cx="80" cy="59" r="1.5" fill="#999"/>
  <!-- Sombra debajo auto -->
  <ellipse cx="60" cy="60" rx="42" ry="3" fill="rgba(0,0,0,.35)"/>
  <!-- Texto SAN LUCAS -->
  <text x="60" y="75" text-anchor="middle" font-family="'Arial Black',sans-serif" font-size="9" font-weight="900" fill="#f5c518" letter-spacing="2">SAN LUCAS</text>
  <!-- Estrellitas decorativas -->
  <circle cx="8" cy="12" r="1" fill="#f5c518" opacity=".6"/>
  <circle cx="112" cy="8" r="1.5" fill="#f5c518" opacity=".5"/>
  <circle cx="105" cy="18" r="1" fill="#f5c518" opacity=".4"/>
  <circle cx="14" cy="20" r="1" fill="#fff" opacity=".3"/>
</svg></div>
      <div class="boleto-title">
        <h2>SINDICATO MIXTO DE TRANSPORTISTAS<br>INTERPROVINCIALES E INTERDEPARTAMENTALES</h2>
        <p>🏔️ "SAN LUCAS" — Bolivia</p>
        <p style="font-size:10px;opacity:.6">Sucre: 72892186 · San Lucas: 74403397 · Tarija: 71892051</p>
      </div>
      <div class="boleto-num">
        <div class="num">${p.boleto}</div>
        <p>N° de Boleto</p>
        ${esReserva?'<div style="font-size:9px;color:#f5c518;margin-top:4px">⏳ RESERVA WEB</div>':''}
      </div>
    </div>
    <div class="boleto-body">
      ${estadoBadge?`<div style="text-align:center;margin-bottom:12px">${estadoBadge}</div>`:''}
      <div class="boleto-section">
        <div class="boleto-section-title">📋 Datos del Pasajero</div>
        <div class="boleto-fields">
          <div class="boleto-field"><label>Nombres</label><value>${p.nombres}</value></div>
          <div class="boleto-field"><label>Apellidos</label><value>${p.apellidos}</value></div>
          <div class="boleto-field"><label>Carnet de Identidad</label><value>${p.ci}</value></div>
          <div class="boleto-field"><label>Precio</label><value style="color:var(--verde);font-size:20px">Bs ${p.precio}.-</value></div>
        </div>
      </div>
      <div class="boleto-section">
        <div class="boleto-section-title">🚐 Datos del Viaje</div>
        <div class="boleto-fields">
          <div class="boleto-field"><label>Tipo</label><value>${p.tipo}</value></div>
          <div class="boleto-field"><label>Placa</label><value>${auto?auto.placa:'—'}</value></div>
          <div class="boleto-field"><label>Origen</label><value>📍 ${p.origen}</value></div>
          <div class="boleto-field"><label>Destino</label><value>🏁 ${p.destino}</value></div>
          <div class="boleto-field"><label>Hora</label><value>🕐 ${p.horaSalida}</value></div>
          <div class="boleto-field"><label>Fecha</label><value>📅 ${p.fechaSalida}</value></div>
          <div class="boleto-field"><label>Asiento</label><value>💺 ${p.asiento}</value></div>
          <div class="boleto-field"><label>Ubicación</label><value>${p.ubicacion}</value></div>
        </div>
      </div>
      <div class="boleto-section">
        <div class="boleto-section-title">📌 Registro</div>
        <div class="boleto-fields">
          <div class="boleto-field"><label>Vendedor</label><value>${p.vendedor||'—'}</value></div>
          <div class="boleto-field"><label>Oficina</label><value>${p.oficina||'—'}</value></div>
          <div class="boleto-field"><label>Fecha Registro</label><value>${new Date(p.fechaReg||Date.now()).toLocaleString('es-BO')}</value></div>
          <div class="boleto-field"><label>Conductor</label><value>${auto?auto.conductor:'—'}</value></div>
        </div>
      </div>
    </div>
    <div class="boleto-footer">
      <div class="boleto-feliz">
        <svg viewBox="0 0 120 80" width="52" height="34" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="skyF" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0d4a1f"/><stop offset="100%" stop-color="#1a7a3c"/></linearGradient><linearGradient id="carF" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#25a550"/><stop offset="100%" stop-color="#0f5428"/></linearGradient></defs><rect width="120" height="80" fill="url(#skyF)" rx="4"/><path d="M0 55 L20 30 L40 55Z" fill="rgba(255,255,255,.07)"/><path d="M30 55 L55 18 L80 55Z" fill="rgba(255,255,255,.08)"/><path d="M65 55 L90 25 L115 55Z" fill="rgba(255,255,255,.06)"/><rect x="0" y="55" width="120" height="25" fill="#444"/><rect x="10" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/><rect x="38" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/><rect x="66" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/><rect x="94" y="64" width="18" height="3" rx="1" fill="#f5c518" opacity=".7"/><rect x="0" y="55" width="120" height="2" fill="#f5c518" opacity=".4"/><rect x="22" y="41" width="76" height="18" rx="4" fill="url(#carF)"/><path d="M35 41 Q38 28 46 26 L74 26 Q82 26 85 41Z" fill="url(#carF)"/><rect x="48" y="28" width="22" height="12" rx="2" fill="#b3e5fc" opacity=".85"/><path d="M37 40 Q39 30 44 27 L46 27 L46 40Z" fill="#b3e5fc" opacity=".75"/><rect x="94" y="46" width="6" height="6" rx="1" fill="#f5c518"/><rect x="20" y="46" width="5" height="6" rx="1" fill="#e74c3c"/><circle cx="40" cy="59" r="8" fill="#1a1a1a"/><circle cx="40" cy="59" r="4" fill="#555"/><circle cx="80" cy="59" r="8" fill="#1a1a1a"/><circle cx="80" cy="59" r="4" fill="#555"/><ellipse cx="60" cy="60" rx="42" ry="3" fill="rgba(0,0,0,.35)"/><text x="60" y="75" text-anchor="middle" font-family="Arial Black,sans-serif" font-size="9" font-weight="900" fill="#f5c518" letter-spacing="2">SAN LUCAS</text></svg>
        ¡FELIZ VIAJE! &nbsp;•&nbsp; ¡GRACIAS POR SU COMPRA!
      </div>
      <div style="text-align:right">
        <div style="font-size:10px">Válido solo para la fecha y horario indicado.</div>
        <div style="font-size:10px;color:var(--amarillo)">Expreso las 24 horas 🚐</div>
      </div>
    </div>
      <div style="font-size:10px;color:var(--gris3);text-align:center;padding:8px 0;">Ref: ${p.boleto} · ${p.nombres} ${p.apellidos} · ${p.destino}</div>
  </div>`;
}

function imprimirBoleto(){
  const win=window.open('','_blank','width=700,height=900');
  const content=document.getElementById('boletoContent').innerHTML;
  win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Boleto</title>
  <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;600;700&family=Source+Sans+3:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    *{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Source Sans 3',sans-serif;padding:20px;background:#f5f5f5;}
    .boleto-preview{background:linear-gradient(145deg,#f8fff8,#fffff0);border:3px solid #1a7a3c;border-radius:16px;overflow:hidden;max-width:580px;margin:0 auto;}
    .boleto-header{background:linear-gradient(135deg,#062a14,#1a7a3c);padding:18px 22px;display:flex;align-items:center;gap:14px;color:#fff;}
    .boleto-logo{font-size:40px;}.boleto-title h2{font-family:'Oswald',sans-serif;font-size:13px;font-weight:700;letter-spacing:.5px;line-height:1.4;}
    .boleto-title p{font-size:10px;opacity:.8;margin-top:2px;}.boleto-num{margin-left:auto;text-align:right;}
    .boleto-num .num{font-family:'Oswald',sans-serif;font-size:26px;font-weight:700;color:#f5c518;}
    .boleto-num p{font-size:10px;opacity:.7;}.boleto-body{padding:18px 22px;}
    .boleto-section{margin-bottom:14px;}.boleto-section-title{font-size:10px;font-weight:700;color:#1a7a3c;letter-spacing:1px;text-transform:uppercase;border-bottom:2px solid rgba(26,122,60,0.2);padding-bottom:4px;margin-bottom:8px;}
    .boleto-fields{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
    .boleto-field label{font-size:9px;font-weight:700;color:#8a9099;text-transform:uppercase;letter-spacing:.4px;display:block;}
    .boleto-field value{font-size:14px;font-weight:700;color:#3a3f4a;display:block;font-family:'Oswald',sans-serif;}
    .boleto-footer{background:#062a14;color:rgba(255,255,255,0.7);padding:10px 22px;font-size:10px;display:flex;align-items:center;justify-content:space-between;}
    .boleto-feliz{font-family:'Oswald',sans-serif;font-size:14px;font-weight:700;color:#f5c518;display:flex;align-items:center;gap:6px;letter-spacing:.5px;}
    .qr-pago-section{display:none !important;}
  </style></head><body>${content}<script>window.onload=()=>window.print();<\/script></body></html>`);
  win.document.close();
}

function imprimirBoletoPublico(){
  const win=window.open('','_blank','width=700,height=900');
  const content=document.getElementById('boletoPublicoContent').innerHTML;
  win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Boleto Reserva</title>
  <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;600;700&family=Source+Sans+3:wght@400;600;700&display=swap" rel="stylesheet">
  <style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Source Sans 3',sans-serif;padding:20px;background:#f5f5f5;}
  .boleto-preview{background:linear-gradient(145deg,#f8fff8,#fffff0);border:3px solid #1a7a3c;border-radius:16px;overflow:hidden;max-width:580px;margin:0 auto;}
  .boleto-header{background:linear-gradient(135deg,#062a14,#1a7a3c);padding:18px 22px;display:flex;align-items:center;gap:14px;color:#fff;}
  .boleto-logo{font-size:40px;}.boleto-title h2{font-family:'Oswald',sans-serif;font-size:13px;font-weight:700;letter-spacing:.5px;line-height:1.4;}
  .boleto-num .num{font-family:'Oswald',sans-serif;font-size:26px;font-weight:700;color:#f5c518;}
  .boleto-body{padding:18px 22px;}.boleto-section{margin-bottom:14px;}
  .boleto-section-title{font-size:10px;font-weight:700;color:#1a7a3c;letter-spacing:1px;text-transform:uppercase;border-bottom:2px solid rgba(26,122,60,0.2);padding-bottom:4px;margin-bottom:8px;}
  .boleto-fields{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
  .boleto-field label{font-size:9px;font-weight:700;color:#8a9099;text-transform:uppercase;letter-spacing:.4px;display:block;}
  .boleto-field value{font-size:14px;font-weight:700;color:#3a3f4a;display:block;font-family:'Oswald',sans-serif;}
  .boleto-footer{background:#062a14;color:rgba(255,255,255,0.7);padding:10px 22px;font-size:10px;display:flex;align-items:center;justify-content:space-between;}
  .boleto-feliz{font-family:'Oswald',sans-serif;font-size:16px;font-weight:700;color:#f5c518;}
  .qr-pago-section{background:linear-gradient(145deg,#fffdf0,#f0fff4);border:2px dashed #e0a800;border-radius:14px;padding:16px;text-align:center;margin-top:14px;}
  .qr-monto{font-family:'Oswald',sans-serif;font-size:22px;font-weight:700;color:#1a7a3c;}
  </style></head><body>${content}<script>window.onload=()=>window.print();<\/script></body></html>`);
  win.document.close();
}
