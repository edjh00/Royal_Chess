# ♞ Royal Chess

**Every move defines your reign.**

STRATEGY · PRECISION · MASTERY

Una aplicación de ajedrez con identidad propia: tonos obsidiana y morado, detalles lavanda y una interfaz centrada en la partida. Primera entrega local, pensada para evolucionar por fases.

## Ejecutar el proyecto

Requiere Node.js **22.12 o superior** y npm. Desarrollo verificado con Node.js 24.

```sh
npm ci
npm run dev
```

Abre la dirección que Vite muestra en la terminal, normalmente `http://127.0.0.1:5173`.

```sh
npm run test       # Pruebas del ciclo de juego
npm run typecheck  # Verificación de TypeScript
npm run build      # Verificación de tipos y compilación a dist/
npm run preview    # Servir la compilación de producción
```

## Disponible en v0.1

- Inicio con la identidad visual y selección de modos de juego.
- Partida local para dos personas en un dispositivo, sin reloj.
- Partida contra Stockfish 19 Lite con niveles Fácil, Medio, Difícil y Experto; elección de blancas o negras.
- Selección de piezas por clic o teclado; indicadores de movimientos legales.
- Validación con Chess.js: turnos, capturas, jaque, mate, enroque, captura al paso y promoción a cuatro piezas.
- Tablas por ahogado, material insuficiente, triple repetición y regla de 50 movimientos. Esta versión aplica automáticamente los finales detectados por Chess.js; no implementa un protocolo de reclamaciones de torneo.
- Historial de movimientos, deshacer, giro del tablero y exportación PGN.
- Recuperación de la partida actual mediante almacenamiento local. Se guarda PGN completo para conservar el historial de repetición y deshacer.
- Preferencias de coordenadas, ayudas y giro automático.
- Piezas con desplazamiento animado, incluida la torre al enrocar; respeto a movimiento reducido.
- Control de tamaño del tablero (240–800 px como máximo, limitado por el espacio disponible) guardado en este navegador.
- Rendición con confirmación en ambos modos, resultado persistente y exportación PGN.
- Celebración de victoria con corona y partículas, mensajes distintos para derrota y tablas, y acceso a «Ver tablero», «Otra partida» y «Ver resultado». Espera al último movimiento y respeta movimiento reducido.
- Diseño adaptable, controles con etiquetas, diálogos con foco contenido y respeto a movimiento reducido.

En el tablero, selecciona una pieza y su destino. Usa Tab para entrar, flechas para recorrer casillas y Enter/Espacio para seleccionar. Para enrocar, mueve el rey dos casillas.

La partida y las preferencias permanecen **en este navegador**. No se envían a un servidor. El modo privado, el bloqueo de almacenamiento o borrar datos del sitio pueden impedir su conservación. No hay todavía cuentas ni un archivo de partidas anteriores; exporta el PGN antes de reemplazar una partida.

## Jugar contra la máquina

En Inicio o Jugar, abre **Contra la máquina**, elige dificultad y color y pulsa **Jugar contra la máquina**. Con negras, Stockfish hace la primera jugada y el tablero se orienta hacia ti. El giro automático por turno se aplica únicamente al modo local.

| Nivel | Comportamiento | Profundidad máxima | Tiempo de cálculo máximo |
| --- | --- | ---: | ---: |
| Fácil | Explora hasta 16 alternativas y comete errores frecuentes | 1 | 200 ms |
| Medio | Explora hasta 10 alternativas, con imprecisiones moderadas | 3 | 350 ms |
| Difícil | Respuesta de Stockfish con Skill Level 8 | 10 | 800 ms |
| Experto | Respuesta de Stockfish con Skill Level 20 | 18 | 1800 ms |

Son perfiles relativos de dificultad, no categorías Elo certificadas. El motor se detiene al alcanzar el primer límite; los tiempos no incluyen la carga inicial. Experto utiliza la fuerza máxima de la edición Lite dentro de esos límites.

Fácil y Medio ya no se debilitan solamente con el nivel interno de Stockfish. El motor evalúa varias jugadas legales mediante MultiPV y la aplicación elige entre ellas con pesos distintos: Fácil admite errores mayores y favorece menos la mejor jugada; Medio mantiene un límite de error menor. Se comparan candidatos de una misma profundidad, prefiriendo iteraciones completas. Los límites usan la evaluación del motor en esa búsqueda breve, no una garantía de fuerza humana. Todas las respuestas se vuelven a validar con Chess.js.

