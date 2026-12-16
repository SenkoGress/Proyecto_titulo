// src/features/inventario/components/compartidos/AccionesProducto.tsx
import { useState } from 'react'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import EditOutlined from '@mui/icons-material/EditOutlined'
import InventoryOutlined from '@mui/icons-material/Inventory2Outlined'
import DeleteSweepOutlined from '@mui/icons-material/DeleteSweepOutlined'
import HistoryOutlined from '@mui/icons-material/HistoryOutlined'
import BlockOutlined from '@mui/icons-material/BlockOutlined'
import RestoreOutlined from '@mui/icons-material/RestoreOutlined'
import Divider from '@mui/material/Divider'
import { usePuedeAdministrar } from '@/features/auth/stores/sesionStore'

export type AccionesProductoProps = {
  onEditar: () => void
  onAjustar: () => void
  onMerma: () => void
  onHistorial: () => void
  onBaja: () => void
  activo: boolean
}

// menu de acciones de cada fila del inventario
export function AccionesProducto({ onEditar, onAjustar, onMerma, onHistorial, onBaja, activo }: AccionesProductoProps) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  // el cajero consulta y registra mermas; editar y ajustar stock es del administrador (RF-04)
  const esAdmin = usePuedeAdministrar()

  function elegir(accion: () => void) {
    setAncla(null)
    accion()
  }

  return (
    <>
      <IconButton
        size="small"
        onClick={(evento) => setAncla(evento.currentTarget)}
        aria-label="Mas acciones de este producto"
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>

      <Menu anchorEl={ancla} open={Boolean(ancla)} onClose={() => setAncla(null)}>
        {esAdmin && (
          <MenuItem onClick={() => elegir(onEditar)}>
            <ListItemIcon>
              <EditOutlined fontSize="small" />
            </ListItemIcon>
            <ListItemText>Editar producto</ListItemText>
          </MenuItem>
        )}

        {esAdmin && (
          <MenuItem onClick={() => elegir(onAjustar)}>
            <ListItemIcon>
              <InventoryOutlined fontSize="small" />
            </ListItemIcon>
            <ListItemText>Ajustar stock</ListItemText>
          </MenuItem>
        )}

        <MenuItem onClick={() => elegir(onMerma)}>
          <ListItemIcon>
            <DeleteSweepOutlined fontSize="small" />
          </ListItemIcon>
          <ListItemText>Registrar merma</ListItemText>
        </MenuItem>

        <MenuItem onClick={() => elegir(onHistorial)}>
          <ListItemIcon>
            <HistoryOutlined fontSize="small" />
          </ListItemIcon>
          <ListItemText>Ver movimientos</ListItemText>
        </MenuItem>

        {esAdmin && <Divider />}

        {esAdmin && (
          <MenuItem onClick={() => elegir(onBaja)}>
            <ListItemIcon>
              {activo ? <BlockOutlined fontSize="small" /> : <RestoreOutlined fontSize="small" />}
            </ListItemIcon>
            <ListItemText>{activo ? 'Dar de baja' : 'Reactivar'}</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  )
}
