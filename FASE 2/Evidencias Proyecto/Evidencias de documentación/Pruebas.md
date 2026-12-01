# Pruebas del sistema

Los cuatro tipos de prueba que declara el Plan De Pruebas, cada uno en su carpeta. Los archivos
son copia de los que viven en el codigo, en `Evidencias de sistema/Aplicacion/`.

| Carpeta | Que contiene | Archivos |
|---|---|---|
| `Pruebas Unitarias/` | Reglas de negocio aisladas, sin base de datos ni red. Backend y Frontend | 87 |
| `Pruebas De Integracion/` | El servidor completo contra una base real: rutas, transacciones y sincronizacion | 26 |
| `Pruebas De Rendimiento/` | Carga fija sobre el servidor, con sus informes fechados | 5 |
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
del 8, el 13 y el 16 de noviembre de 2026.

**Seguridad.** Validacion del comercio en cada peticion, autenticacion por clave y por token,
control de acceso por rol (el cajero recibe 403 en las rutas del administrador) y saneamiento de
los mensajes de error para que no expongan nombres de tablas.
