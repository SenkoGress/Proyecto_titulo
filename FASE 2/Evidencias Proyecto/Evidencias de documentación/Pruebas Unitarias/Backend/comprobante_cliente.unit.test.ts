import { redactarComprobanteCliente, DatosComprobante } from '../../backend/src/notifications/comprobante-cliente';

function boleta(cambios: Partial<DatosComprobante> = {}): DatosComprobante {
  return {
    nombreDocumento: 'BOLETA ELECTRÓNICA',
    tributario: true,
    folio: 1042,
    fecha: '2026-12-15T16:30:00',
    emisor: { razonSocial: 'ALMACEN DON TITO SPA', rut: '76.123.456-0' },
    items: [
      { nombre: 'Coca Cola 1.5 L', cantidad: 2, precioUnitario: 1890, subtotal: 3780 },
      { nombre: 'Pan Blanco 750 g', cantidad: 1, precioUnitario: 1690, subtotal: 1690 }
    ],
    neto: 4597,
    iva: 873,
    exento: 0,
    ila: 0,
    total: 5470,
    ...cambios
  };
}

describe('comprobante que se le manda al cliente', () => {
  it('el asunto lleva el documento, su folio y el local', () => {
    const { asunto } = redactarComprobanteCliente(boleta());

    expect(asunto).toContain('BOLETA ELECTRÓNICA');
    expect(asunto).toContain('1042');
    expect(asunto).toContain('ALMACEN DON TITO SPA');
  });

  it('lista los productos con su cantidad y su total en pesos', () => {
    const { texto, html } = redactarComprobanteCliente(boleta());

    expect(texto).toContain('2 x Coca Cola 1.5 L');
    expect(texto).toContain('Pan Blanco 750 g');
    // el monto va en pesos chilenos, sin decimales
    expect(texto).toContain('$5.470');
    expect(html).toContain('$5.470');
  });

  it('el documento tributario lleva la leyenda del SII', () => {
    const { texto, html } = redactarComprobanteCliente(boleta());

    expect(texto).toContain('www.sii.cl');
    expect(html).toContain('www.sii.cl');
  });

  it('una venta sin documento dice que no es tributaria y no inventa folio', () => {
    const { asunto, texto, html } = redactarComprobanteCliente(
      boleta({
        nombreDocumento: 'COMPROBANTE DE VENTA',
        tributario: false,
        folio: undefined,
        neto: undefined,
        iva: undefined
      })
    );

    expect(asunto).toContain('COMPROBANTE DE VENTA');
    expect(asunto).not.toContain('N°');
    expect(texto).toContain('no es un documento tributario');
    expect(texto).not.toContain('www.sii.cl');
    expect(html).toContain('no es un documento tributario');
  });

  it('los parciales en cero no se muestran', () => {
    const { texto } = redactarComprobanteCliente(boleta({ exento: 0, ila: 0 }));

    expect(texto).not.toContain('Exento');
    expect(texto).not.toContain('Impuesto adicional');
    expect(texto).toContain('IVA');
  });

  it('el nombre del producto no puede romper el html del correo', () => {
    const { html } = redactarComprobanteCliente(
      boleta({ items: [{ nombre: 'Jugo <b>Néctar</b>', cantidad: 1, precioUnitario: 990, subtotal: 990 }] })
    );

    expect(html).toContain('Jugo &lt;b&gt;N');
    expect(html).not.toContain('<b>Néctar</b>');
  });

  it('no filtra identificadores internos de la venta', () => {
    const { texto, html } = redactarComprobanteCliente(boleta());

    expect(texto).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    expect(html).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});
