# Biblioteca MVH

Esta copia es una propuesta local. El examen original se conserva en `examen-completo-de-lenguajes.html` y `index.html` contiene la biblioteca.

## Vista previa en esta computadora

Con Node.js instalado, ejecutar `npm run preview` y abrir `http://127.0.0.1:4173/`. La vista previa usa el servidor local incluido y muestra las tarjetas de los archivos HTML que hay en la raíz del proyecto.

## Pruebas

Ejecutar `npm ci` una vez y después `npm test`. Las pruebas recorren el inventario, el examen, el catálogo y el servidor local. Playwright utiliza Chrome en `/usr/bin/google-chrome`; se puede indicar otra ubicación con la variable `CHROME_PATH`. Para comprobar que el inventario detecta una función eliminada, ejecutar `MVH_DEMUESTRA_FALLO=1 npm test`. Esta demostración quita el enlace de Cursos MV² solo de una copia temporal y debe fallar con el número 158.

## Publicación posterior

El flujo incluido ejecuta las pruebas antes de publicar. Para utilizarlo, la fuente de publicación de Pages debe configurarse en **GitHub Actions** cuando se autorice la subida. GitHub crea la tarjeta de cada archivo `.html` o `.htm` que se agregue a la raíz de la rama `main`, salvo el índice. Usa un nombre distinto para cada archivo, por ejemplo `examen-historia.html`, y prepara el archivo como HTML autónomo si quieres subir solo uno. Después del despliegue, aparecerá automáticamente. Las portadas se generan automáticamente con colores y formas a partir del nombre del archivo. Cada archivo conserva su diseño al buscar o actualizar la página.

El flujo de publicación genera el catálogo a partir de los archivos que se publican, de forma que cada tarjeta corresponda a un archivo incluido en el mismo despliegue. El enlace actual de la raíz abrirá la biblioteca y la tarjeta llevará al examen de Lenguajes.
