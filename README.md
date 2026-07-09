# ☁️ Sistema San Lucas — 100% en la nube (gratis, con dominio y HTTPS)

Esta guía despliega el sistema completo sin usar tu computadora como
servidor: el código vive en **GitHub**, la base de datos vive en
**Supabase**, el backend vive en **Render**, y el frontend vive en
**Vercel**. Una vez terminado, el sistema queda **encendido las 24
horas**, con un link público, con candado de seguridad (HTTPS), y no
depende de que tu PC esté prendida.

---

## ⚠️ Antes de nada: una corrección importante sobre Railway

Me pediste usar **Railway** como "plan gratuito e ilimitado por más
tiempo". Tengo que ser honesto contigo porque no quiero que te lleves
una sorpresa: **eso ya no es así**. Railway eliminó su plan gratuito
permanente en 2023. Hoy en día funciona así:

- Te da **$5 de crédito por 30 días** (sí pide tarjeta de crédito para
  verificar tu cuenta, aunque no te cobra nada durante la prueba).
- Cuando se acaba ese crédito, tienes que pagar un mínimo de **$5 al
  mes** para seguir usándolo (el plan "gratis" que queda después cuesta
  en realidad $1/mes, y con eso apenas alcanza para un proyecto muy
  pequeño sin base de datos).

Por eso, para lo que tú quieres (gratis, sin límite de tiempo, sin
tarjeta), voy a usar **Render** para el backend en su lugar — es la
alternativa más parecida a Railway en facilidad de uso, con un plan
gratuito real que no vence. Al final de esta guía te dejo también los
pasos por si de todas formas prefieres usar Railway más adelante.

**Los tres servicios que sí voy a usar, y por qué son la mejor
combinación gratuita en 2026:**

| Servicio | Para qué | Por qué este y no otro |
|---|---|---|
| **GitHub** | Guardar el código | Estándar de la industria, gratis siempre |
| **Supabase** | Base de datos (PostgreSQL) | Datos persistentes de verdad, 500 MB gratis, no depende de que el backend esté "despierto" |
| **Render** | Backend (la API) | Plan gratuito real y permanente, sin tarjeta de crédito |
| **Vercel** | Frontend (la página) | Dominio público + HTTPS gratis, archivos estáticos, sin límite de tiempo |

---

## 🗺️ El mapa completo (revisa los dos diagramas de arriba)

El primer diagrama que te mostré es el recorrido general. El segundo es
la arquitectura exacta: **GitHub** dispara el despliegue automático
tanto en **Vercel** (frontend) como en **Render** (backend); el backend
habla con **Supabase** para leer y guardar cada pasaje.

---

## PASO 0 — Lo único que necesitas

Una cuenta de correo y 20-30 minutos. No hace falta instalar nada en tu
computadora si no quieres — todo se puede hacer desde el navegador,
incluso subir el código, usando **GitHub Codespaces** (lo explico en la
sección final, por si prefieres ese camino "100% sin instalar nada").

Si prefieres trabajar desde tu PC con Windows, la Parte 1 de la guía
anterior (instalar Node.js, GitHub Desktop) te sirve igual.

---

## PASO 1 — Sube el proyecto a GitHub

1. Crea tu cuenta en **https://github.com** si no la tienes.
2. Crea un repositorio nuevo (botón verde **"New"**), llámalo por
   ejemplo `sindicato-san-lucas`, y déjalo público o privado, como
   prefieras.
3. Sube estas tres carpetas (`frontend/`, `backend/`, `base-datos/`) y
   los archivos `README.md` y `.gitignore` — puedes arrastrarlos
   directo en la página de GitHub ("uploading an existing file") o usar
   GitHub Desktop como en la guía anterior.

> 🔒 El archivo `backend/.env` no se sube (ya está en `.gitignore`).
> La contraseña de tu base de datos nunca debe quedar visible en
> GitHub.

---

## PASO 2 — Crea tu base de datos gratis en Supabase

1. Ve a **https://supabase.com** y crea tu cuenta (puedes entrar
   directo con GitHub).
2. Haz clic en **"New Project"**.
   - **Name**: `sindicato-san-lucas`
   - **Database Password**: crea una contraseña fuerte y **guárdala**
     en un lugar seguro (la vas a necesitar en el Paso 3).
   - **Region**: la más cercana a Bolivia disponible (por ejemplo, São
     Paulo).
