const PESOS = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });

function monto(valor: number): string {
  return PESOS.format(Math.round(Number(valor) || 0));
}

function escapar(texto: string): string {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fechaLarga(valor: string): string {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeStyle: 'short' }).format(fecha);
}

export interface LineaComprobante {
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface DatosComprobante {
  /** "BOLETA ELECTRONICA", "BOLETA EXENTA", "NOTA DE CREDITO" o "COMPROBANTE DE VENTA". */
  nombreDocumento: string;
  /** Un documento tributario lleva folio y leyenda del SII; un voucher de tarjeta no. */
  tributario: boolean;
  folio?: number;
  fecha: string;
  emisor: { razonSocial: string; rut?: string };
  items: LineaComprobante[];
  neto?: number;
  iva?: number;
  exento?: number;
  ila?: number;
  total: number;
}

/**
 * Redacta el comprobante que se le manda al cliente despues de cobrarle.
 *
 * Lo lee quien acaba de comprar, no el local: dice que compro, cuanto pago y con que documento, y
 * nada mas. Los identificadores internos de la venta no aparecen.
 */
export function redactarComprobanteCliente(datos: DatosComprobante): {
  asunto: string;
  texto: string;
  html: string;
} {
  const titulo = datos.folio ? `${datos.nombreDocumento} N° ${datos.folio}` : datos.nombreDocumento;
  const asunto = `${titulo} - ${datos.emisor.razonSocial}`;

  const lineas: string[] = [];
  lineas.push(`${datos.emisor.razonSocial}${datos.emisor.rut ? ` (RUT ${datos.emisor.rut})` : ''}`);
  lineas.push(titulo);
  lineas.push(fechaLarga(datos.fecha));
  lineas.push('');

  if (datos.items.length > 0) {
    lineas.push('Detalle');
    for (const item of datos.items) {
      lineas.push(`  ${item.cantidad} x ${item.nombre}: ${monto(item.subtotal)}`);
    }
    lineas.push('');
  }

  if (datos.neto) lineas.push(`Neto: ${monto(datos.neto)}`);
  if (datos.exento) lineas.push(`Exento: ${monto(datos.exento)}`);
  if (datos.iva) lineas.push(`IVA: ${monto(datos.iva)}`);
  if (datos.ila) lineas.push(`Impuesto adicional: ${monto(datos.ila)}`);
  lineas.push(`Total: ${monto(datos.total)}`);
  lineas.push('');

  lineas.push(
    datos.tributario
      ? 'Timbre Electronico DTE - Res. N 53 del SII. Puede verificar este documento en www.sii.cl'
      : 'Este comprobante respalda su compra y no es un documento tributario.'
  );
  lineas.push('');
  lineas.push(`Gracias por su compra en ${datos.emisor.razonSocial}.`);

  // Colores de la interfaz (front-end/src/app/theme/theme.ts). Los clientes de correo solo
  // respetan estilos en linea y maquetacion con tablas.
  const TH = 'padding:8px 12px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#64748b;background:#f8fafc;border-bottom:1px solid #e2e8f0';
  const TD = 'padding:10px 12px;font-size:14px;color:#0f172a;border-bottom:1px solid #e2e8f0';

  const filas = datos.items
    .map(
      (item) => `
        <tr>
          <td style="${TD}">${escapar(item.nombre)}</td>
          <td align="center" style="${TD}">${item.cantidad}</td>
          <td align="right" style="${TD};color:#64748b">${monto(item.precioUnitario)}</td>
          <td align="right" style="${TD}">${monto(item.subtotal)}</td>
        </tr>`
    )
    .join('');

  const tablaItems =
    datos.items.length === 0
      ? ''
      : `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid #e2e8f0;border-collapse:collapse">
        <tr>
          <th align="left" style="${TH}">Producto</th>
          <th align="center" style="${TH}">Cant.</th>
          <th align="right" style="${TH}">Precio</th>
          <th align="right" style="${TH}">Subtotal</th>
        </tr>${filas}
      </table>`;

  const parcial = (rotulo: string, valor?: number): string =>
    !valor
      ? ''
      : `<tr>
        <td style="padding:6px 16px;font-size:13px;color:#64748b">${rotulo}</td>
        <td align="right" style="padding:6px 16px;font-size:13px;color:#0f172a">${monto(valor)}</td>
      </tr>`;

  const leyenda = datos.tributario
    ? 'Timbre Electr&oacute;nico DTE &ndash; Res. N&deg; 53 del SII. Puede verificar este documento en www.sii.cl'
    : 'Este comprobante respalda su compra y <strong style="color:#0f172a">no es un documento tributario</strong>.';

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-collapse:collapse">
    <tr><td style="padding:20px 28px;background:#0f172a;border-bottom:4px solid #2563eb">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="font-size:22px;font-weight:700;color:#ffffff">Ges<span style="color:#3b82f6">Tock</span></td>
        <td align="right" style="font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#94a3b8">${escapar(datos.nombreDocumento)}</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 6px;font-size:22px;color:#0f172a">${escapar(titulo)}</h1>
      <p style="margin:0 0 20px;font-size:14px;color:#64748b">
        ${escapar(datos.emisor.razonSocial)}${datos.emisor.rut ? ` &middot; RUT ${escapar(datos.emisor.rut)}` : ''}<br>
        ${escapar(fechaLarga(datos.fecha))}
      </p>
      ${tablaItems}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-collapse:collapse">
        ${parcial('Neto', datos.neto)}
        ${parcial('Exento', datos.exento)}
        ${parcial('IVA', datos.iva)}
        ${parcial('Impuesto adicional', datos.ila)}
        <tr>
          <td style="padding:14px 16px;background:#0f172a;font-size:14px;color:#e2e8f0">Total pagado</td>
          <td align="right" style="padding:14px 16px;background:#0f172a;font-size:20px;font-weight:700;color:#ffffff">${monto(datos.total)}</td>
        </tr>
      </table>
      <p style="margin:0;font-size:13px;color:#64748b">${leyenda}</p>
    </td></tr>
    <tr><td style="padding:16px 28px;background:#f1f5f9;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b">
      Gracias por su compra en <strong style="color:#0f172a">${escapar(datos.emisor.razonSocial)}</strong>.
      Este comprobante se envi&oacute; desde <strong style="color:#0f172a">GesTock</strong> a pedido suyo en la caja.
    </td></tr>
  </table>
</body></html>`;

  return { asunto, texto: lineas.join('\n'), html };
}
