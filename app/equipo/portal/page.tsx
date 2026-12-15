'use client'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, Building2, GraduationCap, LayoutGrid, Loader2, LogOut, Plus, User, Users } from 'lucide-react'
import { EntrarPortal, MiClave } from '@/components/equipo/AccesoPortal'
import FirmarContrato from '@/components/equipo/FirmarContrato'
import Agenda from '@/components/equipo/portal/Agenda'
import { Avatar, FotoPerfil } from '@/components/equipo/portal/Avatar'
import { Cifra, Filtros } from '@/components/equipo/portal/piezas'
import { NuevoCliente, TarjetaCliente, TarjetaTarea, TIPO_CLIENTE, vencida, type TipoCliente } from '@/components/equipo/portal/tarjetas'
import { BotonTema, Marca } from '@/components/equipo/portal/Tema'
import { Equipo, Formacion, h1, h2, Resumen } from '@/components/equipo/portal/vistas'
import { ESTADO_AGENTE_LABEL, type Aviso, type ClienteAgente, type EstadoAgente, type Reunion, type Tarea } from '@/lib/equipo'

type Datos = {
  agente: {
    id: string; nombre: string; foto: string | null; email: string; telefono: string; zona: string | null; estado: EstadoAgente
    autonomo: boolean; mentor: string | null; formacion: Record<string, string>; created_at: string; le_trajo: string
    dni: string; domicilio: string
  }
  contrato: { firmado_agente_at: string | null; firmado_g360_at: string | null; firmante_g360: string | null } | null
  tareas: Tarea[]; avisos: Aviso[]; reuniones: Reunion[]; clientes: ClienteAgente[]
  referidos: { nombre: string; estado: EstadoAgente; foto: string | null }[]
  objetivos: { id: string; label: string; meta: number; hecho: number }[]
  enlace_referido: string
  tiene_clave: boolean | null
}

const VISTAS = [
  { id: 'inicio', label: 'Inicio', icono: LayoutGrid },
  { id: 'clientes', label: 'Clientes', icono: Users },
  { id: 'formacion', label: 'Formación', icono: GraduationCap },
  { id: 'equipo', label: 'Equipo', icono: Building2 },
  { id: 'perfil', label: 'Mi perfil', icono: User },
] as const
type Vista = typeof VISTAS[number]['id']
type FiltroTarea = 'todas' | 'hoy' | 'vencidas' | 'hechas'

const VACIO: Record<FiltroTarea, string> = {
  todas: 'Estás al día. Cuando José Luis te asigne una tarea, aparecerá aquí.',
  hoy: 'Ninguna tarea vence hoy.',
  vencidas: 'No tienes tareas vencidas.',
  hechas: 'Aquí verás las tareas que vayas completando.',
}
const dia = (d: string | Date) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' })

