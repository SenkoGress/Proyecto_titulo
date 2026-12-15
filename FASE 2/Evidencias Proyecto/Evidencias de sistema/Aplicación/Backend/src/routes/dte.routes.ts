// ============================================================================
// GesTock DTE, SII & Compliance API Routes
// Ley N° 20.727, Res. 74, Res. 176, Res. 53 y Seguridad PCI-DSS
// ============================================================================

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { defaultCafManager } from '../dte/caf-manager.service';
import { montoLinea, defaultDteEmitter } from '../dte/dte-emitter.service';
import { defaultRcofService } from '../dte/rcof.service';
import { defaultSiiCertification } from '../dte/sii-certification.service';
import { defaultF29ReportService } from '../dte/f29-report.service';
import { defaultSiiEnvio } from '../dte/sii-envio.service';
import { defaultSqliteClient } from '../database/sqlite/client';
import { defaultEmailService } from '../notifications/email.service';
import { defaultTenantConfigService } from '../config/tenant-config.service';
import {
  redactarComprobanteCliente,
  type DatosComprobante,
  type LineaComprobante
} from '../notifications/comprobante-cliente';
import { TipoDTE } from '../dte/types';
import { logger } from '../utils/logger';
import { mesLocal } from '../utils/fecha-local';
import { ESTADOS_DE_COLA_SQL } from '../invoices/estados-cola';
import { bytesDelSobre, rutSiiSeguro } from '../utils/sii.utils';

const MENSAJE_ITEM_INVALIDO = 'Cada ítem necesita una cantidad mayor que cero y un precio que no sea negativo.';

/**
 * El RUT que no se puede leer, o con el digito equivocado, se informa como 400 con su campo: un 500
 * dejaria al usuario sin saber que dato corregir.
 */
function rutInvalido(tenantId: string, ruts: { receptor?: unknown; chofer?: unknown }): { error: string; message: string } | null {
  if (!rutSiiSeguro(defaultDteEmitter.getTenantFiscalConfig(tenantId).emisor.rut)) {
    return { error: 'EMISOR_RUT_INVALIDO', message: 'El RUT del emisor en Configuracion no es valido: corrijalo antes de emitir.' };
  }
  if (ruts.receptor && !rutSiiSeguro(String(ruts.receptor))) {
    return { error: 'RUT_RECEPTOR_INVALIDO', message: 'El RUT del receptor no es valido: revise el numero y el digito verificador.' };
  }
  if (ruts.chofer && !rutSiiSeguro(String(ruts.chofer))) {
    return { error: 'RUT_CHOFER_INVALIDO', message: 'El RUT del chofer no es valido: revise el numero y el digito verificador.' };
  }
  return null;
}

/** Un documento firmado no puede llevar cantidades ni precios negativos: el SII los rechaza y quedan guardados. */
function itemsValidos(items: Array<Record<string, unknown>>): boolean {
  return items.every((it) => {
    const cantidad = Number(it.cantidad ?? 1);
    const precio = Number(it.precioUnitario ?? 0);
    // el XML lleva hasta 6 decimales: una cantidad menor quedaria en cero
    return Number.isFinite(cantidad) && Number(cantidad.toFixed(6)) > 0 && Number.isFinite(precio) && precio >= 0;
  });
}

export const dteRouter = Router();

const DEFAULT_TENANT = '00000000-0000-0000-0000-000000000001';

// nombre con el que el cliente reconoce el documento
function nombreDelDocumento(tipoDte: number): string {
  if (tipoDte === TipoDTE.BOLETA_ELECTRONICA) return 'BOLETA ELECTRÓNICA';
  if (tipoDte === TipoDTE.BOLETA_EXENTA) return 'BOLETA EXENTA';
  return 'NOTA DE CRÉDITO';
}

