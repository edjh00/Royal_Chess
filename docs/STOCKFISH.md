# Motor de Royal Chess

Royal Chess utiliza **Stockfish.js 19.0.0**, mantenido por Nathan Rugg y colaboradores, basado en Stockfish. Se distribuyen sin modificaciones los archivos `stockfish-19-lite-single.js` y `stockfish-19-lite-single.wasm` de la dependencia npm fijada en el lockfile.

- Proyecto: <https://github.com/nmrugg/stockfish.js>
- Versión: <https://github.com/nmrugg/stockfish.js/tree/v19.0.0>
- Fuente identificada por `gitHead` del paquete npm: <https://github.com/nmrugg/stockfish.js/tree/54fde71d90c7c403964f6cacef48f7bbec495df1>
- Archivo de esa fuente: <https://github.com/nmrugg/stockfish.js/archive/54fde71d90c7c403964f6cacef48f7bbec495df1.tar.gz>
- Licencia del motor: GNU GPL versión 3; el texto completo se copia desde `node_modules/stockfish/Copying.txt` a `public/engine/COPYING.txt` y `dist/engine/COPYING.txt` al compilar.

La interfaz de configuración enlaza la licencia y la fuente. `engine/SOURCE.txt`, incluido en cada compilación, conserva las referencias. Para reconstruir el motor, sigue el README y `build.js` de esa fuente; la variante se selecciona con `node build.js --single-threaded --lite` y requiere el entorno Emscripten especificado por el proyecto.

El motor se comunica por mensajes UCI con un Worker clásico. La versión de un solo hilo no necesita SharedArrayBuffer ni cabeceras de aislamiento de origen. Tanto JS como WASM se sirven desde el origen de Royal Chess; no se envían posiciones a terceros.

Mantén estos avisos, la licencia y el acceso al código fuente correspondiente al distribuir el motor. La licencia del código propio de Royal Chess sigue pendiente de decisión antes de publicar el proyecto.