Las piezas se desplazan durante 420 ms mediante animaciones explícitas de origen a destino. Cada pieza conserva su identidad y orden en el DOM; al deshacer durante un movimiento, la animación continúa desde su posición visual actual. El rival espera al menos 650–950 ms, según el nivel, antes de entregar su respuesta para que las jugadas no aparezcan de golpe. Este tiempo incluye el cálculo y se cancela al deshacer, salir, reiniciar o rendirse. Si el sistema solicita movimiento reducido, se desactivan las animaciones.

Durante la partida, **Tamaño del tablero** permite reducir o ampliar el tablero sin desbordar la pantalla. **Rendirse** solicita confirmación; contra la máquina siempre se rinde tu color, incluso si Stockfish está pensando. En una partida local se rinde el color que tiene el turno. El resultado bloquea nuevas jugadas y deshacer, se conserva al recargar y se incluye en el PGN mediante las etiquetas `Result` y `Termination`.

La partida local y la partida contra Stockfish se guardan por separado. **Deshacer** vuelve al turno anterior del humano, retirando también la respuesta de la máquina cuando existe. **Nueva partida** permite cambiar el nivel o el color y solicita confirmar el reemplazo si ya hay movimientos. Al salir del tablero, la búsqueda se cancela y se reanuda cuando vuelves si le toca a Stockfish. Los fallos de carga o cálculo muestran un botón para reintentar.

El motor se descarga desde el mismo servidor de la aplicación cuando necesita jugar, sin CDN ni API externa. Requiere un navegador moderno con WebAssembly. Una búsqueda usa un Worker dedicado que se termina al resolver, deshacer, reiniciar o salir, para que una respuesta antigua nunca afecte otra posición.

## Stack actual

React · TypeScript · Vite · Tailwind CSS · Chess.js · Stockfish.js · Lucide React · Vitest

Las dependencias instaladas se registran en `package.json` y sus versiones exactas en `package-lock.json`. Backend, Socket.IO y Supabase siguen pendientes.

Stockfish.js está fijado en `19.0.0`. Los scripts `predev` y `prebuild` copian únicamente el motor **lite-single** (JS + WASM, unos 1.81 MB), su licencia GPLv3 y la referencia a su fuente desde la dependencia a `public/engine/`. Ese directorio es generado y está excluido de Git; `vite build` lo incluye en `dist/engine/`. El paquete npm contiene también motores grandes, pero no se sirven ni se incluyen en el despliegue. Consulta [los créditos del motor](docs/STOCKFISH.md).

Documentación utilizada: [Vite](https://vite.dev/guide/), [Tailwind con Vite](https://tailwindcss.com/docs/installation/using-vite), [Chess.js](https://jhlywa.github.io/chess.js/).

## Estructura

```text
public/                   Icono de la aplicación
scripts/                  Preparación reproducible del motor
src/
  app/                    Pantallas y navegación inicial
  components/             Piezas SVG y diálogo reutilizable
  features/chess/          Tablero, sesión, reglas y pruebas
  features/computer/       Selector de dificultad, protocolo UCI y Worker
  lib/                    Acceso seguro al almacenamiento local
  styles/                 Tokens visuales, Tailwind y estilos responsive
docs/                     Plan de desarrollo y decisiones
```

Las pantallas se gestionan con estado de React en esta primera entrega. Todavía no tienen rutas URL independientes. El modelo de juego queda separado de la interfaz para facilitar futuras integraciones. `npm test` verifica las reglas, el protocolo UCI, la cancelación, los fallos, deshacer por turno y respuestas legales del motor real en los cuatro niveles.

## Identidad

| Color | Valor |
| --- | --- |
| Obsidian | `#100D15` |
| Midnight | `#1C1625` |
| Royal Purple | `#39274B` |
| Lavender | `#B8A1CD` |
| Ivory | `#EDE5F5` |

Las piezas son SVG propios. Se usan fuentes del sistema, sin solicitudes a servicios de tipografía. La identidad sigue la paleta proporcionada; una integración más precisa con `edjh00` requiere sus recursos visuales de referencia.

## Próximos pasos

Consulta [el plan de desarrollo](docs/ROADMAP.md). El código se mantiene en el repositorio privado [edjh00/Royal_Chess](https://github.com/edjh00/Royal_Chess), en la rama `main`. El despliegue público sigue pendiente. La licencia del código propio todavía no se ha definido; los créditos y la licencia de Stockfish se documentan por separado.
