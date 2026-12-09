// src/features/ventas/api/ventas.api.ts
import { httpClient } from '@/lib/api/httpClient'
import { endpoints } from '@/lib/api/endpoints'
import { tenantActual, usuarioActualId } from '@/features/auth/utils/identidad'
import type {
  ItemDevolucion,
  MedioDevolucion,
  RespuestaDevolucion,
  RespuestaDtes,
  RespuestaTransacciones,
} from '@/features/ventas/types'

// ventas y devoluciones, de la mas nueva a la mas antigua. Sin fechas el servidor manda los ultimos
// 31 dias, o las 100 mas recientes si en ese plazo hay menos
export async function obtenerTransacciones() {
  const { data } = await httpClient.get<RespuestaTransacciones>(endpoints.pos.transacciones)
  return data
}

// documentos tributarios emitidos, para saber que comprobante tiene cada venta
export async function obtenerDtesEmitidos() {
  // esta ruta lee "tenantId" (no tenant_id)
  const { data } = await httpClient.get<RespuestaDtes>(endpoints.dte.lista, {
    params: { tenantId: tenantActual(), limit: 200 },
  })
  return data.data
}

// devuelve a la cola una venta que agoto sus intentos. No toca la venta, solo la vuelve a ofrecer
export async function reintentarVenta(ventaId: string) {
  const { data } = await httpClient.post<{ success: boolean; message: string }>(
    endpoints.pos.reintentarVenta(ventaId),
    { tenant_id: tenantActual() },
  )
  return data
}

// devuelve una venta: repone el stock y emite nota de credito (dte 61)
export async function registrarDevolucion(variables: {
  ventaId: string
  motivo: string
  items?: ItemDevolucion[]
  medioDevolucion?: MedioDevolucion
}) {
  const { data } = await httpClient.post<RespuestaDevolucion>(endpoints.pos.devolucion, {
    tenant_id: tenantActual(),
    usuario_id: usuarioActualId(),
    venta_id: variables.ventaId,
    motivo: variables.motivo,
    medio_devolucion: variables.medioDevolucion,
    items_devolucion: variables.items,
  }, { timeout: 180000 }) // si se pago con tarjeta, el servidor espera a que la maquina anule el cobro
  return data
}
