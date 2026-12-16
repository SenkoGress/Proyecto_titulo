// src/features/inventario/components/visual/TablaInventario.tsx
import { useMemo } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { formatoClp } from '@/shared/utils/formatoClp'
import { BarraStock } from '@/features/inventario/components/visual/BarraStock'
import { calcularMargen } from '@/features/inventario/utils/calculosInventario'
import { AccionesProducto } from '@/features/inventario/components/compartidos/AccionesProducto'
import { EtiquetaProductoNuevo } from '@/features/inventario/components/compartidos/EtiquetaProductoNuevo'
import { ultimoCierreZ } from '@/features/inventario/utils/productoNuevo'
import { useHistorialCaja } from '@/features/caja/hooks/useCaja'
import type { ProductoInventario } from '@/features/inventario/types'
import { CELDA_APILADA } from '@/features/inventario/utils/celdaApilada'
import { MiniaturaProducto } from '@/features/inventario/components/compartidos/MiniaturaProducto'
import { estaActivo } from '@/features/inventario/utils/bajaProducto'

type Acciones = {
  onEditar: (producto: ProductoInventario) => void
  onAjustar: (producto: ProductoInventario) => void
  onMerma: (producto: ProductoInventario) => void
  onHistorial: (producto: ProductoInventario) => void
  onBaja: (producto: ProductoInventario) => void
}

type Props = Acciones & {
  productos: ProductoInventario[]
  cargando: boolean
}

// columnas de la tabla: todas vienen de GET /pos/inventory, nada inventado
function armarColumnas(acciones: Acciones, ultimoZ: Date | null, hayFotos: boolean): GridColDef<ProductoInventario>[] {
  return [
  ...(hayFotos
    ? [{
        field: 'imagen',
        headerName: '',
        width: 60,
        sortable: false,
        filterable: false,
        renderCell: (parametros: { row: ProductoInventario }) => (
          <Box sx={CELDA_APILADA}>
            <MiniaturaProducto imagen={parametros.row.imagen} nombre={parametros.row.nombre} />
          </Box>
        ),
      } as GridColDef<ProductoInventario>]
    : []),
  {
    field: 'sku',
    headerName: 'SKU / Codigo',
    width: 150,
    renderCell: (parametros) => (
      <Box sx={CELDA_APILADA}>
        <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
          {parametros.row.sku}
        </Typography>
        <Typography component="div" variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
          {parametros.row.codigo_barra}
        </Typography>
      </Box>
    ),
  },
  {
    field: 'nombre',
    headerName: 'Producto y proveedor',
    flex: 1,
    minWidth: 220,
    renderCell: (parametros) => (
      <Box sx={CELDA_APILADA}>
        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', minWidth: 0 }}>
          <Typography variant="body2" noWrap sx={{ fontWeight: 600, minWidth: 0 }}>
            {parametros.row.nombre}
          </Typography>
          <EtiquetaProductoNuevo producto={parametros.row} ultimoZ={ultimoZ} />
          {!estaActivo(parametros.row) && <Chip size="small" label="Dado de baja" variant="outlined" />}
        </Box>
        <Typography component="div" variant="caption" color="text.secondary">
          {parametros.row.proveedor_nombre ?? 'Sin proveedor asignado'}
        </Typography>
      </Box>
    ),
  },
  {
    field: 'categoria',
    headerName: 'Categoria',
    width: 130,
    renderCell: (parametros) => <Chip size="small" label={parametros.row.categoria ?? 'Sin categoria'} />,
  },
  {
    field: 'stock_actual',
    headerName: 'Stock actual',
    width: 130,
    renderCell: (parametros) => <BarraStock producto={parametros.row} />,
  },
  {
    field: 'precio_compra',
    headerName: 'P. Costo',
    width: 100,
    align: 'right',
    headerAlign: 'right',
    valueFormatter: (valor: number) => formatoClp(valor),
  },
  {
    field: 'precio_venta',
    headerName: 'P. Venta',
    width: 100,
    align: 'right',
    headerAlign: 'right',
    renderCell: (parametros) => <Typography sx={{ fontWeight: 700 }}>{formatoClp(parametros.row.precio_venta)}</Typography>,
  },
  {
    field: 'margen',
    headerName: 'Margen',
    width: 90,
    align: 'right',
    headerAlign: 'right',
    valueGetter: (_valor, fila) => calcularMargen(fila.precio_compra, fila.precio_venta),
    renderCell: (parametros) => {
      const margen = calcularMargen(parametros.row.precio_compra, parametros.row.precio_venta)
      return (
        <Typography variant="body2" color={margen >= 30 ? 'success.main' : 'text.secondary'} sx={{ fontWeight: 600 }}>
          {margen.toFixed(1)}%
        </Typography>
        )
      },
    },
    {
      field: 'acciones',
      headerName: '',
      width: 60,
      sortable: false,
      filterable: false,
      align: 'center',
      renderCell: (parametros) => (
        <AccionesProducto
          activo={estaActivo(parametros.row)}
          onEditar={() => acciones.onEditar(parametros.row)}
          onAjustar={() => acciones.onAjustar(parametros.row)}
          onMerma={() => acciones.onMerma(parametros.row)}
          onHistorial={() => acciones.onHistorial(parametros.row)}
          onBaja={() => acciones.onBaja(parametros.row)}
        />
      ),
    },
  ]
}

// tabla del catalogo, con paginacion (mui x-data-grid)
export function TablaInventario({ productos, cargando, onEditar, onAjustar, onMerma, onHistorial, onBaja }: Props) {
  const historial = useHistorialCaja()
  const ultimoZ = useMemo(() => ultimoCierreZ(historial.data), [historial.data])

  const hayFotos = useMemo(() => productos.some((p) => p.imagen), [productos])

  const columnas = useMemo(
    () => armarColumnas({ onEditar, onAjustar, onMerma, onHistorial, onBaja }, ultimoZ, hayFotos),
    [onEditar, onAjustar, onMerma, onHistorial, onBaja, ultimoZ, hayFotos],
  )

  return (
    <Box sx={{ height: 560 }}>
      <DataGrid
        rows={productos}
        columns={columnas}
        loading={cargando}
        getRowHeight={() => 64}
        initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
        pageSizeOptions={[10, 25, 50]}
        disableRowSelectionOnClick
      />
    </Box>
  )
}
