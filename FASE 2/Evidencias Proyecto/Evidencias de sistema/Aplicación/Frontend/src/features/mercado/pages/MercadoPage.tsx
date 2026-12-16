// src/features/mercado/pages/MercadoPage.tsx
import { useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'
import Alert from '@mui/material/Alert'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import OpenInNewOutlined from '@mui/icons-material/OpenInNewOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import { Ayuda } from '@/shared/components/ui/Ayuda'
import { Migas } from '@/shared/components/ui/Migas'
import { useInventario } from '@/features/inventario/hooks/useInventario'
import {
  SITIOS,
  VISTAS,
  hayVisorIncrustado,
  pideCuenta,
  terminoDeBusqueda,
  urlDeBusqueda,
  urlDeVista,
  vistaPideCuenta,
} from '@/features/mercado/utils/busquedaMercado'
import type { SitioMercado, VistaMercado } from '@/features/mercado/utils/busquedaMercado'

// mirar que se esta vendiendo afuera, y de paso a cuanto, sin salir del sistema
export function MercadoPage() {
  const inventario = useInventario()
  const [pestana, setPestana] = useState(0)
  const [vista, setVista] = useState<VistaMercado>('tendencias')
  const [sitio, setSitio] = useState<SitioMercado>('aliexpress')
  const [termino, setTermino] = useState('')

  const incrustado = useMemo(() => hayVisorIncrustado(), [])
  const buscando = pestana === 1
  const url = buscando ? urlDeBusqueda(sitio, termino) : urlDeVista(vista)
  const descripcion = VISTAS.find((v) => v.id === vista)!.descripcion

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box>
        <Migas rutas={['Compras', 'Tendencias del mercado']} />
        <Typography variant="h1" sx={{ mb: 0.5 }}>
          Tendencias del mercado
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Mira que se esta vendiendo afuera y a cuanto. GesTock no calcula ni compara estos precios:
          muestra el sitio tal cual, solo para verlo, y tu decides.
        </Typography>
      </Box>

      <Tabs value={pestana} onChange={(_, valor: number) => setPestana(valor)}>
        <Tab label="Que se vende" />
        <Tab label="Buscar un producto" />
      </Tabs>

      <Paper variant="outlined" sx={{ p: 2, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        {buscando ? (
          <>
            <TextField
              select
              size="small"
              label="Producto del catalogo"
              value=""
              onChange={(evento) => setTermino(evento.target.value)}
              sx={{ minWidth: 260 }}
            >
              {(inventario.data ?? []).map((producto) => (
                <MenuItem key={producto.id} value={producto.nombre}>
                  {producto.nombre}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              size="small"
              label="O escribe que buscar"
              value={termino}
              onChange={(evento) => setTermino(evento.target.value)}
              sx={{ flexGrow: 1, minWidth: 220 }}
            />

            <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}>
              <ToggleButtonGroup
                value={sitio}
                exclusive
                size="small"
                onChange={(_, valor: SitioMercado | null) => valor && setSitio(valor)}
              >
                {SITIOS.map((opcion) => (
                  <ToggleButton key={opcion.id} value={opcion.id}>
                    {opcion.nombre}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              <Ayuda texto="Donde se busca el producto. AliExpress contesta sin pedir cuenta; Mercado Libre pide iniciar sesion para ver el listado." />
            </Box>
          </>
        ) : (
          <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}>
            <ToggleButtonGroup
              value={vista}
              exclusive
              size="small"
              onChange={(_, valor: VistaMercado | null) => valor && setVista(valor)}
            >
              {VISTAS.map((opcion) => (
                <ToggleButton key={opcion.id} value={opcion.id}>
                  {opcion.nombre}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Ayuda texto="Lo que se esta vendiendo afuera. Las dos vistas de Mercado Libre hoy piden cuenta; la de AliExpress se ve sin iniciar sesion." />
          </Box>
        )}
      </Paper>

      {buscando ? (
        <>
          {termino && (
            <Typography variant="caption" color="text.secondary">
              Buscando "{terminoDeBusqueda(termino)}". Se quitan el envase y el formato de caja, que
              no se usan para buscar en el mercado.
            </Typography>
          )}
          {pideCuenta(sitio) && (
            <Alert severity="warning">
              Mercado Libre pide iniciar sesion para ver el listado de un producto. Las dos vistas de
              la pestaña anterior si se ven sin cuenta.
            </Alert>
          )}
        </>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="caption" color="text.secondary">
            {descripcion}
          </Typography>

          {vistaPideCuenta(vista) && (
            <Alert severity="warning">
              Mercado Libre dejo de mostrar esta pagina sin cuenta. La sesion no se inicia aca
              dentro: usa el boton de abajo para verla en tu navegador, o elige la vista de
              AliExpress, que si se ve.
            </Alert>
          )}
        </Box>
      )}

      {/* el visor incrustado es una vista de navegador de verdad y solo existe en el escritorio */}
      {incrustado ? (
        <Paper variant="outlined" sx={{ flexGrow: 1, minHeight: 420, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {url ? (
            <>
              {/* el visor es solo para mirar: los clics estan desactivados y nada se compra desde la caja */}
              <Box
                sx={{
                  px: 1.5,
                  py: 0.75,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  borderBottom: 1,
                  borderColor: 'divider',
                  bgcolor: 'action.hover',
                }}
              >
                <VisibilityOutlined fontSize="small" color="action" />
                <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1 }}>
                  Solo para mirar. Se puede desplazar la pagina, pero los enlaces y los botones de
                  compra estan desactivados.
                </Typography>
                <Button
                  size="small"
                  startIcon={<OpenInNewOutlined />}
                  onClick={() => window.open(url, '_blank', 'noopener')}
                >
                  Abrir en el navegador
                </Button>
              </Box>

              <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                <webview src={url} style={{ width: '100%', height: '100%' }} />
              </Box>
            </>
          ) : (
            <Box sx={{ p: 4, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                Elige un producto o escribe que buscar.
              </Typography>
            </Box>
          )}
        </Paper>
      ) : (
        <Alert
          severity="info"
          action={
            url && (
              <Button
                size="small"
                startIcon={<OpenInNewOutlined />}
                onClick={() => window.open(url, '_blank', 'noopener')}
              >
                Abrir
              </Button>
            )
          }
        >
          El sitio se muestra adentro solo en la aplicacion instalada. Desde el navegador se abre en
          una pestaña aparte.
        </Alert>
      )}
    </Box>
  )
}
