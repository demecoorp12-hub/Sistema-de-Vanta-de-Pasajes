// ============================================================
// realtime.js — Actualizaciones en vivo (Supabase Realtime)
// ============================================================
// Esto es 100% opcional y no reemplaza al backend: es un canal
// aparte, directo del navegador a Supabase, que solo AVISA "algo
// cambió" para refrescar la pantalla. La venta real de cada
// pasaje sigue pasando siempre por tu backend (server.js), que es
// quien de verdad valida y guarda los datos.
//
// Por diseño, este canal solo escucha la tabla liviana
// "asientos_eventos" (auto, fecha, número de asiento) — nunca la
// tabla "pasajes" completa, para no exponer nombres, CI ni
// teléfonos por un canal público. Ver base-datos/esquema.sql.
//
// Si no configuraste SUPABASE_URL / SUPABASE_ANON_KEY en
// config.js, este archivo no hace nada y el sistema funciona
// exactamente igual, solo sin las actualizaciones automáticas.
// ============================================================
(function () {
  if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
    console.log('ℹ️ Tiempo real desactivado (faltan SUPABASE_URL / SUPABASE_ANON_KEY en config.js)');
    return;
  }
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.warn('⚠️ No se pudo cargar la librería de Supabase (revisa tu conexión a internet)');
    return;
  }

  const client = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

  function pantallaActiva() {
    const activa = document.querySelector('.page-section.active');
    return activa ? activa.id : null;
  }

  function refrescarMapaDeAsientosSiAplica(evento) {
    // Modal de venta interna (backoffice)
    const modalVenta = document.getElementById('modalPasaje');
    if (modalVenta && modalVenta.classList.contains('show') && typeof CACHE !== 'undefined') {
      const autoIdAbierto = parseInt(document.getElementById('p_auto').value);
      const fechaAbierta = document.getElementById('p_fecha').value;
      if (autoIdAbierto === evento.auto_id && fechaAbierta === evento.fecha_salida) {
        const auto = CACHE.autos && CACHE.autos.find((a) => a.id === autoIdAbierto);
        if (auto && typeof renderSeats === 'function') renderSeats(auto);
      }
    }
    // Pantalla de venta pública (paso 3: elegir asiento)
    const pasoAsientos = document.getElementById('pubPaso3');
    if (pasoAsientos && pasoAsientos.style.display !== 'none'
      && typeof pubSelectedAutoId !== 'undefined' && pubSelectedAutoId === evento.auto_id) {
      const fecha = document.getElementById('pub_fecha') ? document.getElementById('pub_fecha').value : null;
      const auto = CACHE.autos && CACHE.autos.find((a) => a.id === evento.auto_id);
      if (auto && fecha === evento.fecha_salida && typeof pubRenderSeats === 'function') {
        pubRenderSeats(auto, fecha);
      }
    }
  }

  function refrescarSeccionVisible() {
    const sec = pantallaActiva();
    if (sec === 'dashSection' && typeof renderDash === 'function') renderDash();
    if (sec === 'pasajesSection' && typeof renderPasajes === 'function') renderPasajes();
    if (sec === 'consultasSection' && typeof renderNomina === 'function') renderNomina();
  }

  function manejarEvento(evento) {
    const auto = (typeof CACHE !== 'undefined' && CACHE.autos)
      ? CACHE.autos.find((a) => a.id === evento.auto_id) : null;
    const ruta = auto ? auto.ruta : 'una ruta';

    if (typeof showToast === 'function') {
      const msg = evento.accion === 'ocupado'
        ? `🔄 Otro usuario acaba de vender un asiento en ${ruta}`
        : `🔄 Se liberó un asiento en ${ruta}`;
      showToast(msg, 'info');
    }
    refrescarMapaDeAsientosSiAplica(evento);
    refrescarSeccionVisible();
  }

  client
    .channel('asientos-en-vivo')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'asientos_eventos' }, (payload) => {
      manejarEvento(payload.new);
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') console.log('✅ Tiempo real conectado (Supabase Realtime)');
      if (status === 'CHANNEL_ERROR') console.warn('⚠️ No se pudo conectar el canal de tiempo real');
    });
})();
