# Pruebas de rendimiento

Mide el desempeño del backend bajo carga fija y deja el informe escrito en `reportes/`.

En esta carpeta de evidencias los tres informes están en `Informes/`, pasados a Word: son la
transcripción literal del texto que emite el ejecutor, con su misma alineación y sin acentos. El
ejecutor (`ejecutar.mjs`) vive en el código del proyecto, en `tests_rendimiento/`, y es el mismo
archivo que está copiado acá.

```bash
npm run dev              # en una consola: el backend que se va a medir
npm run test:rendimiento # en otra: la carga
```

## Qué mide y qué no

Cada escenario declara el requisito no funcional al que responde y su desempeño de referencia
(documento de arquitectura, `docs/arquitectura_sistema.docx`, sección 3.1). Se informa p50, p95, p99, máximo y operaciones por
segundo, y el p95 se compara con la referencia.

Lo que se assertea es distinto de lo que se mide. Un umbral de milisegundos dentro de una prueba
verifica la máquina que la corre, no el código: la batería funcional tenía ocho aserciones así y una
fallaba en el equipo de un integrante y pasaba en el del otro sobre el mismo código. Aquí la corrida
falla solo por un error de la operación o por un máximo sobre el tope de regresión de 10 segundos,
que no mide desempeño sino que detecta algo colgado. Un escenario marcado `SOBRE` queda registrado
en el informe para explicarlo, no para dar la corrida por fallada.

Las 20 primeras llamadas se descartan: miden la compilación en caliente y el primer llenado de
caché, no el sistema en régimen.

## La venta transaccional

El escenario de `POST /pos/checkout` registra ventas reales y descuenta existencias, así que está
apagado por omisión. Para medirlo, contra una copia desechable de la base, en PowerShell:

```powershell
# Detener el backend antes de copiar. La base trabaja en modo WAL: el .sqlite solo no lleva las
# escrituras recientes, que viven en -wal y -shm hasta el siguiente punto de control.
$copia = Join-Path $env:TEMP 'rendimiento'
New-Item -ItemType Directory -Force $copia | Out-Null
Copy-Item data\gestock_local_pos.sqlite* $copia

# Consola 1: el backend sobre la copia
$env:SQLITE_DB_PATH = Join-Path $copia 'gestock_local_pos.sqlite'; npm run dev

# Consola 2: la carga con el escenario de venta
$env:GESTOCK_REND_ESCRITURA = 'true'; npm run test:rendimiento
```

Las latencias de venta se informan dos veces: la que mide el cliente, que incluye el viaje HTTP, y
la que declara el propio servidor (`En servidor`). El límite de RNF-REND-01 se compara con la
segunda.

## Variables

| Variable | Omisión | Para qué |
|---|---|---|
| `GESTOCK_URL` | `http://localhost:3000` | backend a medir |
| `GESTOCK_TENANT` | tenant de demostración | comercio sobre el que se mide |
| `GESTOCK_REND_ESCRITURA` | `false` | habilita el escenario de venta |
| `SQLITE_DB_PATH` | `data/gestock_local_pos.sqlite` | base que se consulta para medir el índice |

## Lo que queda fuera

El tiempo de respuesta de la API en la nube (RNF-REND-03 sobre PostgreSQL) necesita el contenedor
levantado: sin él, los escenarios de lectura miden el camino local sobre SQLite, que es el que
atiende el mostrador. La emisión criptográfica de documentos (RNF-REND-04) no se mide todavía,
porque exige folios CAF cargados.
