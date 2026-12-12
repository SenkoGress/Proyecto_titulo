# GesTock - Sistema Inteligente de Gestión de Inventarios & POS Offline-First
> **Repositorio Oficial de Título:** Portafolio de Evidencias de Ingeniería de Software (Metodología RUP)  
> **Proyecto:** GesTock — Plataforma Dual-Core Cloud SaaS & Terminal de Punto de Venta Autónomo

---

## Descarga del instalador

La aplicación de escritorio para Windows se descarga desde las publicaciones del repositorio de trabajo, sin necesidad de cuenta:

**[Descargar GesTock 1.0.9 para Windows](https://github.com/SenkoGress/Proyecto_titulo/releases/latest)** · [descarga directa del instalador](https://github.com/SenkoGress/Proyecto_titulo/releases/download/v1.0.9/GesTock-1.0.9-instalador.exe) (132 MB)

1. Ejecute `GesTock-1.0.9-instalador.exe`. Windows muestra un aviso azul porque el instalador no está firmado: elija «Más información» y luego «Ejecutar de todas formas».
2. En el primer arranque, cree la cuenta de administrador y marque la casilla del catálogo de demostración (25 productos y 5 proveedores).

La aplicación funciona sin configuración adicional: vende, emite boletas con folios provisionales (sin validez ante el SII hasta cargar los folios que autoriza el SII) y cobra con tarjeta en modo simulado. El correo, la lectura de facturas con inteligencia artificial y el ambiente de prueba de las máquinas de pago necesitan los archivos de configuración del local, explicados más abajo.

### Configuración opcional: correo, facturas con IA y máquinas de pago

Tres funciones dependen de servicios externos con credenciales propias, que no viajan en el instalador ni en el repositorio. Se activan con dos archivos en la carpeta de datos de la aplicación:

| Archivo | Plantilla | Qué activa |
| :--- | :--- | :--- |
| `pagos.json` | [`pagos.ejemplo.json`](./FASE%202/Evidencias%20Proyecto/Evidencias%20de%20sistema/Aplicaci%C3%B3n/pagos.ejemplo.json) | El cobro en el ambiente de prueba (*sandbox*) o en las máquinas reales de Transbank, Mercado Pago y SumUp |
| `configuracion.json` | [`configuracion.ejemplo.json`](./FASE%202/Evidencias%20Proyecto/Evidencias%20de%20sistema/Aplicaci%C3%B3n/configuracion.ejemplo.json) | La lectura de facturas fotografiadas o escaneadas (Google Gemini), el envío de correos y la nube propia |

1. En GesTock, abra el menú **Archivo → Carpeta de datos** (es `%APPDATA%\GesTock\datos`).
2. Copie ahí la plantilla y quítele `.ejemplo` del nombre: `pagos.json` o `configuracion.json`.
3. Complete solo los campos que va a usar y guarde. Un campo vacío se ignora.
4. Cierre GesTock y vuelva a abrirlo: los archivos se leen al iniciar.

Para cobrar en el ambiente de prueba de Mercado Pago, sin dinero real, `pagos.json` lleva `PAGOS_MODO` en `sandbox`, el token de prueba en `MP_ACCESS_TOKEN` y `MP_SANDBOX_RESULTADO` en `processed`. Para el correo de Gmail se usa una contraseña de aplicación, no la de la cuenta. El paso a paso de cada máquina está en la [Guía de Máquinas de Pago](./FASE%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n/Guia%20Maquinas%20De%20Pago.docx).

Para usar una nube propia con la aplicación de escritorio, con Docker Desktop abierto y desde la carpeta del repositorio: copie `.env.example` como `.env` y defina en él `PGPASSWORD` (una clave cualquiera) y `JWT_SECRET` (32 caracteres o más), porque Docker Compose los exige aunque solo se levante la base; luego ejecute `docker compose up -d postgres` y ponga la misma `PGPASSWORD` en `configuracion.json`. La base queda disponible solo en el propio equipo.

Sin estos archivos la aplicación igual vende, cobra en modo simulado, lee las facturas en PDF digital con su lector local y avisa que el correo no se envió. Las credenciales nunca se suben al repositorio: quien evalúa el proyecto recibe las de prueba por un enlace privado.

---

## 1. Descripción del Proyecto
**GesTock** es una solución integral de gestión comercial, inventario predictivo y punto de venta (POS) diseñada bajo una arquitectura híbrida **Dual-Core (Cloud SaaS Multi-Tenant y Edge Offline-First)**.

Está orientada al comercio minorista independiente chileno (minimarkets, almacenes de barrio, botillerías y ferreterías), que lleva su inventario y su caja a mano, y responde a tres problemas de su operación diaria:
1. **Ingresar las facturas cuesta horas:** Las facturas de los proveedores se digitan a mano en libretas o planillas, y los errores llegan a los costos, al stock y al margen. GesTock lee el documento con IA multimodal (*Google Gemini AI Studio*), propone los ítems, costos, impuestos y precios de venta, y una persona los revisa y confirma.
2. **El stock registrado no es el de la góndola:** Los quiebres se descubren cuando el cliente pide el producto y las mermas por vencimiento pasan sin detectarse. GesTock lleva el inventario por lote, con semáforo de vencimientos y salida FEFO (*D.S. 977/96 MINSAL*), y avisa por correo lo que hay que reponer según la demanda real.
3. **La venta se anota, pero las cuentas se rehacen a mano:** El local lleva registro escrito de lo que vende, pero cuadrar la caja y conocer el margen exige sumar al final del día. GesTock muestra en un panel las ventas, la ganancia estimada y lo cobrado por cada medio de pago, y cierra la caja con arqueo ciego por denominación.

La operación se guarda primero en el equipo del local (SQLite), de modo que la caja sigue vendiendo sin internet y sube lo pendiente a la nube (*PostgreSQL 16*) al sincronizar. El sistema aplica la Ley de Redondeo en efectivo (Ley N° 20.956) y arma las boletas, facturas, guías y notas de crédito con el formato del SII; sin el certificado digital y los folios autorizados del comercio, los documentos llevan folio provisional y no se envían.

---

## 2. Tecnologías Utilizadas
| Capa / Dominio | Tecnologías y Librerías | Propósito en la Solución |
| :--- | :--- | :--- |
| **Backend API** | Node.js 22.13 o superior (24 recomendado), Express.js 4, TypeScript 5.8 | Arquitectura modular desacoplada por casos de uso y middlewares de seguridad. |
| **Ciberseguridad** | `jsonwebtoken` (^9.0), `bcryptjs` (^3.0), `helmet`, CORS dinámico | Autenticación basada en tokens JWT (24h), hash de contraseñas con salt rounds 10 (60 caracteres), RBAC y sanitización SQL. |
| **Frontend SPA** | React 19, TypeScript, Vite 8, Material UI 9, React Router 8, Zustand, TanStack Query | Interfaz de punto de venta en modo visual y modo técnico, inventario, caja, recepción de mercadería y administración. |
| **Aplicación de escritorio** | Electron 44, electron-builder (instalador NSIS) | Programa instalable para Windows; los datos del local viven en una carpeta aparte que la reinstalación no toca. |
| **Persistencia Dual** | PostgreSQL 16 (nube) y SQLite mediante `node:sqlite` (caja) | Modelo dual de 30 tablas más la tabla de control `_migrations`, con integridad referencial y banderas `is_dirty` para la sincronización. |
| **Inteligencia Artificial** | Google Gemini AI Studio API (Flash / Vision) | Extracción OCR estructurada de facturas de compra y normalización de catálogos. |
| **Pasarelas de Pago** | Sandbox Transbank Webpay Plus, Mercado Pago, SumUp | Simulación de cobros con tarjeta y prevención de doble tributación (Res. Exenta N° 176). |
| **Testing Automatizado** | Jest 29, `ts-jest`, `pg-mem`, Vitest | **1.102 pruebas automatizadas**: 403 unitarias en 33 suites y 278 de integración en 26 suites (más 1 omitida, que necesita PostgreSQL real), medidas el 01-12-2026, y 421 de interfaz en 53 archivos, medidas el 12-12-2026. Se suman 119 comprobaciones de extremo a extremo y 7 escenarios de rendimiento con percentiles. |
| **DevOps & Despliegue** | Docker, Docker Compose, Git / GitHub | Empaquetado en contenedores y control de versiones centralizado. |

---

## 3. Estructura de Evidencias del Repositorio

El repositorio organiza las entregas y artefactos conforme a las fases del ciclo de vida RUP:

```text
Proyecto_titulo/
├── FASE 1/
│   ├── Diagramas/                         # Modelado UML completo de la arquitectura base
│   │   ├── diagrama de casos de uso.png
│   │   ├── diagrama de clases.png
│   │   ├── diagrama de componentes.png
│   │   ├── diagrama de comunicacion.png
│   │   ├── Diagrama de Despliegue.png
│   │   ├── diagrama de secuencia.png
│   │   ├── logica.png
│   │   └── modelo_relacional.png
│   ├── Evidencias Grupales/               # Guías de definición de proyecto (1.5)
│   └── Evidencias Individuales/           # Diarios de reflexión y autoevaluación Fase 1
├── FASE 2/
│   ├── Evidencias Proyecto/
│   │   ├── Evidencias de sistema/
│   │   │   ├── Aplicación/
│   │   │   │   ├── Backend/               # Código fuente y pruebas de la API REST (Express/TS)
│   │   │   │   ├── Frontend/              # Código fuente y pruebas de la interfaz (React 19/Vite)
│   │   │   │   ├── Escritorio/            # Proceso principal de la aplicación Electron
│   │   │   │   ├── Dockerfile
│   │   │   │   └── docker-compose.yml
│   │   │   └── Base de datos/
│   │   │       ├── Migraciones SQLite/     # Esquema del terminal del local (001 a 024)
│   │   │       ├── Migraciones PostgreSQL/ # Esquema de la nube (001 a 024)
│   │   │       ├── Diagramas/              # Diagramas entidad-relación
│   │   │       └── Semillas/               # Catálogo de demostración
│   │   └── Evidencias de documentación/
│   │       ├── Arquitectura Sistema.docx  # Documento de Arquitectura de Software (DAS 4+1)
│   │       ├── Manual De Funcionalidades.docx
│   │       ├── Plan De Pruebas.docx       # y el resto de los documentos formales
│   │       ├── Diagramas/                 # Diagrama entidad-relación completo y general
│   │       ├── Pruebas.md                 # Qué mide cada tipo de prueba y cómo se ejecuta
│   │       ├── Pruebas Unitarias/         # Scripts de prueba del backend y de la interfaz
│   │       ├── Pruebas De Integracion/    # El servidor completo con su base de datos
│   │       ├── Pruebas De Rendimiento/    # Batería de carga y sus informes fechados
│   │       └── Pruebas De Seguridad/      # Autenticación, roles y aislamiento por comercio
│   ├── Evidencias Individuales/           # Diarios de reflexión (2.1) y autoevaluación (2.2)
│   └── Evidencias Grupales/
└── FASE 3/
    ├── Evidencias Grupales/               # Presentación Final del proyecto.pptx (defensa)
    └── Evidencias Individuales/
```

> **Acceso a Diagramas UML:** Todos los diagramas de ingeniería de software se encuentran disponibles en la carpeta [`FASE 1/Diagramas`](./FASE%201/Diagramas).  
> **Documento de Arquitectura:** El DAS oficial se encuentra en [`FASE 2/Evidencias Proyecto/Evidencias de documentación/Arquitectura Sistema.docx`](./FASE%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n/Arquitectura%20Sistema.docx).
> **Modelo de Datos:** El diagrama entidad-relación está en [`FASE 2/Evidencias Proyecto/Evidencias de documentación/Diagramas`](./FASE%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n/Diagramas).

---

## 4. Instrucciones para Ejecutar el Proyecto Localmente

### Opción A: Ejecución desde este Repositorio (`Proyecto_titulo`)

La copia del código en las evidencias sirve para revisarlo y para levantar el sistema. En Windows conviene clonar en una ruta corta, por ejemplo `C:\GesTock`: las rutas de las evidencias son largas y Windows no admite archivos con una ruta total de más de 260 caracteres. Las pruebas automatizadas se corren desde el repositorio de desarrollo (Opción B), porque dependen de su estructura de carpetas.

#### 1. Backend API (Servidor Express & Base de Datos)
```bash
# 1. Navegar al directorio del Backend
cd "FASE 2/Evidencias Proyecto/Evidencias de sistema/Aplicación/Backend"

# 2. Configurar variables de entorno
cp .env.example .env

# 3. Instalar dependencias
npm install

# 4. Iniciar el servidor en modo desarrollo (compilación TS en memoria)
npx ts-node src/index.ts
```
*El servidor arrancará en `http://localhost:3000` e inicializará automáticamente el motor local SQLite con la siembra de datos demo. Se entra con `admin@gestock.cl` / `admin123` o `cajero@gestock.cl` / `cajero123`.*

#### 2. Frontend SPA (Punto de Venta React 19)
```bash
# 1. En una nueva terminal, navegar al directorio del Frontend
cd "FASE 2/Evidencias Proyecto/Evidencias de sistema/Aplicación/Frontend"

# 2. Configurar variables de entorno
cp .env.example .env

# 3. Instalar dependencias
npm install

# 4. Iniciar el servidor de desarrollo Vite
npm run dev
```
*La interfaz gráfica interactiva quedará disponible en `http://localhost:5173`.*

#### 3. Ejecución de Pruebas Automatizadas
Desde el repositorio de desarrollo (`GesTock`), después de `npm install`:
```bash

# Ejecutar las 278 pruebas de integración (26 suites) sobre pg-mem
npm test

# Ejecutar las 403 pruebas unitarias de algoritmos, RBAC y seguridad (33 suites)
npm run test:unit
```
*Resultado de la última corrida, el 01-12-2026: 403 unitarias y 278 de integración aprobadas, sin fallas.*

Los cuatro tipos de prueba tienen su carpeta en [`Evidencias de documentación`](./FASE%202/Evidencias%20Proyecto/Evidencias%20de%20documentaci%C3%B3n), y el `Plan De Pruebas.docx` declara el orden, lo esperado y el resultado de cada uno:

| Tipo | Carpeta | Qué verifica |
| :--- | :--- | :--- |
| **Unitarias** | `Pruebas Unitarias/` | Reglas de negocio y componentes, sin base de datos ni red |
| **Integración** | `Pruebas De Integracion/` | Rutas, transacciones y sincronización con su base de datos |
| **Rendimiento** | `Pruebas De Rendimiento/` | Latencia y caudal bajo carga fija, con percentiles |
| **Seguridad** | `Pruebas De Seguridad/` | Autenticación, control de acceso por rol y aislamiento entre comercios; corren dentro de las dos primeras |

Para correr la integración contra un PostgreSQL real, con el contenedor levantado, se define `USE_REAL_PG=true`. Las pruebas usan su propia base, `gestock_test_db`, que se crea sola: nunca escriben en la base de la nube.

---

### Opción B: Ejecución desde el Repositorio de Desarrollo (`GesTock`)

Si se desea clonar y ejecutar el repositorio de trabajo continuo con soporte Docker:
```bash
# 1. Clonar el repositorio
git clone https://github.com/Kreiros/GesTock.git
cd GesTock

# 2. Variables de entorno: copiar la plantilla y completar en .env, antes de levantar,
#    las cuatro que el contenedor exige (corre en modo produccion):
#      PGPASSWORD=             una clave cualquiera para la base de la nube
#      JWT_SECRET=             32 caracteres o mas, distinta a la de ejemplo
#      INITIAL_ADMIN_EMAIL=    el correo de la primera cuenta de administrador
#      INITIAL_ADMIN_PASSWORD= su clave, de 8 caracteres o mas
cp .env.example .env

# 3. Levantar entorno completo con Docker Compose (PostgreSQL + Backend API)
docker compose up --build
```
*Disponible en `http://localhost:3000/`, con la cuenta definida en `INITIAL_ADMIN_EMAIL`.* *Sin `PGPASSWORD` Docker Compose se detiene; con el `JWT_SECRET` de ejemplo el servidor no arranca; y sin la cuenta inicial no hay con qué entrar, porque en producción no se crean las cuentas de prueba.*

---

## 5. Parámetros de Acceso y Credenciales de Prueba

| Parámetro | Valor Preconfigurado / Endpoint | Descripción |
| :--- | :--- | :--- |
| **Frontend SPA (Vite)** | `http://localhost:5173/` | Interfaz gráfica moderna (React 19 + POS táctil) |
| **Backend API / POS Directo** | `http://localhost:3000/` | Servidor REST y vista directa de caja |
| **Sonda de Salud (Healthcheck)** | `http://localhost:3000/health` | Estado del Circuit Breaker, SQLite y Postgres |
| **Catálogo de Servicios API** | `http://localhost:3000/api` | Lista de endpoints expuestos |
| **Usuario Administrador** | `admin@gestock.cl` | Cuenta de prueba con rol de administración general, solo fuera de producción |
| **Contraseña Administrador** | `admin123` | Cifrada con Bcrypt work factor 10 (hash 60 caracteres) |
| **Usuario Cajero** | `cajero@gestock.cl` | Cuenta de prueba con rol de cajero (caja, cierre de caja, inventario, ventas y notificaciones), solo fuera de producción |
| **Contraseña Cajero** | `cajero123` | Cifrada con Bcrypt work factor 10 (hash 60 caracteres) |
| **Tenant ID de Prueba** | `00000000-0000-0000-0000-000000000001` | Comercio demo (*Almacén Don Tito*) |
| **Clave para integraciones** | Variable `API_KEY` (opcional) | Si se define, toda petición con cabecera `X-API-Key` debe traer ese valor |
| **Producción** | Sin cuentas de prueba | La aplicación de escritorio crea el administrador en el primer inicio |

---

## 6. Integrantes del Equipo y Roles

| Integrante | Rol en el Proyecto | Responsabilidades Principales |
| :--- | :--- | :--- |
| **Pino, Marcelo** | Líder de Proyecto / Arquitectura & Backend Developer | Diseño de arquitectura Dual-Core, persistencia híbrida (PostgreSQL/SQLite), Circuit Breaker, seguridad JWT/Bcrypt, cumplimiento SII/DTE, testing y liderazgo técnico. |
| **Miranda, David** | Desarrollador Frontend / Diseñador UX-UI | Diseño de interfaces, SPA en React con modo visual y técnico, experiencia de usuario en mostrador, pruebas de interfaz y de extremo a extremo. |

---

## 7. Metodología de Trabajo (RUP)

El proyecto se desarrolla bajo el marco de **RUP (Rational Unified Process)**, con un enfoque iterativo e incremental orientado a la arquitectura y mitigación temprana de riesgos. Es la única metodología del proyecto. Los documentos Product Backlog, Sprint Backlog, Definition of Done y Retrospectivas son artefactos de RUP con su nombre de uso común: la Lista de Requisitos Priorizada, el Plan de Iteración, los Criterios de Aceptación y la Evaluación de Iteración. La equivalencia y la elección de RUP frente a Cascada y Scrum están en la guía 1.5 de la Fase 1.

- **Incepción y Elaboración (Fase 1 - 20%):** Definición de la visión, justificación económica (*Business Case*), especificación de requisitos y diseño de la arquitectura base. Se elaboraron los artefactos UML (Casos de Uso, Clases, Componentes, Despliegue, Secuencia) y el modelo entidad-relación inicial.
- **Construcción (Fase 2 - 50%):** Implementación técnica modular del software. Desarrollo del Backend API con persistencia dual (30 tablas persistentes), autenticación criptográfica JWT/Bcrypt, interfaz React 19, integración de IA Gemini OCR para facturas, simulación de pasarelas de pago y acreditación de calidad mediante **1.102 pruebas automatizadas** (403 unitarias, 278 de integración y 421 de interfaz), 119 comprobaciones de extremo a extremo y 7 escenarios de rendimiento con percentiles.
- **Transición (Fase 3 - 30%):** Despliegue del MVP, ejecución del plan de pruebas y de las pruebas de rendimiento, documentación de usuario, manuales de instalación y preparación de la defensa de título ante la comisión evaluadora.

---

## 8. Arquitectura de la Solución

La solución adopta el patrón arquitectónico **Dual-Core Híbrido Desacoplado**:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                       ARQUITECTURA DUAL-CORE GESTOCK                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  [ TERMINAL DE VENTA / BORDE ]               [ NUBE SAAS CENTRALIZADA ]     │
│  ┌─────────────────────────┐                 ┌───────────────────────────┐  │
│  │    React 19 SPA POS     │                 │   Panel Administrativo    │  │
│  │   (:5173 / Localhost)   │                 │   Multi-Tenant Cloud      │  │
│  └───────────┬─────────────┘                 └─────────────┬─────────────┘  │
│              │ HTTP REST                                   │ HTTP REST      │
│              ▼                                             ▼                │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                     API REST BACKEND (Express / TS)                   │  │
│  │              Circuit Breaker & Exponential Backoff                    │  │
│  └───────────┬─────────────────────────────────────────────┬─────────────┘  │
│              │ Local, sin esperar a la nube                │ TCP Cloud      │
│              ▼                                             ▼                │
│  ┌─────────────────────────┐   Sincronización al pedirla ┌─────────────────┐│
│  │    SQLite 3 (Borde)     │ ◄─────────────────────────► │  PostgreSQL 16  ││
│  │  29 Tablas (is_dirty)   │  (ventas, catálogo, fotos)  │  (Cloud SaaS)   ││
│  └─────────────────────────┘                             └─────────────────┘│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

1. **Capa Cloud SaaS (PostgreSQL 16):** Gestión centralizada multi-tenant, catálogos maestros, analítica de inventario y respaldo tributario formal.
2. **Capa Borde / POS Local (SQLite):** Persistencia espejo con integridad referencial y banderas `is_dirty`, que permite cobrar sin internet. La venta se resuelve en el servidor local con una mediana de 4 ms (batería de rendimiento del 07-11-2026); con la base en un disco de estado sólido, el percentil 95 queda entre 5 y 8 ms, dentro de la referencia de 15 ms. En un disco mecánico cada confirmación de escritura espera el giro del disco y la venta sube a 400 ms, por lo que el disco de estado sólido se declara como requisito de hardware de la caja.
3. **Circuit Breaker & Resiliencia:** Cuando la nube no responde, el *Circuit Breaker* deja de consultarla por un periodo y responde de inmediato que no está disponible, de modo que la caja sigue en SQLite sin esperar un tiempo de espera de red.
4. **Seguridad y Cumplimiento Normativo:** Aislamiento multi-tenant por discriminador `tenant_id` en cada consulta, con el comercio de la sesión aplicado aunque la petición no lo declare, contraseñas con hash Bcrypt (60 caracteres), tokens JWT (24h), desglose de IVA (19%), Ley de Redondeo (Ley N° 20.956) y correlatividad DTE ante el SII.

---

### Sección de Innovación
- **¿Qué problema resuelve?** Erradica las pérdidas económicas y detenciones de caja en el comercio de barrio por cortes de internet, eliminando al mismo tiempo la digitación manual de facturas de proveedores y los descuadres de dinero.
- **¿Qué hace diferente a la solución?** Vender sin internet sin perder ventas, junto con el ingreso de facturas por IA multimodal (Gemini), el alta de productos por código de barras con Open Food Facts y la adaptación a las leyes chilenas (redondeo, DTE, FEFO).
- **¿Qué valor agrega?** Mantiene la caja operando aunque se caiga internet, reduce la digitación de facturas de proveedores y ayuda a cumplir las obligaciones tributarias y sanitarias del comercio independiente. El detalle de lo implementado y verificado está en `Innovacion.docx`.
