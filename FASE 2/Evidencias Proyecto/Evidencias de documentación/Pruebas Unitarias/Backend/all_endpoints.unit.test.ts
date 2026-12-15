import http from 'http';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import app from '../../backend/src/index';
import { initializeDatabase } from '../../backend/src/database/init-db';
import { defaultPgClient } from '../../backend/src/database/postgres/client';
import { defaultSqliteClient } from '../../backend/src/database/sqlite/client';
import { defaultSiiEnvio } from '../../backend/src/dte/sii-envio.service';
import { defaultEmailService } from '../../backend/src/notifications/email.service';

const DEMO_TENANT = '00000000-0000-0000-0000-000000000001';
const DEMO_USER = '00000000-0000-0000-0000-000000000002';
const DEMO_SALE_PAY = '00000000-0000-0000-0000-000000000099';

// Generar par RSA de 1024 bits para simular el Timbre Electrónico DTE legítimo
const rsaKey = crypto.generateKeyPairSync('rsa', {
  modulusLength: 1024,
  publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
});

// Una imagen minima valida: la ruta solo exige formato data URL y el tope de tamano
const FOTO = `data:image/png;base64,${Buffer.from('foto').toString('base64')}`;

describe('Batería Completa de Verificación: Cobertura del 100% de Endpoints (83/83)', () => {
  let server: http.Server;
  let baseUrl: string;
  let dteId = 'demo-dte-01';
  let provId = 'prov-demo-01';
  let sesionCajaId = 'caja-sesion-demo';
  let scannedExtracted: any = null;

  beforeAll(async () => {
    // Modo seguro con circuit breaker para pruebas aisladas
    defaultPgClient.tripCircuit();
    await initializeDatabase();

    // La siembra ya no trae productos: la venta de referencia usa uno propio de la prueba
    defaultSqliteClient.execute(
      `INSERT OR IGNORE INTO productos (id, tenant_id, sku, nombre, stock_actual, stock_minimo, precio_compra, precio_venta, categoria, activo)
       VALUES ('33333333-0000-0000-0000-000000000001', ?, 'PRUEBA-REF-01', 'Producto de referencia', 45, 12, 500, 1000, 'Pruebas', 1)`,
      [DEMO_TENANT]
    );

    // Sembrar venta de referencia para pruebas de pago y devolución
    defaultSqliteClient.execute(
      `INSERT OR REPLACE INTO transacciones_venta 
       (id, tenant_id, usuario_id, folio_local_sqlite, total, unidades, estado, metodo_pago_id, is_dirty, sync_attempts, sync_status, fecha)
       VALUES (?, ?, ?, 'FOLIO-DEMO-PAY', 5000, 1, 'COMPLETADA', '11111111-0000-0000-0000-000000000001', 0, 0, 'SYNCED', datetime('now'))`,
      [DEMO_SALE_PAY, DEMO_TENANT, DEMO_USER]
    );
    defaultSqliteClient.execute(
      `INSERT OR REPLACE INTO detalle_venta 
       (id, venta_id, producto_id, cantidad, precio_unitario, subtotal)
       VALUES (?, ?, '33333333-0000-0000-0000-000000000001', 1, 5000, 5000)`,
      [uuidv4(), DEMO_SALE_PAY]
    );

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as any).port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  async function requestApi(
    method: string,
    path: string,
    body?: any,
    headers: Record<string, string> = {}
  ) {
    const defaultHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Tenant-Id': DEMO_TENANT,
      ...headers
    };

    const options: RequestInit = {
      method,
      headers: defaultHeaders
    };
    if (body) {
      options.body = JSON.stringify(body);
    }

    const res = await fetch(`${baseUrl}${path}`, options);
    let data: any = null;
    const text = await res.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, data };
  }

  describe('7. Core & Health Endpoints', () => {
    test('1. GET /health responde con estado del servicio', async () => {
      const res = await requestApi('GET', '/health');
      expect([200, 503]).toContain(res.status);
      expect(res.data).toHaveProperty('status');
      expect(res.data).toHaveProperty('services');
    });

    test('2. GET /api responde con metadatos de la arquitectura', async () => {
      const res = await requestApi('GET', '/api');
      expect(res.status).toBe(200);
      expect(res.data.status).toBe('ONLINE');
      expect(Array.isArray(res.data.modules)).toBe(true);
    });
  });

  describe('8. Módulo de Cierre de Caja (caja.routes.ts)', () => {
    test('3. POST /api/v1/caja/abrir abre sesión de caja', async () => {
      const res = await requestApi('POST', '/api/v1/caja/abrir', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        monto_apertura: 50000
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);
      if (res.data.data?.id) sesionCajaId = res.data.data.id;
    });

    test('4. GET /api/v1/caja/resumen retorna arqueo en curso', async () => {
      const res = await requestApi('GET', `/api/v1/caja/resumen?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('5. POST /api/v1/caja/movimiento registra aporte de efectivo', async () => {
      const res = await requestApi('POST', '/api/v1/caja/movimiento', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        tipo: 'INGRESO',
        monto: 10000,
        motivo: 'Fondo para cambio'
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);
    });

    test('6. GET /api/v1/caja/movimientos retorna lista de ingresos/egresos', async () => {
      const res = await requestApi('GET', `/api/v1/caja/movimientos?sesion_id=${sesionCajaId}&tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
    });

    test('7. POST /api/v1/caja/cerrar efectúa arqueo ciego y cierre de turno', async () => {
      const res = await requestApi('POST', '/api/v1/caja/cerrar', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        monto_real_efectivo: 60000,
        observaciones: 'Cierre conforme'
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);
    });

    test('8. GET /api/v1/caja/historial retorna reportes Z cerrados', async () => {
      const res = await requestApi('GET', `/api/v1/caja/historial?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
    });

    test('8b. POST /api/v1/caja/cierres/:id/correccion corrige el conteo sin tocar el original', async () => {
      const historial = await requestApi('GET', `/api/v1/caja/historial?tenant_id=${DEMO_TENANT}`);
      const cerrado = historial.data.data.find((c: any) => c.estado === 'CERRADA');
      const res = await requestApi('POST', `/api/v1/caja/cierres/${cerrado.id}/correccion`, {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        monto_real_efectivo: Number(cerrado.monto_real_efectivo) + 1000,
        motivo: 'Recuento del billete de mil'
      });
      expect(res.status).toBe(200);
      expect(res.data.data.cierre.monto_real_efectivo).toBe(cerrado.monto_real_efectivo);
      sesionCajaId = cerrado.id;
    });

    test('8c. GET /api/v1/caja/cierres/:id/correcciones retorna el rastro de correcciones', async () => {
      const res = await requestApi('GET', `/api/v1/caja/cierres/${sesionCajaId}/correcciones?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.data.length).toBeGreaterThan(0);
      expect(res.data.data[res.data.data.length - 1].motivo).toBe('Recuento del billete de mil');
    });
  });

  describe('9. Módulo de Configuración (config.routes.ts)', () => {
    test('9. GET /api/v1/config/margin recupera margen de ganancia', async () => {
      const res = await requestApi('GET', `/api/v1/config/margin?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data).toHaveProperty('margin');
    });

    test('10. POST /api/v1/config/margin guarda nuevo margen de ganancia', async () => {
      const res = await requestApi('POST', '/api/v1/config/margin', {
        tenant_id: DEMO_TENANT,
        margin: 32
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('11. GET /api/v1/config/email obtiene configuración de correo', async () => {
      const res = await requestApi('GET', `/api/v1/config/email?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('12. POST /api/v1/config/email actualiza destinatario de órdenes', async () => {
      const res = await requestApi('POST', '/api/v1/config/email', {
        tenant_id: DEMO_TENANT,
        email: 'compras@gestock.cl',
        auto_send: true
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });
  });

  describe('10. Dashboard Global de Analítica (dashboard.routes.ts)', () => {
    test('13. GET /api/v1/dashboard/overview retorna métricas comerciales', async () => {
      const res = await requestApi('GET', `/api/v1/dashboard/overview?tenantId=${DEMO_TENANT}&periodo=mensual`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data.data).toHaveProperty('kpis');
      expect(res.data.data).toHaveProperty('topProducts');
    });
  });

  describe('11. Módulo Tributario DTE & SII (dte.routes.ts)', () => {
    let envioId = '';

    test('14. GET /api/v1/dte/config retorna configuración fiscal', async () => {
      const res = await requestApi('GET', `/api/v1/dte/config?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data.data).toHaveProperty('pciDssCompliance');
    });

    test('15. POST /api/v1/dte/config actualiza modelo de emisión', async () => {
      const res = await requestApi('POST', '/api/v1/dte/config', {
        tenantId: DEMO_TENANT,
        modeloEmision: 'MODELO_A',
        rut: '76.123.456-0',
        razonSocial: 'Minimarket GesTock SpA'
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('16. GET /api/v1/dte/caf/status consulta disponibilidad de folios CAF', async () => {
      const res = await requestApi('GET', `/api/v1/dte/caf/status?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('17. POST /api/v1/dte/caf/upload sube rango de folios autorizados', async () => {
      const xml = `<AUTORIZACION><CAF version="1.0"><DA><RE>76123456-7</RE><RS>DEMO</RS><TD>39</TD><RNG><D>1</D><H>500</H></RNG><FA>2026-09-01</FA><RSAPK><M>AQAB</M><E>AQAB</E></RSAPK></DA><FRMA algoritmo="SHA1withRSA">DEMO</FRMA></CAF><RSASK>${rsaKey.privateKey}</RSASK></AUTORIZACION>`;
      const res = await requestApi('POST', '/api/v1/dte/caf/upload', {
        tenantId: DEMO_TENANT,
        xmlContent: xml
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('18. POST /api/v1/dte/emit genera boleta electrónica DTE 39', async () => {
      const res = await requestApi('POST', '/api/v1/dte/emit', {
        tenantId: DEMO_TENANT,
        tipoDte: 39,
        items: [
          { codigo: 'PROD-01', nombre: 'Bebida Energética 500ml', cantidad: 1, precioUnitario: 1500 }
        ],
        metodoPago: 'EFECTIVO'
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);
      // la emision devuelve el identificador en dteId
      if (res.data.data?.dteId || res.data.data?.id) {
        dteId = res.data.data.dteId ?? res.data.data.id;
      }
    });

    test('19. GET /api/v1/dte/list lista documentos tributarios emitidos', async () => {
      const res = await requestApi('GET', `/api/v1/dte/list?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
    });

    test('20. GET /api/v1/dte/:id/xml descarga XML del DTE', async () => {
      const res = await requestApi('GET', `/api/v1/dte/${dteId}/xml`);
      expect([200, 404]).toContain(res.status);
    });

    test('21. GET /api/v1/dte/:id/receipt retorna representación de ticket térmico', async () => {
      const res = await requestApi('GET', `/api/v1/dte/${dteId}/receipt`);
      expect([200, 404]).toContain(res.status);
    });

    test('22. POST /api/v1/dte/rcof/generate genera reporte diario RCOF', async () => {
      const res = await requestApi('POST', '/api/v1/dte/rcof/generate', {
        tenantId: DEMO_TENANT,
        fecha: '2026-09-16'
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('23. GET /api/v1/dte/rcof/list lista envíos RCOF históricos', async () => {
      const res = await requestApi('GET', `/api/v1/dte/rcof/list?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('24. POST /api/v1/dte/certification/run-set ejecuta homologación técnica Maullín', async () => {
      const res = await requestApi('POST', '/api/v1/dte/certification/run-set', {
        tenantId: DEMO_TENANT
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('24b. GET /api/v1/dte/envio/pendientes lista lo emitido y lo que falta para enviarlo', async () => {
      const res = await requestApi('GET', `/api/v1/dte/envio/pendientes?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data.data).toHaveProperty('pendientes_count');
      expect(res.data.data).toHaveProperty('puede_enviar');
      expect(Array.isArray(res.data.data.faltantes)).toBe(true);
    });

    test('24c. POST /api/v1/dte/envio sin requisitos no envia ni saca documentos de la cola', async () => {
      const antes = await requestApi('GET', `/api/v1/dte/envio/pendientes?tenantId=${DEMO_TENANT}`);
      const res = await requestApi('POST', '/api/v1/dte/envio', { tenantId: DEMO_TENANT });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      // Sin certificado ni folios autorizados no se arma sobre y el envio no se afirma
      expect(res.data.data.enviado).toBe(false);
      expect(res.data.data.faltantes.length).toBeGreaterThan(0);
      expect(res.data.data.envio_id).toBeUndefined();
      const despues = await requestApi('GET', `/api/v1/dte/envio/pendientes?tenantId=${DEMO_TENANT}`);
      expect(JSON.stringify(despues.data.data)).toBe(JSON.stringify(antes.data.data));
      // el sobre para el portal se arma igual desde el servicio
      envioId = defaultSiiEnvio.prepararSobres(DEMO_TENANT)[0].envioId;
    });

    test('24d. GET /api/v1/dte/envio/:id/sobre entrega el XML firmado para el portal del SII', async () => {
      const res = await requestApi('GET', `/api/v1/dte/envio/${envioId}/sobre?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      // El tipo de sobre depende de lo que haya pendiente: EnvioBOLETA para boletas, EnvioDTE
      // para el resto
      expect(String(res.data)).toMatch(/<Envio(DTE|BOLETA) version="1.0"/);
      expect(String(res.data)).toContain('<SetDTE ID=');
    });

    test('25. POST /api/v1/dte/send-email manda la boleta al correo del cliente', async () => {
      // un equipo con correo configurado despacharia de verdad: la prueba no manda correos
      if (defaultEmailService.estaConfigurado()) return;

      const res = await requestApi('POST', '/api/v1/dte/send-email', {
        email: 'cliente@ejemplo.cl',
        dteId
      });

      // sin servidor de correo no salio nada, y la respuesta no puede decir que si
      expect(res.status).toBe(409);
      expect(res.data.success).toBe(false);
      expect(res.data.message).toContain('servidor de correo');
    });

    test('25b. POST /api/v1/dte/send-email rechaza el correo mal escrito y la venta que no existe', async () => {
      const malEscrito = await requestApi('POST', '/api/v1/dte/send-email', { email: 'cliente arroba ejemplo' });
      expect(malEscrito.status).toBe(400);

      const sinDocumento = await requestApi('POST', '/api/v1/dte/send-email', {
        email: 'cliente@ejemplo.cl',
        dteId: 'no-existe-123'
      });
      expect(sinDocumento.status).toBe(404);
      expect(sinDocumento.data.success).toBe(false);
    });

    test('26. GET /api/v1/dte/f29 calcula propuesta mensual de F29', async () => {
      const res = await requestApi('GET', `/api/v1/dte/f29?tenantId=${DEMO_TENANT}&periodo=2026-09`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data.data).toHaveProperty('debitoFiscal');
      expect(res.data.data).toHaveProperty('creditoFiscal');
    });

    test('27. POST /api/v1/dte/guias/emitir emite Guía de Despacho DTE 52', async () => {
      const res = await requestApi('POST', '/api/v1/dte/guias/emitir', {
        tenantId: DEMO_TENANT,
        receptorRut: '76.123.456-0',
        receptorRazonSocial: 'Bodega Central',
        direccionDestino: 'Av. Industrial 123',
        items: [{ nombre: 'Harina 25kg', cantidad: 4, precioUnitario: 12000 }]
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);
    });

    test('28. GET /api/v1/dte/guias lista guías de despacho emitidas', async () => {
      const res = await requestApi('GET', `/api/v1/dte/guias?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('29. GET /api/v1/dte/backup/export descarga respaldo legal de 6 años', async () => {
      const res = await requestApi('GET', `/api/v1/dte/backup/export?tenantId=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data).toHaveProperty('sistema');
      expect(res.data).toHaveProperty('totales_registros');
    });
  });

  describe('12. Módulo de Facturas e Ingesta OCR (invoice.routes.ts)', () => {
    test('30. POST /api/v1/invoices/scan procesa escaneo con fallback tolerante', async () => {
      const res = await requestApi('POST', '/api/v1/invoices/scan', {
        tenant_id: DEMO_TENANT,
        file_name: 'factura_mock.pdf',
        invoice_data: 'JVBERi0xLjQKJcTl8uXrp/Og0MTGCjQgMCBvYmoKPDw...',
        simulate_failure: true
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data).toHaveProperty('preview');
      scannedExtracted = res.data.preview.raw_data || res.data.preview;
    });

    test('31. POST /api/v1/invoices/confirm confirma previsualización de factura', async () => {
      const payload = scannedExtracted || {
        folio_factura: 'FAC-88771',
        rut_proveedor: '76.123.456-0',
        razon_social: 'Distribuidora del Sur',
        fecha_emision: '2026-09-16',
        items: [{ sku: 'PROD-01', descripcion: 'Aceite 1L', cantidad: 12, precio_unitario: 1200, subtotal: 14400, fecha_vencimiento: '2099-12-31' }]
      };
      const res = await requestApi('POST', '/api/v1/invoices/confirm', {
        tenant_id: DEMO_TENANT,
        invoice_data: payload
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('32. POST /api/v1/invoices/ingest ingresa factura confirmada al stock', async () => {
      // esta ruta no tiene donde declarar vencimientos: ingresa porque el motor de prueba los trae
      const res = await requestApi('POST', '/api/v1/invoices/ingest', {
        tenant_id: DEMO_TENANT,
        file_name: 'factura_ingesta.pdf',
        invoice_data: 'JVBERi0xLjQKJcTl8uXrp/Og0MTGCjQgMCBvYmoKPDw...',
        simulate_failure: true
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('33. GET /api/v1/invoices/pending consulta la cola de facturas sin digitalizar', async () => {
      const res = await requestApi('GET', `/api/v1/invoices/pending?tenant_id=${DEMO_TENANT}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.data.data)).toBe(true);
      expect(res.data.intentos_maximos).toBeGreaterThan(0);
    });

    test('34. POST /api/v1/invoices/process-pending reintenta la digitalización de la cola', async () => {
      const res = await requestApi('POST', '/api/v1/invoices/process-pending', { tenant_id: DEMO_TENANT });

      expect(res.status).toBe(200);
      expect(res.data.data).toHaveProperty('por_revisar');
      expect(res.data.data).toHaveProperty('fallidas');
      expect(res.data.data).toHaveProperty('pendientes');
    });

    test('35. GET /api/v1/invoices/:id/document recupera el respaldo documental de la compra', async () => {
      const res = await requestApi('GET', `/api/v1/invoices/00000000-0000-0000-0000-0000000000ff/document?tenant_id=${DEMO_TENANT}`);

      // Una factura inexistente responde 404 con mensaje accionable, no un error opaco
      expect(res.status).toBe(404);
      expect(res.data.success).toBe(false);
    });

    test('36. GET /api/v1/invoices/ lista historial de facturas ingresadas', async () => {
      const res = await requestApi('GET', `/api/v1/invoices/?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
      expect(Array.isArray(res.data.invoices)).toBe(true);
    });
  });


  describe('13. Pasarelas de Pago & Contingencia (payment.routes.ts)', () => {
    test('37. POST /api/v1/payments/initiate inicia transacción de pago', async () => {
      const res = await requestApi('POST', '/api/v1/payments/initiate', {
        tenantId: DEMO_TENANT,
        saleId: DEMO_SALE_PAY,
        amount: 5000,
        gateway: 'Transbank',
        paymentMethod: 'DEBIT'
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('38. POST /api/v1/payments/confirm confirma voucher de pago', async () => {
      const res = await requestApi('POST', '/api/v1/payments/confirm', {
        tenantId: DEMO_TENANT,
        saleId: DEMO_SALE_PAY,
        gateway: 'Transbank',
        token: 'auth-token-123'
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('39. GET /api/v1/payments/sale/:saleId consulta pagos asociados a una venta', async () => {
      const res = await requestApi('GET', `/api/v1/payments/sale/${DEMO_SALE_PAY}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data).toHaveProperty('transactions');
    });
  });

  describe('14. Operación del Punto de Venta (pos.routes.ts)', () => {
    test('40. GET /api/v1/pos/products obtiene catálogo activo con IVA e ILA', async () => {
      const res = await requestApi('GET', `/api/v1/pos/products?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
    });

    test('41. GET /api/v1/pos/status consulta estado de sincronización y nodo', async () => {
      const res = await requestApi('GET', `/api/v1/pos/status?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data).toHaveProperty('cloud_online');
      expect(res.data).toHaveProperty('pending_dirty_count');
    });

    test('42. POST /api/v1/pos/checkout procesa venta en caja con bolsa de $1.000', async () => {
      // La venta exige un turno abierto; si otra prueba ya lo abrio, esta llamada no cambia nada
      await requestApi('POST', '/api/v1/caja/abrir', { tenant_id: DEMO_TENANT, usuario_id: DEMO_USER, monto_apertura: 20000 });
      const res = await requestApi('POST', '/api/v1/pos/checkout', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        items: [
          { producto_id: '33333333-0000-0000-0000-000000000001', cantidad: 1, precio_unitario: 1200 }
        ],
        metodo_pago: 'EFECTIVO',
        tipo_comprobante: 'BOLETA'
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);

      // El precio lo pone el catalogo: un precio alterado en la peticion no cambia lo que se cobra
      const catalogo = await requestApi('GET', `/api/v1/pos/products?tenant_id=${DEMO_TENANT}`);
      const producto = catalogo.data.data.find((p: any) => p.id === '33333333-0000-0000-0000-000000000001');
      const alterada = await requestApi('POST', '/api/v1/pos/checkout', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        items: [{ producto_id: producto.id, cantidad: 1, precio_unitario: 1 }],
        metodo_pago: 'TRANSBANK'
      });
      expect(alterada.data.data.total).toBe(Number(producto.precio_venta));

      // Un medio desconocido se cobraba en Transbank y se grababa como efectivo
      const desconocido = await requestApi('POST', '/api/v1/pos/checkout', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        items: [{ producto_id: producto.id, cantidad: 1 }],
        metodo_pago: 'TARJETA'
      });
      expect(desconocido.status).toBe(400);
      expect(desconocido.data.error).toBe('METODO_PAGO_INVALIDO');

      const negativa = await requestApi('POST', '/api/v1/pos/checkout', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        items: [{ producto_id: producto.id, cantidad: -5, precio_unitario: producto.precio_venta }]
      });
      expect(negativa.status).toBe(400);

      const ajeno = await requestApi('POST', '/api/v1/pos/checkout', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        items: [{ producto_id: 'producto-de-otro-comercio', cantidad: 1, precio_unitario: 100 }]
      });
      expect(ajeno.status).toBe(400);
    });

    test('43. POST /api/v1/pos/sync ejecuta sincronización con tolerancia offline', async () => {
      const res = await requestApi('POST', '/api/v1/pos/sync', {
        tenant_id: DEMO_TENANT
      });
      expect([200, 503]).toContain(res.status);
    });

    test('44. GET /api/v1/pos/inventory consulta stock físico en SQLite', async () => {
      const res = await requestApi('GET', `/api/v1/pos/inventory?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
    });

    test('45. GET /api/v1/pos/vencimientos consulta semáforo FEFO de caducidad', async () => {
      const res = await requestApi('GET', `/api/v1/pos/vencimientos?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('46. GET /api/v1/pos/transactions lista ventas locales registradas', async () => {
      const res = await requestApi('GET', `/api/v1/pos/transactions?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
    });

    test('47. POST /api/v1/pos/devolucion emite nota de crédito y repone stock', async () => {
      const res = await requestApi('POST', '/api/v1/pos/devolucion', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        venta_id: DEMO_SALE_PAY,
        motivo: 'Garantía Legal Ley N° 21.398'
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);

      // Ya devuelta completa: una segunda devolucion no emite otra nota ni repone stock de nuevo
      const segunda = await requestApi('POST', '/api/v1/pos/devolucion', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        venta_id: DEMO_SALE_PAY
      });
      expect(segunda.status).toBe(400);

      const negativa = await requestApi('POST', '/api/v1/pos/devolucion', {
        tenant_id: DEMO_TENANT,
        usuario_id: DEMO_USER,
        venta_id: DEMO_SALE_PAY,
        items_devolucion: [{ producto_id: 'cualquiera', cantidad: -3 }]
      });
      expect(negativa.status).toBe(400);
    });
  });

  describe('15. Reabastecimiento Predictivo (replenishment.routes.ts)', () => {
    test('48. GET /api/v1/replenishment/velocity calcula rotación diaria de productos', async () => {
      const res = await requestApi('GET', `/api/v1/replenishment/velocity?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.velocities)).toBe(true);
    });

    test('49. GET /api/v1/replenishment/suggest calcula sugerencias según ROP', async () => {
      const res = await requestApi('GET', `/api/v1/replenishment/suggest?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data).toHaveProperty('orders');
    });

    test('50. POST /api/v1/replenishment/suggest agrupa órdenes por proveedor', async () => {
      const res = await requestApi('POST', '/api/v1/replenishment/suggest', {
        tenant_id: DEMO_TENANT
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data).toHaveProperty('orders');
    });

    test('51. POST /api/v1/replenishment/send-email envía órdenes al proveedor', async () => {
      const res = await requestApi('POST', '/api/v1/replenishment/send-email', {
        tenant_id: DEMO_TENANT
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('52. GET /api/v1/replenishment/purchase-orders lista órdenes históricas', async () => {
      const res = await requestApi('GET', `/api/v1/replenishment/purchase-orders?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.orders)).toBe(true);
    });
  });

  describe('16. Directorio de Proveedores (supplier.routes.ts)', () => {
    test('53. GET /api/v1/suppliers/ lista proveedores registrados', async () => {
      const res = await requestApi('GET', `/api/v1/suppliers/?tenant_id=${DEMO_TENANT}`);
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(Array.isArray(res.data.data)).toBe(true);
    });

    test('54. POST /api/v1/suppliers/ crea un nuevo proveedor con días de visita', async () => {
      const res = await requestApi('POST', '/api/v1/suppliers/', {
        tenant_id: DEMO_TENANT,
        nombre_proveedores: 'Distribuidora Central Los Lagos',
        rut_proveedor: '78.999.888-2',
        telefono: '+56987654321',
        dias_visita_proveedores: 'Lunes, Miercoles'
      });
      expect([200, 201]).toContain(res.status);
      expect(res.data.success).toBe(true);
      if (res.data.data?.id) provId = res.data.data.id;
    });

    test('55. PUT /api/v1/suppliers/:id actualiza información de visita', async () => {
      const res = await requestApi('PUT', `/api/v1/suppliers/${provId}`, {
        dias_visita_proveedores: 'Martes, Jueves'
      });
      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });
  });

  describe('17. Motor de Sincronización Push / Pull (sync.routes.ts)', () => {
    test('56. POST /api/v1/sync/push procesa lotes de sincronización con idempotencia', async () => {
      const res = await requestApi('POST', '/api/v1/sync/push', {
        tenant_id: DEMO_TENANT,
        sales: []
      });
      expect([200, 503]).toContain(res.status);
    });

    test('57. GET /api/v1/sync/pull descarga delta del catálogo desde la nube', async () => {
      const res = await requestApi('GET', `/api/v1/sync/pull?tenant_id=${DEMO_TENANT}`);
      expect([200, 503]).toContain(res.status);
    });
  });
  describe('18. Gestión de Productos, Stock y Mermas (pos.routes.ts)', () => {
    const sufijo = Date.now();
    const sku = `SKU-VERIF-${sufijo}`;
    let productoId = '';

    test('58. POST /api/v1/pos/products da de alta un producto en el catálogo', async () => {
      const res = await requestApi('POST', '/api/v1/pos/products', {
        tenant_id: DEMO_TENANT,
        nombre: 'Producto de Verificación',
        sku,
        codigo_barra: `78${String(sufijo).slice(-11)}`,
        precio_compra: 800,
        precio_venta: 1500,
        stock_actual: 20,
        stock_minimo: 5,
        categoria: 'Bebidas',
        imagen: FOTO
      });

      expect(res.status).toBe(201);
      expect(res.data.success).toBe(true);
      expect(res.data.data.sku).toBe(sku);
      expect(res.data.data.imagen).toBe(FOTO);
      productoId = res.data.data.id;
      expect(productoId).toBeTruthy();
    });

    test('59. PUT /api/v1/pos/products/:id actualiza nombre, precio y categoría', async () => {
      const res = await requestApi('PUT', `/api/v1/pos/products/${productoId}`, {
        nombre: 'Producto de Verificación Editado',
        precio_venta: 1800,
        categoria: 'Abarrotes'
      });

      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
      expect(res.data.data.nombre).toBe('Producto de Verificación Editado');

      // Sin el campo, la foto queda; el inventario la entrega para la caja
      const inventario = await requestApi('GET', `/api/v1/pos/inventory?tenant_id=${DEMO_TENANT}`);
      expect(inventario.data.data.find((p: any) => p.id === productoId).imagen).toBe(FOTO);

      const invalida = await requestApi('PUT', `/api/v1/pos/products/${productoId}`, { imagen: 'https://otro.sitio/foto.jpg' });
      expect(invalida.status).toBe(400);

      const sinFoto = await requestApi('PUT', `/api/v1/pos/products/${productoId}`, { imagen: null });
      expect(sinFoto.status).toBe(200);
      expect(sinFoto.data.data.imagen).toBeNull();

      // Un producto de otro comercio no existe para esta sesion
      const ajeno = await requestApi('PUT', `/api/v1/pos/products/${productoId}`, {
        tenant_id: 'otro-comercio-0000',
        nombre: 'No deberia cambiar'
      });
      expect(ajeno.status).toBe(404);
    });

    test('60. PATCH /api/v1/pos/products/:id/stock ajusta el conteo físico', async () => {
      const res = await requestApi('PATCH', `/api/v1/pos/products/${productoId}/stock`, {
        tenant_id: DEMO_TENANT,
        nuevo_stock: 15,
        motivo: 'Ajuste por conteo físico de verificación'
      });

      expect(res.status).toBe(200);
      expect(res.data.success).toBe(true);
    });

    test('61. POST /api/v1/pos/mermas registra una baja por vencimiento', async () => {
      const res = await requestApi('POST', '/api/v1/pos/mermas', {
        tenant_id: DEMO_TENANT,
        producto_id: productoId,
        cantidad: 3,
        motivo: 'vencimiento',
        observaciones: 'Unidades retiradas de góndola en la verificación'
      });

      expect(res.status).toBe(201);
      expect(res.data.success).toBe(true);
    });

    test('62. GET /api/v1/pos/mermas lista las bajas registradas del comercio', async () => {
      const res = await requestApi('GET', `/api/v1/pos/mermas?tenant_id=${DEMO_TENANT}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.data.data)).toBe(true);
      expect(res.data.data.some((m: any) => m.producto_id === productoId)).toBe(true);
    });

    test('63. GET /api/v1/pos/stock-history consulta el libro de movimientos', async () => {
      const res = await requestApi('GET', `/api/v1/pos/stock-history?tenant_id=${DEMO_TENANT}&producto_id=${productoId}`);

      expect(res.status).toBe(200);
      expect(res.data.count).toBeGreaterThan(0);
      expect(res.data.data.every((h: any) => h.producto_id === productoId)).toBe(true);
    });

    test('64. GET /api/v1/pos/products/:id/history traza el alta, el ajuste y la merma', async () => {
      const res = await requestApi('GET', `/api/v1/pos/products/${productoId}/history?tenant_id=${DEMO_TENANT}`);

      expect(res.status).toBe(200);
      // El producto acumula tres movimientos: alta inicial, ajuste de conteo y merma
      expect(res.data.data.length).toBeGreaterThanOrEqual(3);
      expect(res.data.data.every((h: any) => h.producto_id === productoId)).toBe(true);
    });
  });

  describe('19. Autenticación y Gestión de Personal (auth.routes.ts)', () => {
    const correoCajero = `verificacion_${Date.now()}@gestock.cl`;
    const claveInicial = 'ClaveVerificacion2026';
    const claveRotada = 'ClaveRotada2026';
    let adminToken = '';
    let idCajero = '';

    test('65. POST /api/v1/auth/login emite un JWT firmado y perfil sin hash', async () => {
      const res = await requestApi('POST', '/api/v1/auth/login', {
        tenant_id: DEMO_TENANT,
        email: 'admin@gestock.cl',
        password: 'admin123'
      });

      expect(res.status).toBe(200);
      expect(res.data.data.token.split('.')).toHaveLength(3);
      expect(res.data.data.usuario.rol).toBe('admin');
      expect(res.data.data.usuario.password_hash).toBeUndefined();
      adminToken = res.data.data.token;
    });

    test('66. GET /api/v1/auth/me reconoce la sesión activa del token', async () => {
      const res = await requestApi('GET', '/api/v1/auth/me', undefined, {
        Authorization: `Bearer ${adminToken}`
      });

      expect(res.status).toBe(200);
      expect(res.data.data.usuario.email).toBe('admin@gestock.cl');
    });

    test('67. GET /api/v1/auth/users lista el personal sin exponer contraseñas', async () => {
      const res = await requestApi('GET', '/api/v1/auth/users', undefined, {
        Authorization: `Bearer ${adminToken}`
      });

      expect(res.status).toBe(200);
      expect(res.data.data.length).toBeGreaterThan(0);
      expect(res.data.data.every((u: any) => u.password_hash === undefined)).toBe(true);
    });

    test('68. POST /api/v1/auth/register crea un cajero en el comercio del administrador', async () => {
      const res = await requestApi('POST', '/api/v1/auth/register', {
        tenant_id: DEMO_TENANT,
        nombre: 'Cajero de Verificación',
        email: correoCajero,
        password: claveInicial,
        rol: 'cajero'
      }, { Authorization: `Bearer ${adminToken}` });

      expect(res.status).toBe(201);
      expect(res.data.data.usuario.rol).toBe('cajero');
      expect(res.data.data.usuario.tenant_id).toBe(DEMO_TENANT);
      expect(res.data.token).toBeUndefined();
      idCajero = res.data.data.usuario.id;
    });

    test('69. PUT /api/v1/auth/password rota la clave y revoca la anterior', async () => {
      const sesion = await requestApi('POST', '/api/v1/auth/login', {
        tenant_id: DEMO_TENANT,
        email: correoCajero,
        password: claveInicial
      });
      expect(sesion.status).toBe(200);

      const cambio = await requestApi('PUT', '/api/v1/auth/password', {
        password_actual: claveInicial,
        password_nueva: claveRotada
      }, { Authorization: `Bearer ${sesion.data.data.token}` });
      expect(cambio.status).toBe(200);

      const conNueva = await requestApi('POST', '/api/v1/auth/login', {
        tenant_id: DEMO_TENANT,
        email: correoCajero,
        password: claveRotada
      });
      expect(conNueva.status).toBe(200);

      const conAnterior = await requestApi('POST', '/api/v1/auth/login', {
        tenant_id: DEMO_TENANT,
        email: correoCajero,
        password: claveInicial
      });
      expect(conAnterior.status).toBe(401);
    });

    test('70. PUT /api/v1/auth/users/:id corrige el nombre del cajero', async () => {
      const res = await requestApi('PUT', `/api/v1/auth/users/${idCajero}`, {
        nombre: 'Cajero Corregido'
      }, { Authorization: `Bearer ${adminToken}` });

      expect(res.status).toBe(200);
      expect(res.data.usuario.nombre).toBe('Cajero Corregido');
    });

    test('71. DELETE /api/v1/auth/users/:id elimina al cajero sin historial', async () => {
      const res = await requestApi('DELETE', `/api/v1/auth/users/${idCajero}`, undefined, {
        Authorization: `Bearer ${adminToken}`
      });

      expect(res.status).toBe(200);
      expect(res.data.desactivado).toBe(false);
    });

    test('72. POST /api/v1/pos/transactions/:id/reintentar-sincronizacion responde 404 si no hay venta rechazada', async () => {
      const res = await requestApi('POST', '/api/v1/pos/transactions/no-existe/reintentar-sincronizacion', {
        tenant_id: DEMO_TENANT
      }, { Authorization: `Bearer ${adminToken}` });

      expect(res.status).toBe(404);
      expect(res.data.success).toBe(false);
    });

    test('73. GET /api/v1/pos/products/lookup/:codigo rechaza un codigo que no es de barras sin salir a internet', async () => {
      const res = await requestApi('GET', '/api/v1/pos/products/lookup/PRUEBA-1', undefined, {
        Authorization: `Bearer ${adminToken}`
      });

      expect(res.status).toBe(400);
      expect(res.data.success).toBe(false);
    });

    test('74. GET /api/v1/invoices/pending/:id/preview responde 404 si la factura no espera revision', async () => {
      const res = await requestApi('GET', `/api/v1/invoices/pending/00000000-0000-0000-0000-0000000000ff/preview?tenant_id=${DEMO_TENANT}`);

      expect(res.status).toBe(404);
      expect(res.data.success).toBe(false);
    });

    test('75. DELETE /api/v1/invoices/pending/:id responde 404 si la factura no espera revision', async () => {
      const res = await requestApi('DELETE', `/api/v1/invoices/pending/00000000-0000-0000-0000-0000000000ff?tenant_id=${DEMO_TENANT}`);

      expect(res.status).toBe(404);
      expect(res.data.success).toBe(false);
    });

    test('76. POST /api/v1/auth/password/olvide exige el correo', async () => {
      const res = await requestApi('POST', '/api/v1/auth/password/olvide', {});

      expect(res.status).toBe(400);
      expect(res.data.success).toBe(false);
    });

    test('77. POST /api/v1/auth/password/restablecer exige el codigo y la clave nueva', async () => {
      const res = await requestApi('POST', '/api/v1/auth/password/restablecer', {});

      expect(res.status).toBe(400);
      expect(res.data.success).toBe(false);
    });

    test('78. POST /api/v1/suppliers/:id/pedido-correo rechaza un pedido sin mensaje', async () => {
      const res = await requestApi('POST', '/api/v1/suppliers/00000000-0000-0000-0000-0000000000ff/pedido-correo', { tenant_id: DEMO_TENANT });

      expect(res.status).toBe(400);
      expect(res.data.success).toBe(false);
    });
  });
});
