// src/features/inventario/utils/bajaProducto.test.ts
import { describe, expect, it } from 'vitest'
import { contarDadosDeBaja, estaActivo, soloActivos } from '@/features/inventario/utils/bajaProducto'

const catalogo = [
  { id: 'a', activo: 1 },
  { id: 'b', activo: 0 },
  { id: 'c', activo: 1 },
]

describe('Productos dados de baja', () => {
  it('lee el 1 y el 0 que guarda la base', () => {
    expect(estaActivo({ activo: 1 })).toBe(true)
    expect(estaActivo({ activo: 0 })).toBe(false)
  })

  it('sqlite devuelve el booleano como numero y a veces como texto', () => {
    expect(estaActivo({ activo: '1' as unknown as number })).toBe(true)
    expect(estaActivo({ activo: '0' as unknown as number })).toBe(false)
  })

  it('deja fuera los dados de baja sin tocar el resto', () => {
    expect(soloActivos(catalogo).map((producto) => producto.id)).toEqual(['a', 'c'])
  })

  it('cuenta los dados de baja para el boton que los muestra', () => {
    expect(contarDadosDeBaja(catalogo)).toBe(1)
    expect(contarDadosDeBaja([])).toBe(0)
  })
})
