// src/features/ventas/hooks/useVentas.ts
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { trasVender } from '@/lib/query/invalidar'
import {
  obtenerDtesEmitidos,
  obtenerTransacciones,
  registrarDevolucion,
  reintentarVenta,
} from '@/features/ventas/api/ventas.api'
import { INTERVALO_REFRESCO_MS, VIGENCIA_LARGA_MS } from '@/lib/query/queryClient'

// ventas y devoluciones registradas
export function useTransacciones() {
  return useQuery({
    queryKey: ['pos', 'transacciones'],
    queryFn: obtenerTransacciones,
    refetchInterval: INTERVALO_REFRESCO_MS,
    select: (respuesta) => respuesta.data,
  })
}

// cuantas ventas muestra el servidor y cuantas hay: sirve para avisar que la lista viene recortada
export function useRecorteTransacciones() {
  return useQuery({
    queryKey: ['pos', 'transacciones'],
    queryFn: obtenerTransacciones,
    refetchInterval: INTERVALO_REFRESCO_MS,
    select: (respuesta) => ({ mostradas: respuesta.count, total: respuesta.total }),
  })
}

// un dte emitido ya no cambia, no vale la pena repedirlos seguido
export function useDtesEmitidos() {
  return useQuery({
    queryKey: ['dte', 'lista'],
    queryFn: obtenerDtesEmitidos,
    staleTime: VIGENCIA_LARGA_MS,
  })
}

// la venta vuelve a la cola, pero no sube hasta la proxima sincronizacion
export function useReintentarVenta() {
  const clienteQuery = useQueryClient()

  return useMutation({
    mutationFn: reintentarVenta,
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: ['pos', 'transacciones'] })
      clienteQuery.invalidateQueries({ queryKey: ['pos', 'estado'] })
    },
  })
}

// devolucion: cambia stock, ventas y documentos emitidos
export function useDevolucion() {
  const clienteQuery = useQueryClient()

  return useMutation({
    mutationFn: registrarDevolucion,
    onSuccess: () => {
      trasVender(clienteQuery)
    },
  })
}
