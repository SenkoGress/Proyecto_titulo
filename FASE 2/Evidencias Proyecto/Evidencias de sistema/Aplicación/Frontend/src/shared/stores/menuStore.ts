// src/shared/stores/menuStore.ts
import { create } from 'zustand'

type MenuState = {
  oculto: boolean
  alternar: () => void
  mostrar: () => void
}

// solo en memoria: al recargar el menu vuelve
export const useMenuStore = create<MenuState>()((set) => ({
  oculto: false,
  alternar: () => set((estado) => ({ oculto: !estado.oculto })),
  mostrar: () => set({ oculto: false }),
}))

// saber si el menu esta escondido
export function useMenuOculto(): boolean {
  return useMenuStore((estado) => estado.oculto)
}
