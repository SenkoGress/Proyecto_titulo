// src/features/inventario/components/compartidos/DialogoBajaProducto.tsx
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Button from '@mui/material/Button'
import Box from '@mui/material/Box'
import Alert from '@mui/material/Alert'
import Typography from '@mui/material/Typography'
import { obtenerMensajeError } from '@/lib/api/apiError'
import { useCambiarEstadoProducto } from '@/features/inventario/hooks/useInventario'
import { estaActivo } from '@/features/inventario/utils/bajaProducto'
import type { ProductoInventario } from '@/features/inventario/types'

type Props = {
  abierto: boolean
  producto: ProductoInventario | null
  onCerrar: () => void
}

// un producto que ya se vendio no se puede borrar: la base lo impide y su boleta quedaria sin a que apuntar
export function DialogoBajaProducto({ abierto, producto, onCerrar }: Props) {
  const cambio = useCambiarEstadoProducto()

  if (!producto) return null

  const activo = estaActivo(producto)
  const hecho = cambio.isSuccess

  function confirmar() {
    cambio.mutate({ id: producto!.id, activo: !activo })
  }

  return (
    <Dialog open={abierto} onClose={onCerrar} maxWidth="xs" fullWidth>
      <DialogTitle>
        {activo ? `Dar de baja ${producto.nombre}` : `Reactivar ${producto.nombre}`}
      </DialogTitle>

      <DialogContent dividers>
        {!hecho && activo && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Typography variant="body2">
              {producto.nombre} ({producto.sku}) sale del inventario y deja de aparecer en la caja.
            </Typography>

            <Alert severity="info">
              No se borra. Sus ventas, mermas y movimientos se conservan, y puedes reactivarlo
              cuando quieras marcando "Ver dados de baja".
            </Alert>

            {producto.stock_actual > 0 && (
              <Alert severity="warning">
                Todavia quedan {producto.stock_actual} unidades en stock. Si se perdieron o se
                vencieron, conviene registrar la merma antes, para que el descuadre quede explicado.
              </Alert>
            )}
          </Box>
        )}

        {!hecho && !activo && (
          <Typography variant="body2">
            {producto.nombre} vuelve al inventario y se puede volver a vender en la caja.
          </Typography>
        )}

        {hecho && (
          <Alert severity="success">
            {activo
              ? `${producto.nombre} quedo dado de baja.`
              : `${producto.nombre} volvio al inventario.`}
          </Alert>
        )}

        {cambio.isError && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {obtenerMensajeError(cambio.error)}
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        {hecho ? (
          <Button variant="contained" onClick={onCerrar} autoFocus>
            Listo
          </Button>
        ) : (
          <>
            <Button onClick={onCerrar}>Cancelar</Button>
            <Button
              variant="contained"
              color={activo ? 'error' : 'primary'}
              onClick={confirmar}
              disabled={cambio.isPending}
            >
              {cambio.isPending ? 'Guardando...' : activo ? 'Dar de baja' : 'Reactivar'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
