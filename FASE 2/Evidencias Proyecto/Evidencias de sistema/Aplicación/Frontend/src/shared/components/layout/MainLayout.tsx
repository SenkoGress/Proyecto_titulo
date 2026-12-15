// src/shared/components/layout/MainLayout.tsx
import { Suspense } from 'react'
import { Outlet } from 'react-router'
import Box from '@mui/material/Box'
import { MenuLateral } from '@/shared/components/layout/MenuLateral'
import { BarraSuperior } from '@/shared/components/layout/BarraSuperior'
import { BarraSuperiorTecnica } from '@/shared/components/layout/BarraSuperiorTecnica'
import { AtajoMenu } from '@/shared/components/layout/AtajoMenu'
import { useEsModoTecnico } from '@/shared/stores/modoVistaStore'
import { useMenuOculto } from '@/shared/stores/menuStore'
import { useAtajoMenu } from '@/shared/hooks/useAtajoMenu'
import { Cargando } from '@/shared/components/ui/Cargando'

// estructura comun: menu + barra + contenido
export function MainLayout() {
  const esModoTecnico = useEsModoTecnico()
  const menuOculto = useMenuOculto()

  useAtajoMenu()

  return (
    <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {!menuOculto && <MenuLateral />}

      <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'stretch' }}>
          {/* sin menu, la tecla queda aca */}
          {menuOculto && (
            <Box
              sx={{
                display: 'grid',
                placeItems: 'center',
                px: 1.5,
                bgcolor: 'background.paper',
                borderBottom: 1,
                borderBottomColor: 'divider',
              }}
            >
              <AtajoMenu oculto />
            </Box>
          )}

          {/* barra segun el modo */}
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            {esModoTecnico ? <BarraSuperiorTecnica /> : <BarraSuperior />}
          </Box>
        </Box>

        {/* pantalla actual */}
        <Box sx={{ flexGrow: 1, overflow: 'hidden', p: 2 }}>
          <Suspense fallback={<Cargando />}>
            <Outlet />
          </Suspense>
        </Box>
      </Box>
    </Box>
  )
}
