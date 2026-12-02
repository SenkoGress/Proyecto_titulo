# Pruebas del sistema

Los cuatro tipos de prueba que declara el Plan De Pruebas, cada uno en su carpeta. Los archivos
son copia de los que viven en el codigo, en `Evidencias de sistema/Aplicacion/`.

| Carpeta | Que contiene | Archivos |
|---|---|---|
| `Pruebas Unitarias/` | Reglas de negocio aisladas, sin base de datos ni red. Backend y Frontend | 86 |
| `Pruebas De Integracion/` | El servidor completo contra una base real: rutas, transacciones y sincronizacion | 26 |
| `Pruebas De Rendimiento/` | Carga fija sobre el servidor, con sus tres informes fechados en Word | 5 |
| `Pruebas De Seguridad/` | Autenticacion, control de acceso por rol y aislamiento entre comercios | 3 |

## Como se ejecutan

```bash
npm run test:unit          # unitarias
npm test                   # integracion
npm run test:rendimiento   # rendimiento (con el servidor levantado en otra consola)
```

Las de seguridad corren dentro de las dos primeras baterias: estan copiadas aparte para que se
vean, no son una bateria separada.

## Que mide cada una

**Unitarias.** Lo que se puede comprobar sin levantar nada: el redondeo de la Ley 20.956, el
desglose del IVA y del impuesto adicional, el punto de reposicion, el timbre electronico, las
fechas de vencimiento y el comportamiento de las pantallas.

**Integracion.** El servidor con su base: emision de documentos tributarios y su validacion contra
los esquemas oficiales del SII, cuadratura de la caja, devoluciones, sincronizacion con la nube y
las pasarelas de pago.

**Rendimiento.** Informa p50, p95, p99, maximo y operaciones por segundo, y compara el p95 con el
desempeno de referencia declarado en `Arquitectura Sistema.docx`, seccion 3.1. Hay tres informes,
del 8, el 13 y el 16 de noviembre de 2026, en `Informes/` y en formato Word: son la transcripcion
literal de lo que escribe el ejecutor, que en el codigo deja el texto en `tests_rendimiento/reportes/`.

**Seguridad.** Validacion del comercio en cada peticion, autenticacion por clave y por token,
control de acceso por rol (el cajero recibe 403 en las rutas del administrador) y saneamiento de
los mensajes de error para que no expongan nombres de tablas.

## Donde vive cada cosa

Las cuatro carpetas estan al mismo nivel, y el rendimiento ya no esta repetido: antes su carpeta
tambien colgaba de `Evidencias de sistema/Aplicacion/Backend/tests_rendimiento`, donde habia que ir
a buscarla, y esa copia se retiro para que la bateria tenga un solo lugar. El ejecutor sigue
viviendo en el codigo del proyecto, en `tests_rendimiento/`.

Las copias se revisan contra el codigo: el archivo `market_trend_source.unit.test.ts` se retiro
porque su modulo se dio de baja en el servidor y la prueba ya no existe en el proyecto.
