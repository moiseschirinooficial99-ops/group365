// ═══════════════════════════════════════════════════════
// FIRMA ELECTRÓNICA DEL ACUERDO AGENTE 360 (solo servidor)
// Firma electrónica simple: firma manuscrita en pantalla + evidencias
// (fecha, IP, dispositivo, canal de acceso y huella SHA-256 del texto).
// ═══════════════════════════════════════════════════════
import { createHash } from 'crypto'
import { NextRequest } from 'next/server'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { getContractType, renderPlantilla } from './contracts'
import { direccionCompleta, domicilioEmpresa } from './config'
import { generateContractPdf } from './pdf'
import type { Agente } from './equipo'

export const TIPO_CONTRATO_AGENTE = 'acuerdo_agente'
export const REPRESENTANTE_G360 = 'José Luis Jiménez'

export type ContratoFirmado = {
  id: string
  agente_id: string
  tipo: string
  datos_json: Record<string, string>
  doc_hash: string
  firma_agente: string
  nombre_firmante_agente: string
  firmado_agente_at: string
  agente_ip: string | null
  agente_ua: string | null
  firma_g360: string | null
  firmante_g360: string | null
  firmado_g360_at: string | null
  g360_ip: string | null
}

// Los acuerdos firmados antes del 15-dic-2026 no guardan el domicilio de la empresa en sus datos:
// se les aplica el texto que tenían para que la huella siga coincidiendo. No cambiar.
const DOMICILIO_ANTERIOR = 'Carrer de la Costa Brava, 20, Reus (Tarragona)'

const hoy = () => new Date().toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long', year: 'numeric' })

// Datos del contrato con lo que hay del agente (para leer o firmar)
export function datosContrato(a: Agente, fecha = hoy()): Record<string, string> {
  return {
    nombre_destinatario: a.nombre,
    email_destinatario: a.email,
    dni_agente: a.dni || '',
    domicilio_agente: a.domicilio || '',
    telefono_agente: `+${a.telefono}`,
    representante: REPRESENTANTE_G360,
    domicilio_empresa: domicilioEmpresa(),
    fecha,
  }
}

// Huella del texto exacto que se firma
export function hashDocumento(datos: Record<string, string>): string {
  const def = getContractType(TIPO_CONTRATO_AGENTE)!
  const texto = renderPlantilla(def.plantilla, { ciudad: direccionCompleta(), domicilio_empresa: DOMICILIO_ANTERIOR, ...datos })
  return createHash('sha256').update(texto, 'utf8').digest('hex')
}

export function ipDe(req: NextRequest): string {
  return (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || ''
}

// Firma: PNG en data URL, tamaño razonable
export function firmaValida(f: unknown): f is string {
  return typeof f === 'string' && f.startsWith('data:image/png;base64,') && f.length > 1500 && f.length < 400_000
}

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' (hora de Madrid)'

// PDF del contrato + página final de firmas y evidencias
export async function pdfContratoFirmado(c: ContratoFirmado): Promise<Uint8Array> {
  const base = await generateContractPdf({ tipo: c.tipo, datos: { domicilio_empresa: DOMICILIO_ANTERIOR, ...c.datos_json } })
  const pdf = await PDFDocument.load(base)
  const page = pdf.addPage([595.28, 841.89])
  const reg = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const ESMERALDA = rgb(0x1f / 255, 0xa6 / 255, 0x7a / 255)
  const ORO = rgb(0xc9 / 255, 0xa6 / 255, 0x4e / 255)
  const NEGRO = rgb(0.04, 0.04, 0.04)
  const GRIS = rgb(0.35, 0.35, 0.35)
  const M = 56
  const W = 595.28

  // Cabecera de marca
  page.drawRectangle({ x: 0, y: 841.89 - 70, width: W, height: 70, color: NEGRO })
  page.drawText('GROUP', { x: M, y: 841.89 - 45, size: 20, font: bold, color: ESMERALDA })
  page.drawText('360', { x: M + bold.widthOfTextAtSize('GROUP ', 20), y: 841.89 - 45, size: 20, font: bold, color: ORO })

  let y = 841.89 - 110
  page.drawText('FIRMAS Y EVIDENCIAS DE FIRMA ELECTRÓNICA', { x: M, y, size: 13, font: bold, color: ESMERALDA })
  y -= 18
  page.drawText('Acuerdo Agente 360 — firma electrónica simple (Reglamento UE 910/2014, eIDAS)', { x: M, y, size: 9, font: reg, color: GRIS })
  y -= 30

  const bloque = async (titulo: string, firma: string | null, lineas: string[]) => {
    page.drawText(titulo, { x: M, y, size: 11, font: bold, color: NEGRO })
    y -= 8
    if (firma) {
      const img = await pdf.embedPng(Buffer.from(firma.split(',')[1], 'base64'))
      const escala = Math.min(220 / img.width, 80 / img.height)
      const w = img.width * escala
      const h = img.height * escala
      page.drawImage(img, { x: M, y: y - h, width: w, height: h })
      y -= h + 6
    } else {
      page.drawText('Pendiente de firma', { x: M, y: y - 30, size: 11, font: reg, color: GRIS })
      y -= 40
    }
    page.drawLine({ start: { x: M, y }, end: { x: M + 240, y }, thickness: 0.6, color: GRIS })
    y -= 14
    for (const l of lineas) {
      page.drawText(l, { x: M, y, size: 9, font: reg, color: NEGRO })
      y -= 13
    }
    y -= 18
  }

  await bloque('EL AGENTE', c.firma_agente, [
    `Nombre: ${c.nombre_firmante_agente}${c.datos_json.dni_agente ? `  ·  DNI/NIE: ${c.datos_json.dni_agente}` : ''}`,
    `Firmado: ${fechaHora(c.firmado_agente_at)}`,
    `IP: ${c.agente_ip || '—'}  ·  Acceso: enlace personal del portal enviado a su WhatsApp ${c.datos_json.telefono_agente || ''}`,
    `Dispositivo: ${(c.agente_ua || '—').slice(0, 95)}`,
  ])
  await bloque('POR GRUPO 360 INICIATIVAS S.L.', c.firma_g360, c.firmado_g360_at
    ? [`Nombre: ${c.firmante_g360 || REPRESENTANTE_G360}`, `Firmado: ${fechaHora(c.firmado_g360_at)}`, `IP: ${c.g360_ip || '—'}  ·  Acceso: panel de administración GROUP 360`]
    : [`Nombre: ${REPRESENTANTE_G360}`])

  page.drawText('Huella del documento (SHA-256 del texto firmado):', { x: M, y, size: 9, font: bold, color: NEGRO })
  y -= 13
  page.drawText(c.doc_hash, { x: M, y, size: 8, font: reg, color: GRIS })
  y -= 13
  const integra = hashDocumento(c.datos_json) === c.doc_hash
  page.drawText(integra ? 'Integridad verificada: el texto coincide con el firmado.' : 'ATENCIÓN: el texto no coincide con la huella firmada.', {
    x: M, y, size: 9, font: bold, color: integra ? ESMERALDA : rgb(0.8, 0.1, 0.1),
  })
  y -= 26
  for (const l of [
    'Ambas partes aceptan que la firma electrónica de este documento tiene la misma validez que la firma manuscrita.',
    'Cada parte puede descargar una copia del documento firmado desde su portal o panel de GROUP 360.',
  ]) {
    page.drawText(l, { x: M, y, size: 8, font: reg, color: GRIS })
    y -= 12
  }
  return pdf.save()
}
