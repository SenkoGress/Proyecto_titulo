// src/shared/hooks/useAtajoMenu.ts
import { useEffect } from 'react'
import { useMenuStore } from '@/shared/stores/menuStore'

// la caja ya usa F1 a F4
export const TECLA_MENU = 'F9'

// esconder y mostrar el menu lateral con una tecla
export function useAtajoMenu() {
  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      if (evento.key !== TECLA_MENU || evento.repeat) return
      evento.preventDefault()
      useMenuStore.getState().alternar()
    }

    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [])
}
