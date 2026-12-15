// src/shared/hooks/useAtajoMenu.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useAtajoMenu } from '@/shared/hooks/useAtajoMenu'
import { useMenuStore } from '@/shared/stores/menuStore'

const presionar = (key: string, repeat = false) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { key, repeat }))

describe('useAtajoMenu', () => {
  beforeEach(() => {
    useMenuStore.getState().mostrar()
  })

  it('F9 esconde el menu y al repetirla lo devuelve', () => {
    renderHook(() => useAtajoMenu())

    presionar('F9')
    expect(useMenuStore.getState().oculto).toBe(true)

    presionar('F9')
    expect(useMenuStore.getState().oculto).toBe(false)
  })

  it('otras teclas no tocan el menu', () => {
    renderHook(() => useAtajoMenu())

    presionar('F4')
    presionar('Escape')
    expect(useMenuStore.getState().oculto).toBe(false)
  })

  it('dejar la tecla apretada no lo hace parpadear', () => {
    renderHook(() => useAtajoMenu())

    presionar('F9')
    presionar('F9', true)
    presionar('F9', true)
    expect(useMenuStore.getState().oculto).toBe(true)
  })

  it('al desmontar deja de escuchar', () => {
    const { unmount } = renderHook(() => useAtajoMenu())
    unmount()

    presionar('F9')
    expect(useMenuStore.getState().oculto).toBe(false)
  })
})
