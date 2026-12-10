# Partidas online y clasificación

Cloudflare Pages sirve el frontend. Un proceso Node.js con Socket.IO controla las partidas y los relojes. Supabase confirma las cuentas por correo, guarda los resultados clasificatorios y actualiza el Elo.

## Preparar Supabase

1. Crea un proyecto de Supabase y aplica la [migración SQL de clasificación](../supabase/migrations/20261209000000_online_classification.sql) en su editor SQL.
2. Activa el acceso por correo y el registro de usuarios en **Authentication**. Usa la plantilla de enlace de acceso por correo. Para una demo pública con cuentas externas, configura un [servidor SMTP propio](https://supabase.com/docs/guides/auth/auth-smtp).
3. En **Authentication → URL Configuration**, configura la URL del sitio y autoriza las redirecciones de inicio de sesión. Para desarrollo puedes añadir `http://127.0.0.1:5173/**` y para la demo `https://rued-chess.pages.dev/**`. Abre el enlace de acceso después de confirmar el correo para volver al vestíbulo o a la invitación.

## Probar en local

Copia [`.env.example`](../.env.example) como `.env` en la raíz. Usa la misma URL de proyecto de Supabase para `VITE_SUPABASE_URL` y `SUPABASE_URL`. Completa `VITE_SUPABASE_PUBLISHABLE_KEY` con la clave publicable y `SUPABASE_SECRET_KEY` con la clave secreta.

```sh
npm ci
npm run online
```

En otra terminal, inicia el frontend con `npm run dev`. Abre `http://127.0.0.1:5173`, entra en **Jugar → Online** y usa dos navegadores o perfiles separados con correos distintos. Puedes revisar el estado del servidor en <http://127.0.0.1:3001/health>.

## Habilitar la demo pública

| Entorno | Variables |
| --- | --- |
| Cloudflare Pages | `VITE_ONLINE_SERVER_URL` con la URL HTTPS del servidor, `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Vuelve a compilar el frontend al cambiarlas. |
| Servidor Node.js 22.12 o superior | `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `ONLINE_ORIGINS`, por ejemplo `https://rued-chess.pages.dev`. El puerto se toma de `PORT` o vale 3001. |

Aloja el servidor como un proceso Node persistente que admita WebSockets y arráncalo con `npm run online`. Mantén una instancia en ejecución. Las colas, salas y partidas activas se mantienen en su memoria. Una caída de conexión del jugador permite retomar la partida con la misma cuenta y el reloj sigue corriendo. Un reinicio del proceso elimina las partidas en curso. Los resultados registrados y el Elo permanecen en Supabase. Mantén la clave secreta solo en el servidor.

## Reglas online

- **Jugar con un amigo.** Comparte el enlace o el código de seis caracteres. La invitación dura 15 minutos y la partida es amistosa.
- **Buscar rival.** La búsqueda empieza con una diferencia máxima de 100 Elo. Se amplía 100 puntos cada 15 segundos y, tras 90 segundos, admite cualquier diferencia. Se puede cancelar mientras espera.
- **Ritmo.** Cinco minutos por persona con tres segundos adicionales por jugada. El servidor valida turnos, movimientos y finales.
- **Clasificación.** El Elo inicial es 1200 con factor K de 32. La tabla muestra hasta 100 jugadores con partidas clasificatorias terminadas, ordenados por Elo.