// productos de la venta, como se los lleva el cliente
function lineasDeVenta(ventaId: string): LineaComprobante[] {
  const filas = defaultSqliteClient.query<any>(
    `SELECT dv.cantidad, dv.precio_unitario, dv.subtotal, p.nombre
     FROM detalle_venta dv
     JOIN productos p ON p.id = dv.producto_id
     WHERE dv.venta_id = ?`,
    [ventaId]
  );

  return filas.map((f) => ({
    nombre: String(f.nombre),
    cantidad: Number(f.cantidad) || 0,
    precioUnitario: Number(f.precio_unitario) || 0,
    subtotal: Number(f.subtotal) || 0
  }));
}

/**
 * Arma el comprobante que se envia por correo.
 *
 * Con documento tributario manda la boleta. Una venta con tarjeta en modelo B no emite documento,
 * y ahi el cliente igual se lleva el detalle de lo que pago, dicho como lo que es: un comprobante
 * de venta que no reemplaza a la boleta.
 */
function armarComprobante(tenantId: string, dteId?: string, ventaId?: string): DatosComprobante | null {
  const dte = dteId
    ? defaultDteEmitter.getDteById(dteId)
    : ventaId
      ? defaultSqliteClient.queryOne<any>(
          `SELECT * FROM sii_dte_emitidos WHERE venta_id = ? ORDER BY created_at DESC LIMIT 1`,
          [ventaId]
        )
      : null;

  if (dte) {
    return {
      nombreDocumento: nombreDelDocumento(Number(dte.tipo_dte)),
      tributario: true,
      folio: Number(dte.folio),
      fecha: dte.fecha_emision,
      emisor: { razonSocial: dte.razon_social_emisor, rut: dte.rut_emisor },
      items: dte.venta_id ? lineasDeVenta(dte.venta_id) : [],
      neto: Number(dte.monto_neto) || 0,
      iva: Number(dte.monto_iva) || 0,
      exento: Number(dte.monto_exento) || 0,
      ila: Number(dte.monto_ila) || 0,
      total: Number(dte.monto_total) || 0
    };
  }

  if (!ventaId) return null;

  const venta = defaultSqliteClient.queryOne<any>(
    `SELECT fecha, total FROM transacciones_venta WHERE id = ?`,
    [ventaId]
  );
  if (!venta) return null;

  const { emisor } = defaultDteEmitter.getTenantFiscalConfig(tenantId);
  return {
    nombreDocumento: 'COMPROBANTE DE VENTA',
    tributario: false,
    fecha: venta.fecha,
    emisor: { razonSocial: emisor.razonSocial, rut: emisor.rut },
    items: lineasDeVenta(ventaId),
    total: Number(venta.total) || 0
  };
}

/**
 * GET /api/v1/dte/config
 * Retorna la configuración tributaria activa del negocio
 */
