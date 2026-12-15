// src/shared/components/layout/MainLayout.test.tsx
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { MainLayout } from '@/shared/components/layout/MainLayout'
import { useMenuStore } from '@/shared/stores/menuStore'

const presionarF9 = () =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F9' }))
  })

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<div>contenido</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('MainLayout', () => {
  // jsdom no trae matchMedia y el tema lo consulta
  beforeAll(() => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
  })

  beforeEach(() => {
    useMenuStore.getState().mostrar()
  })

  it('parte con el menu a la vista y su tecla', () => {
    montar()

    expect(screen.getByText('TERMINAL POS')).toBeInTheDocument()
    expect(screen.getByLabelText('Ocultar el menú lateral')).toBeInTheDocument()
  })

  it('F9 esconde el menu y deja la tecla para devolverlo', () => {
    montar()

    presionarF9()
    expect(screen.queryByText('TERMINAL POS')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Mostrar el menú lateral')).toBeInTheDocument()

    presionarF9()
    expect(screen.getByText('TERMINAL POS')).toBeInTheDocument()
  })

  it('la pantalla sigue montada con el menu escondido', () => {
    montar()

    presionarF9()
    expect(screen.getByText('contenido')).toBeInTheDocument()
  })
})
