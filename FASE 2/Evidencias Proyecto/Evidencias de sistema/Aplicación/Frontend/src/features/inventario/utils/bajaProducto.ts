// src/features/inventario/utils/bajaProducto.ts

// lo unico que hace falta para saber si un producto sigue a la venta
type ConEstado = { activo: number }

// el backend guarda activo como 1 o 0
export function estaActivo(producto: ConEstado): boolean {
  return Number(producto.activo) !== 0
}

// GET /pos/inventory trae tambien los dados de baja; GET /pos/products ya no los manda
export function soloActivos<T extends ConEstado>(productos: T[]): T[] {
  return productos.filter(estaActivo)
}

export function contarDadosDeBaja(productos: ConEstado[]): number {
  return productos.filter((producto) => !estaActivo(producto)).length
}
