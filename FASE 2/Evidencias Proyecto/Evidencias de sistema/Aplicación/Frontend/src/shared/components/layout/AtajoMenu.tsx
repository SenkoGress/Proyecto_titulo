// src/shared/components/layout/AtajoMenu.tsx
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Tooltip from '@mui/material/Tooltip'
import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft'
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight'
import { useMenuStore } from '@/shared/stores/menuStore'
import { TECLA_MENU } from '@/shared/hooks/useAtajoMenu'

type Props = {
  oculto: boolean
  color?: string
  borde?: string
}

// tecla para esconder el menu, tambien se puede hacer clic
export function AtajoMenu({ oculto, color = 'text.secondary', borde = 'divider' }: Props) {
  const alternar = useMenuStore((estado) => estado.alternar)
  const Flecha = oculto ? KeyboardDoubleArrowRightIcon : KeyboardDoubleArrowLeftIcon
  const accion = oculto ? 'Mostrar' : 'Ocultar'

  return (
    <Tooltip title={`${accion} el menú (${TECLA_MENU})`} placement={oculto ? 'right' : 'bottom'}>
      <ButtonBase
        onClick={alternar}
        aria-label={`${accion} el menú lateral`}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.25,
          px: 0.75,
          py: 0.25,
          borderRadius: 1.5,
          border: 1,
          borderColor: borde,
          color,
          '&:hover': { bgcolor: 'rgba(148, 163, 184, 0.16)' },
        }}
      >
        <Flecha sx={{ fontSize: 16 }} />
        <Box component="span" sx={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.4 }}>
          {TECLA_MENU}
        </Box>
      </ButtonBase>
    </Tooltip>
  )
}