3. Espera 1-2 minutos mientras Supabase prepara tu base de datos.
4. En el menú lateral, entra a **"SQL Editor"**.
5. Abre el archivo `base-datos/esquema.sql` de tu proyecto, copia
   **todo** su contenido, pégalo en el editor de Supabase, y haz clic
   en **"Run"**.
6. Deberías ver un mensaje de éxito. Puedes confirmar entrando a
   **"Table Editor"** — ya deberías ver las tablas `users`, `autos`,
   `oficinas`, `pasajes`, etc., con los datos de ejemplo cargados.

### Obtener tu cadena de conexión (`DATABASE_URL`)

1. Ve a **Project Settings** (ícono de engranaje) → **Database**.
2. Busca la sección **"Connection string"** y elige la pestaña **"URI"**.
3. Copia esa línea — se ve así:
   ```
   postgresql://postgres:[TU-PASSWORD]@db.xxxxxxxxxxxx.supabase.co:5432/postgres
   ```
4. Reemplaza `[TU-PASSWORD]` por la contraseña que creaste en el Paso 2.
   Guarda esta línea completa, la necesitas en el siguiente paso.

---

## PASO 3 — Publica el backend en Render

1. Ve a **https://render.com** y crea tu cuenta con **"Sign up with
   GitHub"** (no pide tarjeta de crédito).
2. Haz clic en **"New +"** → **"Web Service"**.
3. Selecciona tu repositorio `sindicato-san-lucas` → **"Connect"**.
4. Completa el formulario:

   | Campo | Valor |
   |---|---|
   | **Name** | `sindicato-san-lucas-api` |
   | **Root Directory** | `backend` |
   | **Runtime** | `Node` |
   | **Build Command** | `npm install` |
   | **Start Command** | `npm start` |
   | **Instance Type** | `Free` |

5. Baja hasta **"Environment Variables"** y agrega una:
   - **Key**: `DATABASE_URL`
   - **Value**: la cadena de conexión completa que copiaste en el Paso 2

6. Haz clic en **"Deploy Web Service"** y espera 2-3 minutos.
7. Cuando veas el punto verde **"Live"**, copia tu URL pública, algo
   como: `https://sindicato-san-lucas-api.onrender.com`
8. Pruébala abriendo en el navegador:
   `https://sindicato-san-lucas-api.onrender.com/api/health`
   Deberías ver `{"ok":true,"data":{"status":"ok",...}}` — ¡tu backend
   ya está vivo en internet!

> 💤 **Nota**: en el plan gratuito, Render "duerme" el backend después
> de 15 minutos sin uso, y la primera visita después de eso tarda unos
> 30-50 segundos en despertar. Es normal, no es un error — las
> siguientes visitas ya son rápidas.

---

## PASO 4 — Conecta el frontend con tu backend

1. En tu proyecto, abre el archivo `frontend/config.js`.
2. Cambia la línea de `API_BASE` por la URL de Render que copiaste,
   agregando `/api` al final:
   ```javascript
   window.API_BASE = 'https://sindicato-san-lucas-api.onrender.com/api';
   ```
3. Guarda el archivo y súbelo a GitHub (commit + push).

---

## PASO 5 — Publica el frontend en Vercel

1. Ve a **https://vercel.com** y crea tu cuenta con **"Continue with
   GitHub"**.
2. Haz clic en **"Add New..."** → **"Project"**.
3. Selecciona tu repositorio `sindicato-san-lucas` → **"Import"**.
4. En **"Root Directory"**, haz clic en **"Edit"** y elige la carpeta
   **`frontend`**.
5. Como es un sitio estático (HTML/CSS/JS puro), Vercel no necesita
   ningún "Build Command" — puedes dejarlo vacío o en blanco.
6. Haz clic en **"Deploy"**. En menos de un minuto vas a tener tu link
   público, algo como: `https://sindicato-san-lucas.vercel.app`

**¡Ese es el link que le compartes a todo el mundo!** Ya tiene HTTPS
(el candadito) incluido automáticamente.

### (Opcional) Dominio propio