function Portal() {
  const errorEnlace = useSearchParams().get('e') === 'enlace'
  const [d, setD] = useState<Datos | null>(null)
  const [sinSesion, setSinSesion] = useState(false)
  const [fallo, setFallo] = useState(false)
  const [vista, setVista] = useState<Vista>('inicio')
  const [filtro, setFiltro] = useState<FiltroTarea>('todas')
  const [tipo, setTipo] = useState<'todos' | TipoCliente>('todos')
  const [nuevo, setNuevo] = useState(false)
  const [guardando, setGuardando] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    setFallo(false)
    try {
      const r = await fetch('/api/equipo/portal', { cache: 'no-store' })
      if (r.status === 401) { setD(null); setSinSesion(true); return }
      if (!r.ok) throw new Error()
      setD(await r.json()); setSinSesion(false)
    } catch { setFallo(true) }
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const ir = (v: Vista) => { setVista(v); window.scrollTo({ top: 0 }) }
  const anadirCliente = () => { setNuevo(true); ir('clientes') }
  const abrirDeAgenda = (id: string) => {
    setVista('inicio'); setFiltro('todas')
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
  }
  const cambiar = async (clave: string, body: object) => {
    setGuardando(clave); setAviso('')
    try {
      const r = await fetch('/api/equipo/portal', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) throw new Error()
      await cargar()
    } catch {
      setAviso('No se ha guardado el cambio. Inténtalo de nuevo.')
    } finally {
      setGuardando(null)
    }
  }
  const salir = async () => {
    await fetch('/api/equipo/portal', { method: 'DELETE' })
    setD(null); setVista('inicio'); setSinSesion(true)
  }

  if (sinSesion) {
    return (
      <div className="min-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between"><Marca /><BotonTema /></div>
        <div className="flex-1 flex flex-col justify-center py-10">
          <EntrarPortal aviso={errorEnlace ? 'Ese enlace ya no es válido. Entra con tu correo y contraseña.' : undefined} onDentro={cargar} />
        </div>
      </div>
    )
  }
  if (!d) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 min-h-[80vh]">
        {fallo
          ? <><p>No se ha podido cargar tu portal.</p><button type="button" className="eq-btn" onClick={cargar}>Reintentar</button></>
          : <Loader2 className="animate-spin" aria-label="Cargando" />}
      </div>
    )
  }

  const a = d.agente
  const hoy = dia(new Date())
  const esteMes = (f: string | null) => !!f && dia(f).slice(0, 7) === hoy.slice(0, 7)
  const pendientes = d.tareas.filter(t => t.estado === 'pendiente')
  const hechas = d.tareas.filter(t => t.estado === 'hecha')
  const grupos: Record<FiltroTarea, Tarea[]> = {
    todas: pendientes,
    hoy: pendientes.filter(t => t.fecha_limite && dia(t.fecha_limite) === hoy),
    vencidas: pendientes.filter(vencida),
    hechas,
  }
  const tareas = grupos[filtro]
  const nVencidas = grupos.vencidas.length
  const clientesMes = d.clientes.filter(c => esteMes(c.created_at)).length
  const sinFirmar = !d.contrato?.firmado_agente_at
  const sinClave = d.tiene_clave === false
  const clientes = d.clientes.filter(c => tipo === 'todos' || c.tipo === tipo)

  const nav = (movil: boolean) => VISTAS.map(v => {
    const activa = vista === v.id
    const estilo = movil
      ? `h-12 min-w-0 gap-1.5 text-sm font-semibold ${activa ? 'flex-[2.2] bg-[var(--lima)] text-[#101213]' : 'flex-1 text-[var(--inv-txt)]'}`
      : `h-12 w-12 transition-colors ${activa ? 'bg-[var(--inv)] text-[var(--inv-txt)]' : 'bg-[var(--card)] hover:bg-[var(--soft)]'}`
    return (
      <button key={v.id} type="button" onClick={() => ir(v.id)} aria-current={activa ? 'page' : undefined} title={v.label}
        className={`relative rounded-full flex items-center justify-center ${estilo}`}>
        <v.icono size={19} className="shrink-0" />
        <span className={movil && activa ? 'truncate' : 'sr-only'}>{v.label}</span>
        {v.id === 'perfil' && (sinFirmar || sinClave) && <span aria-hidden="true" className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-[#F2777A]" />}
      </button>
    )
  })

  return (
    <>
      <header className="flex flex-wrap lg:flex-nowrap items-center gap-3 lg:gap-5">
        <Marca />
        <div className="order-last lg:order-none w-full lg:w-auto lg:flex-1 min-w-0">
          <Agenda reuniones={d.reuniones} tareas={pendientes} onAbrir={abrirDeAgenda} />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <BotonTema />
          <button type="button" onClick={() => ir('perfil')} aria-label="Mi perfil">
            <Avatar nombre={a.nombre} foto={a.foto} className="!bg-[var(--card)]" />
          </button>
        </div>
      </header>

      <div className="flex gap-6 mt-7 pb-28 lg:pb-8">
        <nav aria-label="Secciones" className="hidden lg:flex flex-col gap-2 sticky top-6 self-start">{nav(false)}</nav>

        <main key={vista} className="eq-vista flex-1 min-w-0">
          {aviso && <p role="alert" className="mb-4 rounded-full bg-[var(--mal-bg)] text-[var(--mal)] px-5 py-3 text-sm font-medium">{aviso}</p>}

          {vista === 'inicio' && (
            <>
              <div className="flex flex-wrap items-center gap-x-10 gap-y-6 mb-8">
                <div className="flex items-center gap-4 w-full sm:w-auto">
                  <FotoPerfil nombre={a.nombre} foto={a.foto} onSubida={cargar} />
                  <div className="min-w-0">
                    <h1 className="text-3xl sm:text-4xl font-medium tracking-tight break-words">Hola, {a.nombre.split(' ')[0]}</h1>
                    <p className="text-[var(--sub)]">{ESTADO_AGENTE_LABEL[a.estado]}{a.mentor ? ` · Mentor: ${a.mentor}` : ''}</p>
                  </div>
                </div>
                <button type="button" className="eq-btn" onClick={anadirCliente}><Plus size={18} /> Añadir cliente</button>
                <div className="flex flex-wrap gap-x-4 sm:gap-x-8 gap-y-5">
                  <Cifra n={pendientes.length} label="pendientes" extra={nVencidas ? `${nVencidas} ${nVencidas === 1 ? 'vencida' : 'vencidas'}` : undefined} mal />
                  <Cifra n={hechas.filter(t => esteMes(t.completed_at)).length} label="hechas este mes" />
                  <Cifra n={d.clientes.length} label="clientes" extra={clientesMes ? `+${clientesMes} ${clientesMes === 1 ? 'nuevo' : 'nuevos'}` : undefined} />
                </div>
              </div>

              {(sinFirmar || sinClave) && (
                <button type="button" onClick={() => ir('perfil')} className="rounded-[26px] p-5 bg-[var(--inv)] text-[var(--inv-txt)] w-full flex items-center gap-4 text-left mb-8">
                  <span className="flex-1">
                    <b className="block text-lg font-semibold">{sinFirmar ? 'Firma tu contrato' : 'Crea tu contraseña'}</b>
                    <span className="text-sm text-[var(--inv-sub)]">
                      {sinFirmar ? `Léelo y fírmalo aquí mismo${sinClave ? '. También te falta crear tu contraseña' : ''}.` : 'Entrarás siempre con tu correo, desde cualquier sitio.'}
                    </span>
                  </span>
                  <span className="h-12 w-12 shrink-0 rounded-full bg-[var(--lima)] text-[#101213] flex items-center justify-center"><ArrowRight size={20} /></span>
                </button>
              )}

              <div className="grid xl:grid-cols-[minmax(0,1fr)_330px] gap-8">
                <div className="min-w-0 space-y-10">
                  <section>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mb-4">
                      <h2 className={h2}>Tus tareas</h2>
                      <Filtros etiqueta="Filtrar tareas" valor={filtro} onChange={setFiltro} opciones={[
                        { id: 'todas', label: 'Todas', n: pendientes.length },
                        { id: 'hoy', label: 'Hoy', n: grupos.hoy.length },
                        { id: 'vencidas', label: 'Vencidas', n: nVencidas },
                        { id: 'hechas', label: 'Hechas', n: hechas.length },
                      ]} />
                    </div>
                    {tareas.length === 0 ? <div className="eq-tarjeta text-[var(--sub)]">{VACIO[filtro]}</div> : (
                      <div className="grid sm:grid-cols-2 min-[1400px]:grid-cols-3 gap-4">
                        {tareas.map((t, i) => (
                          <TarjetaTarea key={t.id + t.estado} t={t} destacada={i === 0 && filtro !== 'hechas'} guardando={guardando === t.id}
                            onMarcar={(hecha, resultado) => cambiar(t.id, { tarea_id: t.id, estado: hecha ? 'hecha' : 'pendiente', resultado })} />
                        ))}
                      </div>
                    )}
                  </section>

                  <section>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <h2 className={h2}>Últimos clientes</h2>
                      {d.clientes.length > 0 && <button type="button" className="text-sm font-semibold underline underline-offset-4 py-2" onClick={() => ir('clientes')}>Ver todos</button>}
                    </div>
                    {d.clientes.length === 0 ? (
                      <div className="eq-tarjeta flex flex-wrap items-center justify-between gap-4">
                        <p className="text-[var(--sub)]">Añade tu primer cliente y quedará a tu nombre.</p>
                        <button type="button" className="eq-btn-linea" onClick={anadirCliente}><Plus size={17} /> Añadir cliente</button>
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 min-[1400px]:grid-cols-3 gap-4">{d.clientes.slice(0, 3).map(c => <TarjetaCliente key={c.id} c={c} />)}</div>
                    )}
                  </section>
                </div>
                <Resumen reuniones={d.reuniones} objetivos={d.objetivos} avisos={d.avisos} />
              </div>
            </>
          )}

          {vista === 'clientes' && (
            <>
              <div className="flex flex-wrap items-center gap-x-8 gap-y-4 mb-6">
                <h1 className={h1}>Clientes</h1>
                {!nuevo && <button type="button" className="eq-btn" onClick={() => setNuevo(true)}><Plus size={18} /> Añadir cliente</button>}
                <Filtros<'todos' | TipoCliente> etiqueta="Filtrar clientes" valor={tipo} onChange={setTipo} opciones={[
                  { id: 'todos', label: 'Todos', n: d.clientes.length },
                  ...(Object.keys(TIPO_CLIENTE) as TipoCliente[]).map(k => ({ id: k, label: TIPO_CLIENTE[k], n: d.clientes.filter(c => c.tipo === k).length })),
                ]} />
              </div>
              {nuevo && <NuevoCliente onCerrar={() => setNuevo(false)} onGuardado={() => { setNuevo(false); setTipo('todos'); cargar() }} />}
              {clientes.length === 0
                ? <div className="eq-tarjeta text-[var(--sub)]">{d.clientes.length ? 'No tienes clientes de este tipo.' : 'Aún no tienes clientes. Los que añadas quedan a tu nombre y José Luis recibe el aviso.'}</div>
                : <div className="grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">{clientes.map(c => <TarjetaCliente key={c.id} c={c} />)}</div>}
            </>
          )}

          {vista === 'formacion' && <Formacion hechos={a.formacion} guardando={guardando} onMarcar={(paso, hecho) => cambiar(paso, { paso, hecho })} />}
          {vista === 'equipo' && <Equipo enlace={d.enlace_referido} referidos={d.referidos} />}

          {vista === 'perfil' && (
            <div className="max-w-3xl space-y-5">
              <div className="flex flex-wrap items-center gap-5 mb-3">
                <FotoPerfil nombre={a.nombre} foto={a.foto} size={112} onSubida={cargar} />
                <div className="min-w-[190px] flex-1">
                  <h1 className="text-3xl sm:text-4xl font-medium tracking-tight break-words">{a.nombre}</h1>
                  <p className="text-[var(--sub)]">+{a.telefono}{a.zona ? ` · ${a.zona}` : ''} · Te trajo: {a.le_trajo}</p>
                  {!a.foto && <p className="text-sm mt-1">Pulsa el círculo para poner tu foto.</p>}
                </div>
                <button type="button" onClick={salir} className="eq-btn-linea"><LogOut size={16} /> Cerrar sesión</button>
              </div>
              <section className={`eq-tarjeta ${sinFirmar ? 'ring-2 ring-[var(--lima)]' : ''}`}>
                <h2 className={`${h2} mb-3`}>Mi contrato</h2>
                <FirmarContrato agente={{ nombre: a.nombre, dni: a.dni, domicilio: a.domicilio }} contrato={d.contrato} onFirmado={cargar} />
              </section>
              {d.tiene_clave !== null && <MiClave email={a.email} tieneClave={d.tiene_clave} onGuardada={cargar} />}
            </div>
          )}
        </main>
      </div>

      <nav aria-label="Secciones" className="lg:hidden fixed z-30 bottom-3 inset-x-3 rounded-full bg-[var(--inv)] p-1.5 flex shadow-xl">{nav(true)}</nav>
    </>
  )
}

export default function PortalAgentePage() {
  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 py-5">
      <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="animate-spin" /></div>}><Portal /></Suspense>
    </div>
  )
}
