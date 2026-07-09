// ============================================================
// config.js — Las líneas que debes editar en todo el frontend
// ============================================================

// 1) URL de tu backend (Render/Railway). Ver README.md Paso 4.
//    Mientras pruebas en tu PC con "npm start", deja esta línea:
window.API_BASE = 'http://localhost:3000/api';
// Cuando despliegues de verdad, comenta la de arriba y usa esta:
// window.API_BASE = 'https://TU-BACKEND-EN-RENDER.onrender.com/api';


// 2) (Opcional) Tiempo real con Supabase Realtime.
//    Panel de Supabase → Project Settings → API:
//    - "Project URL"      -> pégala en SUPABASE_URL
//    - "anon public" key  -> pégala en SUPABASE_ANON_KEY
//    Esta llave es PÚBLICA a propósito (está diseñada para vivir en
//    el navegador de cualquier visitante) — no es la contraseña de
//    tu base de datos, así que no hay problema en que quede aquí.
//    Si dejas estos dos valores vacíos, el sistema funciona igual
//    de bien, solo sin las actualizaciones automáticas en vivo.
window.SUPABASE_URL = 'https://lokhdplwhnkvaoxblqqq.supabase.co';
window.SUPABASE_ANON_KEY = 'Juandeme24$.';