Si el sindicato tiene un dominio propio (por ejemplo
`sanlucastransporte.com`), en Vercel ve a **Settings → Domains** y
agrégalo — Vercel te da las instrucciones exactas de qué registro DNS
configurar. Sigue siendo gratis, solo pagarías el dominio en sí (eso sí
tiene un costo aparte, con el proveedor donde lo compres).

---

## PASO 6 — Verifica que todo esté conectado

1. Abre tu link de Vercel.
2. Inicia sesión con `admin` / `admin123`.
3. Vende un pasaje de prueba.
4. Ve al panel de Supabase → **Table Editor → pasajes** — deberías ver
   la fila nueva ahí mismo. Si la ves, **¡todo el circuito está
   funcionando perfectamente!**

Si algo falla, revisa la sección de solución de problemas más abajo
antes que nada.

---

## 🟢 Tiempo real — cómo funciona en este sistema

Hay dos capas distintas de "tiempo real", y este sistema ya cubre las
dos:

- ✅ **Nunca se vende un asiento dos veces.** Cada vez que alguien
  vende un pasaje, edita algo o abre una pantalla, el backend siempre
  valida contra los datos reales en Supabase en ese instante (no contra
  una copia guardada en el navegador). Esto ya funciona siempre, sin
  ningún paso extra.

- ✅ **La pantalla de los demás se actualiza sola**, sin que nadie
  tenga que recargar — por ejemplo, si un vendedor en Sucre vende el
  asiento 4 del auto que sale a las 10:00, el mapa de asientos que está
  viendo otro vendedor en San Lucas en ese mismo momento se pinta como
  ocupado automáticamente, y le aparece un aviso. Esto usa **Supabase
  Realtime** (incluido gratis) y ya viene armado en el proyecto — solo
  hace falta activarlo con 2 datos, en el Paso 7 de abajo.

### Una decisión de seguridad importante

Para esto, el navegador de cada persona se conecta directo a Supabase
con una llave "pública" (`anon key` — está *diseñada* para vivir en el
navegador, no es como la contraseña de la base de datos). Si ese canal
transmitiera la tabla `pasajes` completa, cualquiera con esa llave
pública podría espiar en vivo los nombres, carnets y teléfonos de tus
pasajeros — eso **no** es aceptable.

Por eso el proyecto usa un diseño más cuidadoso: un pequeño disparador
en la base de datos (`base-datos/esquema.sql`) copia **solo** el dato
del asiento (auto, fecha, número — nada de nombres ni CI) a una tabla
aparte llamada `asientos_eventos`, y el navegador solo escucha *esa*
tabla liviana. Los datos personales de verdad siguen viajando
únicamente por tu backend, protegidos como siempre.

---

## PASO 7 — Activar el tiempo real (opcional)

1. En el panel de Supabase, ve a **Project Settings → API**.
2. Copia el valor de **"Project URL"**.
3. Copia el valor de **"anon public"** (la llave larga que empieza con
   `eyJ...`). **No copies la "service_role"** — esa sí es secreta y
   nunca debe ir en el frontend.
4. Abre `frontend/config.js` y pega ambos valores:
   ```javascript
   window.SUPABASE_URL = 'https://xxxxxxxxxxxx.supabase.co';
   window.SUPABASE_ANON_KEY = 'eyJhbGciOi...(tu llave larga)...';
   ```
5. Guarda y sube el cambio a GitHub (commit + push). Vercel lo vuelve a
   publicar solo.
6. Para comprobarlo: abre el sistema en **dos pestañas** (o dos
   navegadores) a la vez, inicia sesión en ambas, y vende un pasaje en
   una. En la otra, si tienes abierto el mapa de asientos del mismo
   auto y fecha, deberías ver el asiento pintarse como ocupado solo,
   con un aviso tipo *"🔄 Otro usuario acaba de vender un asiento..."*.

Si no configuras estos dos valores, no pasa nada malo — el sistema
sigue funcionando exactamente igual, solo sin esta actualización
automática (cada quien vería los cambios la próxima vez que abra o
refresque esa pantalla, que es como funcionan la mayoría de sistemas
de venta de pasajes tradicionales).

---


## 💰 Resumen de límites gratuitos (para que no haya sorpresas)