dteRouter.get('/config', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const config = defaultDteEmitter.getTenantFiscalConfig(tenantId);
    res.json({
      success: true,
      data: {
        ...config,
        pciDssCompliance: {
          active: true,
          panStorage: 'PROHIBITED_NEVER_STORED',
          cvvStorage: 'PROHIBITED_NEVER_STORED',
          pinStorage: 'PROHIBITED_NEVER_STORED',
          maskedDisplayOnly: true,
          standard: 'PCI-DSS v4.0 SAQ-A'
        }
      }
    });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error reading config', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/config
 * Actualiza el modelo de emisión tributaria (Res. 176) y datos del emisor
 */
dteRouter.post('/config', (req: Request, res: Response) => {
  try {
    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const {
      modeloEmision,
      rut,
      razonSocial,
      giro,
      acteco,
      direccion,
      comuna,
      ciudad,
      telefono,
      correoEmisor
    } = req.body;

    // un RUT de emisor invalido dejaria sin boleta todas las ventas: no se guarda
    if (rut && !rutSiiSeguro(rut)) {
      res.status(400).json({ success: false, error: 'EMISOR_RUT_INVALIDO', message: 'El RUT del emisor no es valido: revise el numero y el digito verificador.' });
      return;
    }
    // el esquema del SII pide el codigo de actividad economica como un numero de 6 digitos
    if (acteco && !/^\d{6}$/.test(String(acteco))) {
      res.status(400).json({ success: false, error: 'ACTECO_INVALIDO', message: 'El codigo de actividad economica debe tener 6 digitos, sin puntos (por ejemplo 471100).' });
      return;
    }

    defaultSqliteClient.withTransaction(() => {
      const setConf = (clave: string, val: string, desc: string) => {
        defaultSqliteClient.execute(
          `INSERT INTO configuracion_sistema (id, tenant_id, clave, valor, descripcion, actualizado_at)
           VALUES (?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(tenant_id, clave) DO UPDATE SET valor = excluded.valor, actualizado_at = datetime('now')`,
          [`cfg-${tenantId}-${clave}`, tenantId, clave, String(val), desc]
        );
      };

      if (modeloEmision) setConf('sii_modelo_emision', modeloEmision, 'Modelo emisión tributaria SII Res. 176 (MODELO_A o MODELO_B)');
      if (rut) setConf('sii_rut_emisor', rut, 'RUT Emisor fiscal SII');
      if (razonSocial) setConf('sii_razon_social', razonSocial, 'Razón Social comercial');
      if (giro) setConf('sii_giro_comercial', giro, 'Giro del negocio según SII');
      if (acteco) setConf('sii_acteco', acteco, 'Código de actividad económica SII');
      if (direccion) setConf('sii_direccion', direccion, 'Dirección fiscal de casa matriz');
      if (comuna) setConf('sii_comuna', comuna, 'Comuna casa matriz');
      if (ciudad) setConf('sii_ciudad', ciudad, 'Ciudad casa matriz');
      if (telefono) setConf('sii_telefono', telefono, 'Teléfono comercial');
      if (correoEmisor) setConf('sii_correo_contacto', correoEmisor, 'Correo electrónico tributario');
    });

    const updated = defaultDteEmitter.getTenantFiscalConfig(tenantId);
    res.json({ success: true, message: 'Configuración tributaria actualizada con éxito', data: updated });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error saving config', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/caf/status
 * Obtiene el estado y disponibilidad de folios autorizados
 */
dteRouter.get('/caf/status', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const status = defaultCafManager.getCafStatus(tenantId);
    res.json({ success: true, data: status });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error fetching CAF status', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/caf/upload
 * Carga un archivo CAF XML descargado del SII
 */
dteRouter.post('/caf/upload', (req: Request, res: Response) => {
  try {
    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const xmlContent = req.body.xmlContent as string;

    if (!xmlContent || !xmlContent.includes('<CAF')) {
      return res.status(400).json({ success: false, error: 'Contenido XML de CAF inválido. Debe contener el nodo <CAF>.' });
    }

    const record = defaultCafManager.importCafFromXml(tenantId, xmlContent);
    res.json({ success: true, message: 'CAF cargado y registrado exitosamente', data: record });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error uploading CAF', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/emit
 * Emisión manual o directa de un DTE
 */
dteRouter.post('/emit', (req: Request, res: Response) => {
  try {
    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const { tipoDte, items, metodoPago, receptor, modeloEmision, ventaId } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Debe especificar al menos un ítem para emitir el documento.' });
    }
    if (!itemsValidos(items)) {
      return res.status(400).json({ success: false, error: MENSAJE_ITEM_INVALIDO });
    }
    const rutMalo = rutInvalido(tenantId, { receptor: receptor?.rut });
    if (rutMalo) {
      return res.status(400).json({ success: false, ...rutMalo });
    }

    const emision = defaultDteEmitter.emitDocument({
      tenantId,
      tipoDte: tipoDte || TipoDTE.BOLETA_ELECTRONICA,
      items,
      metodoPago: metodoPago || 'EFECTIVO',
      receptor,
      modeloEmision,
      ventaId
    });

    res.json({ success: true, data: emision });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error emitting DTE', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/list
 * Listado de boletas y DTEs emitidos
 */
dteRouter.get('/list', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const limit = parseInt(req.query.limit as string, 10) || 50;
    const dtes = defaultDteEmitter.listIssuedDtes(tenantId, limit);
    res.json({ success: true, data: dtes });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error listing DTEs', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/:id/xml
 * Descarga el XML oficial firmado del DTE
 */
dteRouter.get('/:id/xml', (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const dte = defaultDteEmitter.getDteById(id);
    if (!dte) {
      return res.status(404).json({ success: false, error: 'Documento tributario no encontrado' });
    }

    res.setHeader('Content-Type', 'application/xml');
    res.setHeader('Content-Disposition', `attachment; filename=DTE_${dte.tipo_dte}_F${dte.folio}.xml`);
    res.send(dte.dte_xml_completo);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/:id/receipt
 * Obtiene la representación de ticket térmico 80mm / formato para entrega al cliente (Res. 53)
 */
dteRouter.get('/:id/receipt', (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const dte = defaultDteEmitter.getDteById(id);
    if (!dte) {
      return res.status(404).json({ success: false, error: 'Documento no encontrado' });
    }

    // Buscar detalles de la venta si existen
    let items: any[] = [];
    if (dte.venta_id) {
      items = defaultSqliteClient.query<any>(
        `SELECT dv.cantidad, dv.precio_unitario, dv.subtotal, p.nombre, p.sku
         FROM detalle_venta dv
         JOIN productos p ON p.id = dv.producto_id
         WHERE dv.venta_id = ?`,
        [dte.venta_id]
      );
    }

    res.json({
      success: true,
      data: {
        dteId: dte.id,
        dte_id: dte.id,
        tipoDte: dte.tipo_dte,
        tipo_dte: dte.tipo_dte,
        nombreDocumento: dte.tipo_dte === 39 ? 'BOLETA ELECTRÓNICA' : dte.tipo_dte === 41 ? 'BOLETA EXENTA' : 'NOTA DE CRÉDITO',
        nombre_documento: dte.tipo_dte === 39 ? 'BOLETA ELECTRÓNICA' : dte.tipo_dte === 41 ? 'BOLETA EXENTA' : 'NOTA DE CRÉDITO',
        folio: dte.folio,
        fechaEmision: dte.fecha_emision,
        fecha_emision: dte.fecha_emision,
        emisor: {
          rut: dte.rut_emisor,
          razonSocial: dte.razon_social_emisor,
          razon_social: dte.razon_social_emisor
        },
        receptor: {
          rut: dte.rut_receptor,
          razonSocial: dte.razon_social_receptor,
          razon_social: dte.razon_social_receptor
        },
        totales: {
          neto: dte.monto_neto,
          iva: dte.monto_iva,
          exento: dte.monto_exento,
          // el documento ya trae su impuesto adicional: el ticket no tiene que deducirlo
          ila: dte.monto_ila,
          total: dte.monto_total
        },
        items,
        qrCodeUrl: dte.qr_code_content,
        qr_code_url: dte.qr_code_content,
        tedXml: dte.ted_xml,
        ted_xml: dte.ted_xml,
        leyendaFiscal: 'Timbre Electrónico DTE - Res. N° 53 del SII. Verifique documento en www.sii.cl'
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/rcof/generate
 * Genera el archivo diario de Consumo de Folios (RCOF) para el RCV
 */
dteRouter.post('/rcof/generate', (req: Request, res: Response) => {
  try {
    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const fecha = req.body.fechaReporte as string;
    const rcof = defaultRcofService.generateDailyRcof(tenantId, fecha);
    res.json({ success: true, data: rcof });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error generating RCOF', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/rcof/list
 * Historial de archivos RCOF generados
 */
dteRouter.get('/rcof/list', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const list = defaultRcofService.listRcofRecords(tenantId);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/certification/run-set
 * Ejecuta el Set de Prueba Técnico Oficial (Res. Ex. N° 74) ante Maullín
 */
dteRouter.post('/certification/run-set', async (req: Request, res: Response) => {
  try {
    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const resultado = await defaultSiiCertification.runFullCertificationSuite(tenantId);
    res.json({ success: true, data: resultado });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error running certification suite', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/send-email
 * Envío de boleta o comprobante electrónico al correo del cliente
 */
dteRouter.post('/send-email', async (req: Request, res: Response) => {
  try {
    const { email, dteId, ventaId } = req.body;
    const destino = String(email || '').trim();
    if (!destino.includes('@')) {
      return res.status(400).json({ success: false, error: 'Debe ingresar una dirección de correo válida' });
    }

    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const datos = armarComprobante(tenantId, dteId, ventaId);
    if (!datos) {
      return res.status(404).json({ success: false, error: 'No se encontró el comprobante de esa venta' });
    }

    // el 5xx llega a la caja como un mensaje generico: esto el local lo puede arreglar y tiene que leerlo
    if (!defaultEmailService.estaConfigurado()) {
      logger.warn('DteRoutes', 'No se puede enviar el comprobante: falta configurar el correo', {
        faltantes: defaultEmailService.queFalta().join(', ')
      });
      return res.status(409).json({
        success: false,
        message: 'Este equipo no tiene configurado el servidor de correo, asi que no se envio nada. Revise Configuracion.'
      });
    }

    const correoDelLocal = await defaultTenantConfigService.getOrderNotificationEmail(tenantId);
    const envio = await defaultEmailService.enviar({
      para: destino,
      responderA: correoDelLocal || undefined,
      ...redactarComprobanteCliente(datos)
    });

    // sin correo configurado no salio nada: la respuesta no puede decir que si
    if (!envio.enviado) {
      return res.status(502).json({ success: false, message: envio.mensaje, error: envio.mensaje });
    }

    logger.info('DteRoutes', `Comprobante enviado al cliente (${datos.nombreDocumento})`, {
      folio: datos.folio,
      ventaId: ventaId || null
    });

    res.json({ success: true, message: `Comprobante enviado a ${destino}` });
  } catch (err: any) {
    logger.error('DteRoutes', 'No se pudo enviar el comprobante por correo', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/f29
 * Pre-liquidación mensual del Formulario 29 (Débito vs Crédito Fiscal, IVA determinado y PPM)
 */
dteRouter.get('/f29', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const periodo = (req.query.periodo as string) || mesLocal();
    const tasaPpm = req.query.tasaPpm ? parseFloat(req.query.tasaPpm as string) : 1.0;

    const report = defaultF29ReportService.generateMonthlyF29(tenantId, periodo, tasaPpm);
    res.json({ success: true, data: report });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error generating F29 report', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/guias/emitir
 * Emite una Guía de Despacho Electrónica (DTE Tipo 52) bajo la Ley N° 21.131
 */
dteRouter.post('/guias/emitir', (req: Request, res: Response) => {
  try {
    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const {
      receptorRut,
      receptorRazonSocial,
      direccionDestino,
      comunaDestino,
      tipoTraslado = 5, // 1: Venta, 5: Traslado interno, 6: Otros
      patente,
      choferRut,
      choferNombre,
      items
    } = req.body;

    if (!receptorRut || !receptorRazonSocial || !direccionDestino || !items || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Faltan campos obligatorios para emitir la Guía de Despacho (receptor, dirección, items)'
      });
    }
    if (!itemsValidos(items)) {
      return res.status(400).json({ success: false, error: MENSAJE_ITEM_INVALIDO });
    }
    const rutMalo = rutInvalido(tenantId, { receptor: receptorRut, chofer: choferRut });
    if (rutMalo) {
      return res.status(400).json({ success: false, ...rutMalo });
    }

    const dteItems = items.map((it: any, idx: number) => ({
      nroLinea: idx + 1,
      nombre: it.nombre || 'Producto Despachado',
      sku: it.sku,
      cantidad: Number(it.cantidad) || 1,
      precioUnitario: Number(it.precioUnitario) || 0,
      subtotal: montoLinea({ cantidad: Number(it.cantidad) || 1, precioUnitario: Number(it.precioUnitario) || 0 })
    }));

    const guiaResult = defaultDteEmitter.emitDocument({
      tenantId,
      tipoDte: TipoDTE.GUIA_DESPACHO,
      metodoPago: 'EFECTIVO',
      items: dteItems,
      receptor: {
        rut: receptorRut,
        razonSocial: receptorRazonSocial,
        direccion: direccionDestino,
        comuna: comunaDestino || 'SANTIAGO'
      },
      transporte: {
        indTraslado: Number(tipoTraslado),
        patente: patente || 'S/P',
        choferRut: choferRut || '11111111-1',
        choferNombre: choferNombre || 'Chofer Asignado',
        direccionDestino,
        comunaDestino: comunaDestino || 'SANTIAGO'
      }
    });

    const guiaId = uuidv4();
    defaultSqliteClient.execute(
      `INSERT INTO guias_despacho 
       (id, tenant_id, folio, fecha_emision, tipo_traslado, receptor_rut, receptor_razon_social, direccion_destino, comuna_destino, chofer_rut, chofer_nombre, patente_vehiculo, total_items, monto_total, estado, dte_xml, ted_xml, created_at)
       VALUES (?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EMITIDA', ?, ?, datetime('now'))`,
      [
        guiaId,
        tenantId,
        guiaResult.folio,
        Number(tipoTraslado),
        receptorRut,
        receptorRazonSocial,
        direccionDestino,
        comunaDestino || 'SANTIAGO',
        choferRut || null,
        choferNombre || null,
        patente || null,
        items.length,
        guiaResult.totales.montoTotal,
        guiaResult.xmlDte,
        guiaResult.tedXml
      ]
    );

    res.status(201).json({
      success: true,
      message: `Guía de Despacho DTE 52 N° ${guiaResult.folio} emitida exitosamente.`,
      data: {
        guiaId,
        ...guiaResult
      }
    });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error emitting Guía de Despacho', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/guias
 * Listado de Guías de Despacho emitidas
 */
dteRouter.get('/guias', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const guias = defaultSqliteClient.query<any>(
      `SELECT * FROM guias_despacho WHERE tenant_id = ? ORDER BY folio DESC LIMIT 50`,
      [tenantId]
    );
    res.json({ success: true, data: guias });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/envio/pendientes
 * Documentos emitidos que todavia no viajaron al SII, y lo que falta para poder enviarlos.
 * Es lo que la pantalla necesita para decidir si el boton de envio esta disponible y para
 * explicar, cuando no lo esta, que gestion tiene pendiente el local.
 */
dteRouter.get('/envio/pendientes', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const pendientes = defaultSiiEnvio.documentosPendientes(tenantId);
    const faltantes = defaultSiiEnvio.revisarRequisitos(tenantId);

    res.json({
      success: true,
      data: {
        ambiente: defaultSiiEnvio.getAmbiente(tenantId),
        pendientes_count: pendientes.length,
        provisionales_count: pendientes.filter((d) => d.folio_provisional).length,
        puede_enviar: faltantes.length === 0 && pendientes.length > 0,
        faltantes,
        documentos: pendientes,
        envios_recientes: defaultSiiEnvio.listarEnvios(tenantId)
      }
    });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error listando documentos pendientes de envio', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/dte/envio
 * Arma el sobre EnvioDTE con los documentos pendientes y lo sube al SII cuando hay con que.
 * Si falta el certificado o los folios autorizados, el sobre igual queda preparado y firmado
 * para subirlo a mano en el portal, y la respuesta dice que no se envio.
 */
dteRouter.post('/envio', async (req: Request, res: Response) => {
  try {
    const tenantId = (req.body.tenantId as string) || DEFAULT_TENANT;
    const dteIds = Array.isArray(req.body.dte_ids) ? (req.body.dte_ids as string[]) : undefined;

    const resultado = await defaultSiiEnvio.enviar(tenantId, dteIds);

    res.json({ success: true, data: resultado });
  } catch (err: any) {
    logger.error('DteRoutes', 'Error preparando el envio al SII', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/envio/:id/sobre
 * Descarga el sobre firmado para subirlo a mano en el portal del SII.
 */
dteRouter.get('/envio/:id/sobre', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;
    const sobre = defaultSiiEnvio.getSobre(tenantId, String(req.params.id));

    if (!sobre) {
      res.status(404).json({ success: false, message: 'El envio no existe' });
      return;
    }

    res.setHeader('Content-Type', 'application/xml; charset=ISO-8859-1');
    res.setHeader('Content-Disposition', `attachment; filename="EnvioDTE-${req.params.id}.xml"`);
    res.send(bytesDelSobre(sobre.sobre_xml));
  } catch (err: any) {
    logger.error('DteRoutes', 'Error entregando el sobre', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/dte/backup/export
 * Respaldo íntegro y consolidado para cumplimiento legal tributario de 6 años (Arts. 17 y 200 Código Tributario)
 */
dteRouter.get('/backup/export', (req: Request, res: Response) => {
  try {
    const tenantId = (req.query.tenantId as string) || DEFAULT_TENANT;

    const dtesEmitidos = defaultSqliteClient.query<any>(
      `SELECT * FROM sii_dte_emitidos WHERE tenant_id = ? ORDER BY fecha_emision ASC`,
      [tenantId]
    );

    const facturasCompra = defaultSqliteClient.query<any>(
      `SELECT * FROM factura_ingresos WHERE tenant_id = ? AND estado NOT IN (${ESTADOS_DE_COLA_SQL}) ORDER BY fecha_ingreso ASC`,
      [tenantId]
    );

    const cafs = defaultSqliteClient.query<any>(
      `SELECT id, tenant_id, tipo_dte, folio_desde, folio_hasta, ultimo_folio_usado, fecha_autorizacion, caf_xml_content, activo, created_at 
       FROM sii_caf WHERE tenant_id = ?`,
      [tenantId]
    );

    const ventas = defaultSqliteClient.query<any>(
      `SELECT * FROM transacciones_venta WHERE tenant_id = ? ORDER BY fecha ASC`,
      [tenantId]
    );

    const cierresCaja = defaultSqliteClient.query<any>(
      `SELECT * FROM cierres_caja WHERE tenant_id = ? ORDER BY fecha_apertura ASC`,
      [tenantId]
    );

    // el conteo original de un cierre y cada correccion: el respaldo conserva los dos
    const correccionesCierre = defaultSqliteClient.query<any>(
      `SELECT * FROM correcciones_cierre_caja WHERE tenant_id = ? ORDER BY cierre_id, correlativo`,
      [tenantId]
    );

    const guias = defaultSqliteClient.query<any>(
      `SELECT * FROM guias_despacho WHERE tenant_id = ? ORDER BY fecha_emision ASC`,
      [tenantId]
    );

    const payload = {
      sistema: 'GesTock POS & Inventory ERP',
      leyenda_legal: 'Respaldo Contable y Tributario Inmutable bajo Arts. 17 y 200 del Código Tributario Chileno (Retención 6 Años)',
      timestamp_exportacion: new Date().toISOString(),
      tenant_id: tenantId,
      totales_registros: {
        dtes_emitidos: dtesEmitidos.length,
        facturas_compra_respaldadas: facturasCompra.length,
        folios_caf_autorizados: cafs.length,
        transacciones_venta: ventas.length,
        cierres_caja: cierresCaja.length,
        correcciones_cierre_caja: correccionesCierre.length,
        guias_despacho: guias.length
      },
      datos: {
        dtesEmitidos,
        facturasCompra,
        cafs,
        ventas,
        cierresCaja,
        correccionesCierre,
        guias
      }
    };

    const jsonString = JSON.stringify(payload, null, 2);
    const hash = crypto.createHash('sha256').update(jsonString).digest('hex');

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=gestock_respaldo_tributario_6_anos_${new Date().toISOString().substring(0, 10)}.json`);
    res.setHeader('X-Backup-Integrity-SHA256', hash);

    res.send(jsonString);
  } catch (err: any) {
    logger.error('DteRoutes', 'Error generating 6-year tax backup', err);
    res.status(500).json({ success: false, error: err.message });
  }
});
