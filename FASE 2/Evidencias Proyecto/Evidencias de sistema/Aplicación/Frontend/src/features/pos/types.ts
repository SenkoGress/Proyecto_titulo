// src/features/pos/types.ts
// tipos segun backend/src/routes/pos.routes.ts

// producto (GET /pos/products)
export type Producto = {
  id: string
  tenant_id: string
  sku: string
  codigo_barra: string | null
  nombre: string
  stock_actual: number
  stock_minimo: number
  precio_venta: number
  categoria: string | null
  activo: number
  lote: string | null
  fecha_vencimiento: string | null
  impuesto_adicional_codigo: number | null // ila segun la tabla del SII: 24, 25, 26, 27, 271
  impuesto_adicional_tasa: number | null
}

export type RespuestaProductos = {
  success: boolean
  count: number
  data: Producto[]
}

// estado del terminal (GET /pos/status)
export type EstadoPos = {
  success: boolean
  status: 'ONLINE' | 'SYNC_PENDING' | 'OFFLINE'
  cloud_online: boolean
  pending_dirty_count: number
  last_synced_at: string | null
  device_id: string
  tenant_id: string
  // pasarelas que el local tiene configuradas en pagos.json
  pasarelas_configuradas?: MetodoPago[]
  // como cobra la caja con tarjeta: en simulado aprueba sin cobrarle a nadie
  modo?: ModoPagos
}

export type ModoPagos = 'simulado' | 'sandbox' | 'produccion'

// pasarelas de la tabla metodos_pago
export type MetodoPago = 'EFECTIVO' | 'TRANSBANK' | 'MERCADOPAGO' | 'SUMUP' | 'RUTPAY'

// con tarjeta, lo que declara el cajero. Si el terminal informa el tipo, manda el terminal
export type TipoTarjeta = 'CREDITO' | 'DEBITO'

// boleta (39) o factura (33) electronica
export type TipoComprobante = 'BOLETA' | 'FACTURA'

// datos que exige el SII para emitir una factura
export type ReceptorEmpresa = {
  rut: string
  razon_social: string
  giro: string
  direccion: string
  comuna: string
  ciudad: string
}

// item que se envia al checkout
export type ItemCheckout = {
  producto_id: string
  cantidad: number
  precio_unitario: number
  nombre: string
  sku: string
  codigo_ila?: number
}

// body de POST /pos/checkout
export type PeticionCheckout = {
  tenant_id: string
  usuario_id: string
  // id del intento de cobro: si el mismo llega dos veces el servidor responde la venta sin cobrarla otra vez
  venta_id: string
  items: ItemCheckout[]
  metodo_pago: MetodoPago
  tipo_comprobante: TipoComprobante
  rut_cliente?: string
  receptor_empresa?: ReceptorEmpresa
  tipo_tarjeta?: TipoTarjeta
}

// resultado tributario: con tarjeta puede ser voucher en vez de boleta
export type DteEmitido = {
  tipoDocumento: string
  esTributarioDte: boolean
  mensajeLegal: string
  fecha: string
  dteId?: string
  folio?: number
  tipoDte?: number
  qrUrl?: string
  tedXml?: string
  // el folio lo genero la caja porque el local no ha cargado un CAF del SII
  folio_provisional?: boolean
  totales?: {
    neto: number
    iva: number
    exento: number
    total: number
    desgloseIla?: { codigo: number; nombre: string; tasa: number; monto: number }[]
  }
}

// venta guardada (respuesta 201)
export type VentaRegistrada = {
  saleId: string
  // la venta ya estaba registrada: el servidor la devolvio sin cobrar de nuevo
  duplicada?: boolean
  folio: string
  total: number
  unidades: number
  dte: DteEmitido | null
  contiene_alcohol: boolean
  payment_method: string
  payment_status: string
  payment_transaction_id: string | null
  is_dirty: number
  sync_status: string
  latency_ms: number
  // d.s. 977/96: lo vencido que salio en esta venta; vacio si no hubo
  productos_vencidos?: { producto_id: string; nombre: string; fecha_vencimiento: string; cantidad: number }[]
}

export type RespuestaCheckout = {
  success: boolean
  data: VentaRegistrada
}

// documentos de factura que no estan en la nube, separados por lo que le falta a cada uno
export type RespaldoDocumentos = {
  respaldados: number
  omitidos: number
  // los que el proximo ciclo va a intentar y puede lograr
  pendientes: number
  // quedo la referencia pero el archivo no esta en el equipo
  sin_archivo: number
  en_proceso_ocr: number
  fallidos_ocr: number
}

// respuesta de POST /pos/sync: ventas, cola de facturas y respaldo de documentos
export type ResultadoSync = {
  success: boolean
  // subieron algunas ventas y fallaron otras: es exito con cuentas, no fracaso
  partial?: boolean
  message: string
  synced_sales_count?: number
  failed_sales_count?: number
  // agotaron los intentos: no se reintentan solas
  stopped_sales_count?: number
  catalog_backup?: { productos_nuevos: number; proveedores_nuevos: number }
  // la bajada del catalogo fallo: antes se tragaba como aviso y la pantalla decia que salio bien
  catalog_pull_error?: string | null
  pending_dirty_count?: number
  invoice_queue?: { por_revisar: number; fallidas: number; pendientes: number }
  invoice_document_backup?: RespaldoDocumentos
  cloud_online: boolean
}