| Servicio | Gratis para siempre incluye | El límite que más importa |
|---|---|---|
| **GitHub** | Repositorios ilimitados | Ninguno relevante para este proyecto |
| **Supabase** | 500 MB de base de datos, sin límite de peticiones | Se "pausa" tras 7 días sin uso (se reactiva con un clic, los datos no se pierden) |
| **Render** | Backend siempre disponible | Se "duerme" tras 15 min sin uso (tarda ~30-50s en despertar la próxima visita) |
| **Vercel** | 100 GB de tráfico al mes | De sobra para un sistema de este tamaño |

Para un sindicato que vende pasajes todos los días, el uso diario normal
ya mantiene Supabase activo solo (cada venta es una consulta a la base
de datos). El único efecto que vas a notar es que, si nadie usa el
sistema por más de 15 minutos, la primera persona del día espera unos
segundos extra mientras Render "despierta". Si eso te molesta y quieres
que esté siempre instantáneo, el plan pagado de Render (~$7/mes) lo
elimina.

---

## 🅱️ Alternativa: si prefieres usar Railway de todas formas

Si aun así quieres usar Railway (por ejemplo porque ya tienes crédito
disponible, o prefieres su interfaz), los pasos son casi idénticos al
Paso 3:

1. Ve a **https://railway.com**, crea tu cuenta (pedirá tarjeta para
   verificar identidad, aunque el trial no cobra automáticamente).
2. **New Project → Deploy from GitHub repo** → selecciona tu repositorio.
3. En **Settings** del servicio: **Root Directory** = `backend`,
   **Start Command** = `npm start`.
4. En **Variables**, agrega `DATABASE_URL` con tu cadena de Supabase.
5. Railway te da un dominio público automáticamente (o puedes generarlo
   en **Settings → Networking → Generate Domain**).
6. Recuerda: después de 30 días o cuando se acabe tu crédito de $5,
   Railway te pedirá pagar un mínimo de $5/mes para seguir corriendo.

---

## 💻 Alternativa sin instalar nada: GitHub Codespaces

Si quieres probar o editar el proyecto **sin instalar absolutamente
nada** en tu computadora (ni Node.js, ni GitHub Desktop), puedes usar
Codespaces — una PC virtual gratuita en la nube con todo preinstalado,
directamente en tu navegador:

1. Entra a tu repositorio en GitHub.
2. Haz clic en el botón verde **"Code"** → pestaña **"Codespaces"** →
   **"Create codespace on main"**.
3. Se abre un editor (como VS Code) directo en el navegador, ya con
   Node.js instalado.
4. En la terminal de abajo, escribe:
   ```
   cd backend
   echo "DATABASE_URL=postgresql://postgres:TU-PASSWORD@db.xxxx.supabase.co:5432/postgres" > .env
   npm install
   npm start
   ```
5. Codespaces te va a mostrar una notificación de "puerto 3000
   disponible" con un botón para abrirlo — así puedes probar el backend
   sin instalar nada en tu PC.

GitHub da **60 horas gratis al mes** de Codespaces para cuentas
personales — de sobra para desarrollo y pruebas.

---

## 🆘 Solución de problemas comunes (versión nube)

**En Vercel, la página carga pero al iniciar sesión no pasa nada /
error de red**
→ Revisa `frontend/config.js`: la URL debe terminar en `/api` y ser
exactamente la de Render, sin errores de tipeo. Después de editarla,
tienes que subir el cambio a GitHub para que Vercel lo vuelva a
desplegar.

**"Failed to fetch" o error de CORS en la consola del navegador**
→ Verifica que tu backend en Render esté "Live" (no dormido/fallido).
Abre `https://TU-BACKEND.onrender.com/api/health` directo — si eso no
carga, el problema está en Render, no en el frontend.

**Render dice "Deploy failed"**
→ Entra a la pestaña **Logs** y busca el error en rojo. Lo más común:
el **Root Directory** no es exactamente `backend`, o falta la variable
`DATABASE_URL`.

**El backend en Render inicia pero se cae con un error de conexión a la
base de datos**
→ Revisa que copiaste bien tu `DATABASE_URL` de Supabase (con la
contraseña real, no `[TU-PASSWORD]` literal), y que ya ejecutaste
`base-datos/esquema.sql` en el SQL Editor de Supabase.

