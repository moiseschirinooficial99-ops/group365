// ═══════════════════════════════════════════════════════
// CONFIGURACIÓN CENTRAL — GROUP 360 INICIATIVAS
// Edita este archivo para personalizar toda la web
// ═══════════════════════════════════════════════════════

export const config = {
  // ── EMPRESA ──────────────────────────────────────────
  empresa: {
    nombre: 'GROUP 360',
    nombreCompleto: 'GRUPO 360 INICIATIVAS S.L.',
    slogan: 'Iniciativas',
    nif: 'B13911979',
    descripcion: 'Asesoría patrimonial inmobiliaria 360°. Cartera de activos prime, estrategias de inversión y gestión vacacional en España.',
    fundada: '2010',
    experiencia: '15+',
  },

  // ── CONTACTO ─────────────────────────────────────────
  contacto: {
    email: 'info@group360iniciativas.com',
    whatsapp: '34611251818',
    whatsappDisplay: '+34 611 25 18 18',
    direccion: 'Carrer de la Costa Brava, 20',
    codigoPostal: '43205',
    ciudad: 'Reus',
    provincia: 'Tarragona',
    pais: 'España',
    web: 'https://group360iniciativas.com',
    // Horario de la OFICINA (solo con cita previa). Las citas con José Luis van aparte: lib/citas.ts (HORARIO).
    horarioOficina: 'Lunes a viernes, de 9:00 a 12:00 y de 17:00 a 20:00',
    tramosOficina: [{ abre: '09:00', cierra: '12:00' }, { abre: '17:00', cierra: '20:00' }],
  },

  // ── PORTAL eXp ───────────────────────────────────────
  // Portal del agente dentro de eXp Spain (10minuteswebsite).
  //
  // REACTIVADO a 08/09/2026: verificado en directo (home y /valora-tu-casa)
  // que el dominio ya sirve la cuenta 7183 de José Luis / GROUP 360
  // INICIATIVAS, no la de otro agente. eXp confirmó la corrección.
  exp: {
    portal: 'https://joseluisjimenez.exp-spain.com',
    portalActivo: true,
    agente: 'José Luis Jiménez',
    rol: 'Team Leader · Red inmobiliaria global',
  },

  // ── REDES SOCIALES ───────────────────────────────────
  redes: {
    instagram: 'https://www.instagram.com/group360iniciativas',
    tiktok: 'https://www.tiktok.com/@group360iniciativas',
    facebook: '',
    linkedin: '',
    youtube: '',
  },

  // ── COLORES ──────────────────────────────────────────
  colores: {
    primario: '#1B7F6F',
    secundario: '#C9A84C',
    fondo: '#0F1419',
    fondoCard: '#161D26',
    texto: '#8B96A5',
  },

  // ── TEXTOS LANDING (HERO) ────────────────────────────
  hero: {
    tagline: 'Visión 360° del Mercado Inmobiliario',
    titulo: 'Propiedades Premium',
    tituloDestacado: 'En España',
    subtitulo: 'Propiedades premium en las mejores ubicaciones de España. Asesoría experta, resultados garantizados.',
    ctaPrimario: 'Explorar Propiedades',
    ctaSecundario: 'Hablar con un Experto',
  },

  // ── ESTADÍSTICAS ─────────────────────────────────────
  stats: {
    propiedadesVendidas: 320,
    clientesSatisfechos: 180,
    anosExperiencia: 15,
    roiPromedio: '5.2',
  },

  // ── SERVICIOS ────────────────────────────────────────
  servicios: [
    {
      num: '01',
      titulo: 'Compra de Propiedades',
      desc: 'Te guiamos en cada paso de la compra, desde la búsqueda hasta la firma en notaría con total seguridad jurídica.',
      href: '/compras',
    },
    {
      num: '02',
      titulo: 'Alquileres Turísticos',
      desc: 'Villas exclusivas en las mejores ubicaciones de España. Alta ocupación y retorno vacacional garantizado.',
      href: '/alquileres',
    },
    {
      num: '03',
      titulo: 'Inversión Inmobiliaria',
      desc: 'Asesoría estratégica con ROI del 4-6% anual. Oportunidades seleccionadas que no llegan al mercado abierto.',
      href: '/inversores',
    },
    {
      num: '04',
      titulo: 'Deuda Bancaria',
      desc: 'Propiedades 15-25% bajo precio de mercado. Proceso legal completo con negociación directa al banco.',
      href: '/inversores',
    },
  ],

  // ── TESTIMONIOS ──────────────────────────────────────
  testimonios: [
    {
      nombre: 'Carlos M.',
      ubicacion: 'Madrid',
      texto: 'Invertí €180.000 en Madrid y obtengo €750 al mes. El proceso fue completamente transparente y el equipo siempre estuvo disponible.',
      roi: '5%',
    },
    {
      nombre: 'Ana García',
      ubicacion: 'Valencia',
      texto: 'Encontré mi villa ideal en la Costa del Sol. Atención excepcional desde el primer contacto y una gestión verdaderamente impecable.',
      roi: '6%',
    },
    {
      nombre: 'Roberto L.',
      ubicacion: 'Barcelona',
      texto: 'La propiedad bancaria que compramos estaba un 20% por debajo del precio de mercado. Un servicio verdaderamente exclusivo.',
      roi: '5.7%',
    },
  ],

  // ── ZONAS DE OPERACIÓN ───────────────────────────────
  zonas: ['Madrid', 'Barcelona', 'Costa del Sol', 'Valencia', 'Alicante', 'Marbella', 'Sevilla', 'Bilbao', 'Tarragona', 'Reus'],

  // ── ZONAS COSTA DORADA — buscador local (José Luis) ──
  // Área operativa diaria de José Luis. Su cobertura real es más amplia
  // (Tarragona, Cataluña, Barcelona y un poco más vía la red eXp), pero
  // el buscador de la web se centra en estas zonas del día a día.
  zonasCostaDorada: ['Tarragona', 'Reus', 'Salou', 'Cambrils', 'Vila-seca', 'Torredembarra'],

  // ── INVERSIÓN — PROCESO ──────────────────────────────
  inversion: {
    reserva: '€6.000',
    descuentoMercado: '15-25%',
    honorarios: '€20.000',
    roiMin: '4%',
    roiMax: '6%',
    respuestaBanco: '7 días hábiles',
    firmaNotarial: '30-90 días',
  },

  // ── PORTAL INVERSORES ────────────────────────────────
  inversores: {
    titulo: 'Inversión Inmobiliaria Inteligente',
    subtitulo: 'Accede a oportunidades que no llegan al mercado. Dashboard personalizado, alertas exclusivas y gestor dedicado.',
  },

  // ── SEO ──────────────────────────────────────────────
  seo: {
    titulo: 'GROUP 360 INICIATIVAS — Inmobiliaria Premium España',
    descripcion: 'Asesoría patrimonial inmobiliaria en España. Cartera de activos prime, inversión en activos distressed y gestión vacacional. GROUP 360 INICIATIVAS — Visión 360° del mercado.',
    keywords: 'inmobiliaria españa, propiedades premium, inversión inmobiliaria, alquiler turístico, deuda bancaria',
    ogImage: '/logo.png',
  },
} as const

// Version de Graph API de Meta usada por WhatsApp Cloud API. v18.0 fue
// descontinuada por Meta el 26/01/2026; actualizado a la version activa
// recomendada. Revisar https://developers.facebook.com/docs/graph-api/changelog
// antes de que venza (Meta suele dar ~2 anos de vida por version).
export const WA_GRAPH_VERSION = 'v26.0'

// Helpers
export const waLink = (msg?: string) =>
  `https://wa.me/${config.contacto.whatsapp}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`

export const direccionCompleta = () =>
  `${config.contacto.ciudad}, ${config.contacto.provincia}`

// Domicilio de la empresa con calle (contratos, pie de los PDF y web)
export const domicilioEmpresa = () =>
  `${config.contacto.direccion}, ${config.contacto.codigoPostal} ${config.contacto.ciudad} (${config.contacto.provincia})`
