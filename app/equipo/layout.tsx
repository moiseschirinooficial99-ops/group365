import type { Metadata } from 'next'
import { Urbanist } from 'next/font/google'
import Tema from '@/components/equipo/portal/Tema'
import './equipo.css'

const urbanist = Urbanist({ subsets: ['latin'], variable: '--font-eq', display: 'swap' })

export const metadata: Metadata = { title: 'Equipo 360', robots: { index: false, follow: false } }

export default function EquipoLayout({ children }: { children: React.ReactNode }) {
  return <div className={urbanist.variable}><Tema>{children}</Tema></div>
}