**Mi proyecto de Supabase dice "Paused"**
→ Solo entra al panel de Supabase y haz clic en **"Restore project"**.
Tus datos siguen ahí intactos.

**El tiempo real no actualiza la pantalla sola**
→ Abre la consola del navegador (F12 → pestaña "Console") y busca el
mensaje `✅ Tiempo real conectado`. Si en cambio ves
`ℹ️ Tiempo real desactivado`, revisa que `SUPABASE_URL` y
`SUPABASE_ANON_KEY` estén bien copiados en `frontend/config.js` (sin
comillas de más ni espacios). Si ves `CHANNEL_ERROR`, vuelve a pegar el
contenido de `base-datos/esquema.sql` en el SQL Editor de Supabase —
puede que falte la tabla `asientos_eventos` o la publicación en vivo.

---

## 📚 Referencia técnica

### ¿Por qué el backend solo tiene una dependencia (`pg`)?

Es la única pieza que Node.js no trae incluida: el cliente para hablar
con PostgreSQL. Todo lo demás (el servidor web, el cifrado de
contraseñas) sigue usando exclusivamente módulos nativos de Node, igual
que en la versión local — así se reduce al mínimo posible el riesgo de
que `npm install` falle en Render.

### Mapa de la API REST

Es exactamente la misma API que en la versión local (ver tabla
completa más abajo) — lo único que cambió por dentro es que ahora lee y
escribe en Supabase en vez de un archivo SQLite. El frontend no necesitó
ningún cambio en su lógica, solo apuntar a la nueva URL.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Verifica que el backend esté vivo |
| POST | `/api/login` | Iniciar sesión |
| GET / POST | `/api/usuarios` | Listar / crear usuarios |
| PUT / DELETE | `/api/usuarios/:id` | Editar / eliminar usuario |
| PATCH | `/api/usuarios/:id/toggle` | Activar / desactivar usuario |
| GET / POST | `/api/autos` | Listar / crear autos |
| PUT / DELETE | `/api/autos/:id` | Editar / eliminar auto |
| GET / POST | `/api/oficinas` | Listar / crear oficinas |
| PUT / DELETE | `/api/oficinas/:id` | Editar / eliminar oficina |
| GET / POST | `/api/pasajes` | Listar (con filtros) / vender pasaje |
| PUT / DELETE | `/api/pasajes/:id` | Editar / eliminar pasaje |
| PATCH | `/api/pasajes/:id/confirmar-pago` | Confirmar pago de una reserva |
| GET | `/api/pasajes/:id/boleto` | Datos para imprimir el boleto |
| GET | `/api/pasajes/asientos-ocupados` | Asientos ocupados (`autoId`, `fecha`) |
| GET | `/api/reportes` | Reporte filtrable |
| GET | `/api/analisis` | Estadísticas agregadas |
| GET | `/api/activity` | Actividad reciente |
| GET / DELETE | `/api/dblog` | Log de operaciones |
| GET | `/api/dbinfo` | Estado de la base de datos |
| GET | `/api/export/csv` \| `/api/export/json` | Exportar datos |

### Estructura del proyecto

```
sindicato-san-lucas/
├── .gitignore
├── README.md
├── frontend/                 → se despliega en Vercel
│   ├── index.html
│   ├── style.css
│   ├── config.js             ← aquí pones la URL de tu backend y (opcional) Supabase
│   ├── app.js
│   └── realtime.js           ← actualizaciones en vivo (opcional)
├── backend/                  → se despliega en Render
│   ├── package.json          ← una sola dependencia: "pg"
│   ├── server.js
│   ├── db.js
│   ├── .env                  ← no se sube a GitHub
│   └── .env.example
└── base-datos/
    └── esquema.sql           ← se ejecuta una vez en el SQL Editor de Supabase
                                 (incluye la tabla de eventos para el tiempo real)
```

### Usuarios de prueba

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `admin123` | Administrador |
| `vendedor1` | `vend123` | Vendedor |
| `consulta` | `cons123` | Solo consulta |
| `conductor1` | `cond123` | Conductor |
| `superadmin` | `super2024` | Administrador |

**Recomendación de seguridad**: una vez que el sindicato empiece a usar
el sistema de verdad, entra como `admin` y cambia todas estas
contraseñas de prueba por unas propias.
