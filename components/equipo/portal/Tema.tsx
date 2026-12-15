'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

type T = 'claro' | 'oscuro'
const Ctx = createContext<{ tema: T; cambiar: () => void }>({ tema: 'claro', cambiar: () => {} })

export default function Tema({ children }: { children: React.ReactNode }) {
  const [tema, setTema] = useState<T>('claro')
  useEffect(() => {
    try { if (localStorage.getItem('eq-tema') === 'oscuro') setTema('oscuro') } catch {}
  }, [])
  const cambiar = () => {
    const n: T = tema === 'claro' ? 'oscuro' : 'claro'
    setTema(n)
    try { localStorage.setItem('eq-tema', n) } catch {}
  }
  return <Ctx.Provider value={{ tema, cambiar }}><div className="eq" data-tema={tema}>{children}</div></Ctx.Provider>
}

export function BotonTema() {
  const { tema, cambiar } = useContext(Ctx)
  return (
    <button type="button" onClick={cambiar} aria-label={tema === 'claro' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
      className="h-11 w-11 shrink-0 rounded-full bg-[var(--card)] flex items-center justify-center">
      {tema === 'claro' ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  )
}

export function Marca() {
  return (
    <span className="flex items-center gap-2 text-lg font-bold tracking-tight whitespace-nowrap">
      <span className="h-8 px-2 rounded-full bg-[var(--lima)] text-[#101213] text-sm flex items-center">360</span>
      <span>GROUP <span className="font-medium text-[var(--sub)]">Equipo</span></span>
    </span>
  )
}
