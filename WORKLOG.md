
## 2026-11-01 — WhatsApp sin funcionar
- Último mensaje guardado: 21-oct 09:20. Desde entonces no entra ningún mensaje al webhook (el webhook guarda el entrante ANTES de responder, así que no es el token: Meta ha dejado de enviarlos).
- Justo antes: alguien "de Helpfono" escribió al bot diciendo que tramitaba la portabilidad del número y pidiendo un código SMS. Hipótesis: el número salió de la API de WhatsApp Cloud (portabilidad o registro en otra app con ese SMS).
- El token de `.env.local` está caducado (12-ago); producción usa otro en Vercel. `app_settings.whatsapp_token` está vacío.
- Pendiente: mirar el estado del número en WhatsApp Manager y preguntar al cliente si pidió la portabilidad.
- Vercel CLI instalada, sesión eliuchirino-3369 y carpeta enlazada a 360group. Producción OK (último despliegue Ready, hace 24 días). Las variables WHATSAPP_* existen en Vercel.

## 2026-11-02 — Revisión completa + informe para el cliente
- Informe para el cliente: `INFORME_REVISION_2026-11.md` (fallos, agentes actuales y plan en 3 fases).
- Urgentes: WhatsApp caído; faltan en Vercel NEXT_PUBLIC_META_PIXEL_ID / GA (campaña sin medición); falta N8N_CONTRACT_WEBHOOK_URL (el envío de contratos falla).
- Seguridad pendiente: POST /api/leads mete el body sin filtrar; GET /api/investment-opportunities devuelve las privadas sin login; refresh-wa-token sin auth; webhooks WA/Telegram sin verificar firma; login sin límite de intentos y cookie = ADMIN_SECRET.
- Scoring premia Madrid/Marbella en vez de Costa Dorada; sitemap sin fichas /propiedades/[id]; el bot ignora audios e imágenes.
- Cambio de número de WhatsApp en marcha: abiertos WhatsApp Manager (WABA 1747480553348187) y la app de Meta (968681136164152).
- Revisión web pública (añadida al informe, 3.7–3.11): el form de la home marca "enviado" aunque falle (no mira res.ok); /propiedades/[id] es client component y descarga /api/properties entero (887 KB, 218 props) para mostrar una → sin SEO por ficha ni og:image propia; claims "garantizado"; testimonios de Madrid; faltan /aviso-legal, /cookies y banner de consentimiento; 207/218 props son de eXp y 0 vendidas (casos de éxito vacíos). El número de WhatsApp está centralizado en lib/config.ts (contacto.whatsapp).

## 2026-11-02 — PDF → oportunidad/propiedad con IA
- Panel: en **Oportunidades** y **Nueva propiedad** se sube un PDF (o foto). Claude (opus-5-5) rellena los campos y las fotos JPEG que trae el PDF se extraen con pdf-lib y se suben solas a `property-images`.
- El PDF va directo a Supabase con URL firmada (bucket privado `property-docs`, se crea solo, máx. 20 MB): así se salta el límite de 4,5 MB de Vercel.
- Rutas nuevas: `/api/admin/documents/upload-url` y `/api/admin/documents/analyze`. Lógica en `lib/documentAnalyzer.ts`; cliente en `lib/uploadDocument.ts`.
- Fix: al publicar una oportunidad con "avisar a inversores", el envío de WhatsApp ahora se espera (antes era una promesa suelta que Vercel podía cortar).
- Probado: extracción de fotos con PDF de prueba (2/2 fotos buenas; descarta logo, CMYK y duplicada). `next build` OK. La lectura con IA solo se puede probar en producción/preview.
- WhatsApp: el 611 sigue Conectado; Meta envía al webhook pero respondemos 401 porque `META_APP_SECRET` en Vercel no coincide con la app 968681136164152. Pendiente que Moisés la actualice.

## 2026-11-02 — Bot conversacional + base para campañas (PR #10)
- Bot WhatsApp: saludo humano primero, mensajes de 1-3 frases, una pregunta por mensaje, captación paso a paso (nombre → qué busca → zona → presupuesto/plazo → llamada). Regla de seguridad: nunca códigos SMS ni portabilidades. max_tokens 500 → 350.
- Anuncios "clic a WhatsApp" de Meta: el `referral` del primer mensaje crea el lead con source `anuncio_meta_whatsapp` + titular/ID del anuncio, aviso por Telegram y la IA conecta con lo que ofrecía el anuncio.
- Web: `lib/attribution.ts` guarda UTM + clic de anuncio (fbclid/gclid) 30 días; todos los formularios (sendLead) y el registro de inversores mandan "Origen campaña" al CRM.
- Píxel de Meta: el código ya existe (Analytics + trackLead); falta NEXT_PUBLIC_META_PIXEL_ID.

## 2026-11-02 — Bot: conocimiento inmobiliario, estilos A/B/C y simulador
- `lib/botKnowledge.ts`: conocimiento del sector (compra, arras, gastos, ITP Cataluña por tramos, Golden Visa eliminada, licencias HUT y Decreto-ley 3/2023 con caducidad nov-2028, Registro Único de alquiler corto desde jul-2025, zonas Costa Dorada, técnica comercial y persuasión honesta). Revisar cada trimestre.
- Estilos en prueba: A consultivo, B directo, C historias. Cada teléfono tiene siempre el mismo (hash del número). Comparativa: `GET /api/admin/bot-estilos?dias=30` (conversaciones, enganchados, con nombre, citas, ganados).
- Prompt sacado a `lib/botPrompt.ts` (lo comparten webhook y simulador). Quitado "riesgo cero" y rentabilidades como promesa.
- Simulador: `npx tsx scripts/probar-bot.ts [A|B|C] [cliente]` → 6 clientes ficticios conversan con el bot; transcripción en `pruebas-bot/` (gitignored).
- Producción: PR #9 y #10 ya mergeados y desplegados (ruta de documentos responde 401 sin sesión = OK).

## 2026-11-02 — Ajustes del bot tras el simulador
- Primera prueba (6 clientes): buen saludo y cierre de llamadas, pero mensajes de 55–122 palabras, rechazó hablar inglés, dijo "garantizado" y "no pagas abogados", inventó un rango de precio y el estado de licencias de La Pineda, y usaba **negrita** Markdown.
- Arreglo: RECORDATORIO_FINAL al final del prompt (idioma del cliente, ≤50 palabras, formato WhatsApp, sin precios/valoraciones, sin estado de licencias por municipio, sin "garantizado/blindado", citas las confirma José Luis), limpieza de "garantizado/blindado" en el prompt base, `toWhatsAppFormat()` antes de enviar y max_tokens 350 → 250. El simulador marca ahora esas palabras.
- 2ª prueba: inglés OK, sin precios ni licencias inventados, sin ** , 41–56 palabras de media (inversor 91 y cortado a mitad de frase). Ajuste: max_tokens 320 + recorte automático a la última frase completa (`cerrarFrase`), sin plazos prometidos ("hoy mismo") ni cifras de negociación, estilo C con historias de 2-3 frases.

## 2026-11-03 — Arreglo subida de PDF/flyer en el panel (PR #13)
- Error al subir PDF en Oportunidades. La IA funciona (probada en local con clave de prod); el fallo estaba en la subida.
- `uploadToSignedUrl` con un File lo enviaba como formulario e ignoraba contentType → ahora bytes en crudo con tipo explícito.
- Tipo por extensión, aviso HEIC, errores legibles por paso (preparar/subir/analizar), maxDuration 300 s, fotos en paralelo.
- gh: la cuenta activa era klarospro; cambiada a moiseschirinooficial99-ops (`gh auth switch`).

## 2026-11-03 — Causa real del error de subida: clave Supabase con BOM (PR #14)
- Tras PR #13 el panel mostró: "Failed to execute 'set' on 'Headers': String contains non ISO-8859-1 code point".
- En Vercel Production `NEXT_PUBLIC_SUPABASE_ANON_KEY` empieza por `﻿` (BOM al pegarla). Rompe toda llamada a Supabase desde el navegador (subida PDF, login inversores).
- Fix: `next.config.js` limpia las variables de Supabase antes de incrustarlas; `lib/supabase.ts` también. Probado con build con BOM → bundle limpio.
- Pendiente Moisés: volver a pegar la clave limpia en Vercel (Settings → Environment Variables).

## 2026-11-12 — Voz (Alejandra) en producción + citas sin solapes
- PR #15 desplegado: agente de voz Alejandra (ElevenLabs + Twilio), «Llámame ahora» en la ficha y llamada desde WhatsApp. Apagado hasta poner en Vercel `NEXT_PUBLIC_VOZ_ACTIVA=1` (+ redeploy) y `ELEVENLABS_AGENT_ID`. Verificación 23/24 (único fallo: webhook WA sin firma, esperado con `WHATSAPP_SKIP_SIGNATURE=1`).
- Citas por voz: antes de guardar, se comprueba que no se pise con otra cita activa (no cancelada/no_show); si choca, Alejandra propone el siguiente hueco libre de ese día (pasos de 30 min, hasta las 20:00). El panel sigue permitiendo solapes a mano.
- Nombre: la voz es Alejandra (voz de mujer); el bot de WhatsApp sigue siendo Alejandro. Corregidos notas, avisos de Telegram y el texto del botón.
- Horario de citas por voz: de 9:00 a 19:00 (Madrid); la cita tiene que terminar a las 19:00. Fuera de horario, Alejandra propone otra hora. Constante `HORARIO` en lib/citas.ts.

## 2026-11-12 — WhatsApp: llamada inmediata y primer mensaje
- Prueba real: «quiero que me llames» no lanzaba la llamada (la detección solo cogía «llámame», «me puedes llamar»…) y el bot mandó un mensaje vacío. Ampliada la detección (me llames, llamarme, llámeme, me puede llamar…; «no me llames» no cuenta) y nunca se envía un mensaje vacío (si piden llamada, aviso a Telegram).
- Primer mensaje cuando viene de una ficha: ya no repite los datos del piso; saluda, pide el nombre y luego pregunta si quiere visita o que le llamemos ahora.

## 2026-11-19 — Contabilidad: extractos bancarios, quién sube y envío mensual (rama feat/contabilidad-extractos)
- Extractos: se leen con IA y se guardan cada movimiento (`movimientos_bancarios`) con su signo y saldo; cuadre automático contra el saldo final. No entran en IVA.
- Quién sube: campo `subido_por` (Moisés / José Luis / Telegram). En Telegram, un extracto es el archivo con la palabra «extracto» en el pie.
- ZIP trimestral y mensual con `movimientos_bancarios.csv` y carpeta `extractos/`.
- Envío automático el día 5 (cron) del mes anterior a `GESTORA_EMAIL` por Resend. Solo marca "enviado" si el correo se acepta.
- Pendiente de Moisés: ejecutar `db/sql_contabilidad_extractos.sql` (tras volcado) y poner en Vercel `GESTORA_EMAIL`, `RESEND_API_KEY`, `EMAIL_FROM` (dominio verificado) y `CRON_SECRET`.
- Sin commit ni PR todavía.
- Llamada desde WhatsApp: antes de llamar se extrae el nombre que el cliente escribió en el chat (y se guarda en el lead); Alejandra le saluda por su nombre. Si no lo dijo, `nombre` va vacío y Alejandra se lo pregunta (regla en el prompt de ElevenLabs).

## 2026-12-12 — Campañas de llamadas + Asistente IA del panel
- **/admin/campanas**: importar base de datos (CSV) → Alejandra llama desde el 611 251 818 (ELEVENLABS_CAMPANA_PHONE_ID), capta, agenda visita/valoración y deja el resultado en el CRM (lead nuevo o actualizado, seguimientos, Telegram). Reintentos, horario L–V 10–14 / 16–20:30, lista `do_not_call`, modo automático (tanda cada 3 min con la pantalla abierta).
- **/admin/asistente**: chat Claude (opus-5-5) con herramientas sobre WhatsApp, CRM, agenda, campañas y marketing/vídeos; redacta, crea citas y mueve leads si se le pide; nunca envía mensajes a clientes.
- Parte diario por Telegram: cron `/api/admin/asistente/parte` L–S 7:00 UTC (necesita CRON_SECRET).
- `/api/voz/fin` reconoce llamadas de campaña (por conversation_id o contacto_id) y `call_initiation_failure`.
- Pendiente Moisés: SQL `db/sql_campanas_llamadas.sql`, verificar 611 251 818 en Twilio e importarlo en ElevenLabs, agente «Alejandra captación» y variables. Guía: `docs/CAMPANAS_Y_ASISTENTE.md`.
- Desktop: acceso «Panel Jose - GROUP 360» (Chrome --app a /admin).
- 12-dic (tarde): plantillas `g360_primer_contacto`, `g360_tras_llamada`, `g360_llamada_perdida` enviadas a revisión en Meta (WABA de la cartera MACD Studios LLC, número +34 611 25 18 18 conectado, calidad Alta). Campañas con «WhatsApp primero» para bases antiguas; el webhook lee botones de plantilla; «llámame más tarde» ya no lanza llamada inmediata.

### 2026-12-12 (tarde) — Nicol
- 611 251 818 verificado en Twilio (llamada de voz) e importado en ElevenLabs.
- Agente "Nicol - GROUP 360" (antes Alejandra captación): guion de captación + inversores + llamadas entrantes, 7 campos de resultado, colgar al final.
- Herramienta `enviar_whatsapp` (código + ElevenLabs; falta pegar cabecera X-Voz-Secret).
- Plantillas WhatsApp pasan a g360_nicol_* (hay que darlas de alta en Meta con el nombre Nicol).
- Plantillas g360_nicol_primer_contacto / tras_llamada / llamada_perdida enviadas a revisión en Meta (Marketing, Spanish).
- Cabecera X-Voz-Secret puesta en la herramienta enviar_whatsapp (comprobado).
- Revisión: lanzarLlamada manda siempre todas las variables del guion (zona, notas, resumen_chat, nombre…) con valor neutro para que ElevenLabs no rechace llamadas. Build OK.
- Pendiente Moisés: variables Vercel (ELEVENLABS_CAMPANA_AGENT_ID/PHONE_ID), SQL campañas en Supabase, merge PR #21. Luego prueba con 2 teléfonos.

## 2026-12-12 (noche) — preparado para arrancar el lunes 14-dic
- Cuenta WA del 611 conectada en ElevenLabs (canal WhatsApp, solo llamadas, Nicol asignada; mensajería apagada → Alejandro sigue con el chat).
- Llamadas entrantes WhatsApp bloqueadas por Meta (límite 250, hace falta 2.000) → verificación de empresa enviada en el portafolio 360Group (GRUPO 360 INICIATIVAS SL, Pg. de les Palmeres 16, 43206 Reus). Al aprobarse: activar "Permitir llamadas de voz" en WhatsApp Manager.
- Vercel prod: añadidas ELEVENLABS_CAMPANA_AGENT_ID, ELEVENLABS_CAMPANA_PHONE_ID, CAMPANA_SIMULTANEAS=3, CRON_SECRET; borrada ELEVENLABS_API_KEy.
- PR #21 MERGEABLE/CLEAN, checks Vercel OK.
- LUNES (Moisés): ejecutar db/sql_campanas_llamadas.sql en Supabase (solo crea tablas) + merge PR #21. Luego: comprobar plantillas g360_nicol_* aprobadas, prueba con 2 teléfonos, importar base (CSV nombre;telefono;zona;notas + origen del consentimiento). Límite 250 WhatsApp nuevos/día hasta verificación.

## 13-dic-2026 — Contrato de agentes (Acuerdo Agente 360)
- Revisados contrato RE/MAX City (TRADE) + anexos A, B, C de Grupo 360. Faltaban fotos de las págs. 4 y 6 y de las categorías III/IV del Anexo C.
- Nuevo tipo de contrato `acuerdo_agente` en el panel (/admin contratos), mismo PDF con marca: colaboración mercantil + Programa de Formación y Desarrollo 360 + Fase de Formación de 3 meses para quien aún no es autónomo (alta RETA obligatoria antes de firmar encargos o cobrar; su parte queda reservada) + reparto 25 % eXp / 25 % GROUP 360 / 50 % agente.
- Campos vacíos salen como línea para rellenar a mano (nombre, DNI, fecha...). PDF en blanco en el escritorio para la reunión del lunes 14-dic.
- Meta: portafolio 360Group VERIFICADO (12-dic), límite WhatsApp 2.000, plantillas g360_nicol_* activas.

## 13-dic-2026 (noche) — Equipo 360 v1
- Enlace de alta `/equipo/unete?c=CÓDIGO` (código en EQUIPO_INVITE_CODE, por defecto G360-EQUIPO) → tabla `agentes` en estado pendiente + aviso Telegram.
- "¿Quién te ha traído?" guarda `referido_por` (árbol de referidos, sin ciclos).
- `/admin/equipo`: copiar enlace, contadores por estado, aprobar (pendiente → formación → activo → baja), notas, vista "quién trajo a quién" y botón que genera el Acuerdo Agente 360 con los datos del agente.
- SQL: db/sql_equipo.sql. Rama basada en PR #22 (contrato).
- Llamadas WhatsApp→Nicol: rotas en el lado de ElevenLabs, ticket abierto. Twilio no vende números ES a esta cuenta; saldo (~20 €) se gasta en salientes de campañas; luego Telnyx + desvío del 611.

## 13-dic-2026 (noche) — Portal del agente + tareas/avisos/reuniones + audio Nicol
- Portal `/equipo/portal`: bienvenida, avisos, reuniones (Meet + añadir a Google Calendar), tareas con resultado, objetivos del mes, clientes que sube el agente (→ leads source `agente_360` + Telegram), formación (9 pasos), contrato en PDF, enlace personal de referido, misión/visión/valores y dirección (José Luis — eXp; Moisés — MACD Studios).
- Acceso: enlace firmado `/equipo/entrar/<token>` (HMAC con EQUIPO_PORTAL_SECRET o ADMIN_SECRET), cookie 120 días; "Renovar enlace" lo invalida.
- `/admin/equipo` → pestaña "Tareas, avisos y reuniones" (envía José Luis o Moisés, a uno, varios o todo el equipo, con WhatsApp). Ficha: mentor, objetivos, enlace del portal.
- WhatsApp: plantillas `g360_bienvenida_agente` (botón URL + "Escuchar bienvenida" → audio Nicol) y `g360_aviso_equipo`. Sin plantilla aprobada cae a texto libre (solo ventana 24 h).
- Audio Nicol (ElevenLabs TTS con la voz del agente Nicol) también en las respuestas del bot a clientes. Apagar: NICOL_AUDIO_CLIENTES=0.
- SQL: db/sql_portal_agentes.sql.

## 13-dic-2026 (noche) — Bot del 611 sin mezclar públicos + voz más natural
- Si escribe un agente del equipo (tabla agentes, no baja): Nicol en modo equipo (lib/teamPrompt.ts) con sus tareas, reuniones, formación y portal; sin leads, sin alertas de comprador/vendedor, sin llamadas; aviso "👥 Equipo" a Telegram.
- Quien pide trabajar con nosotros: no es lead (ni alerta de vendedor/caliente/anuncio); el bot le da el enlace de alta; aviso "🤝 Quiere unirse" a Telegram.
- Prompt de clientes: regla de separación comprador / vendedor / inversor / alquiler y nunca hablar del equipo interno.
- Notas de voz: guion hablado por IA antes de grabar (sin leer enlaces, cifras dichas), voice_settings más expresivos; modelo cambiable con ELEVENLABS_TTS_MODEL.

## 13-dic-2026 (noche) — Firma electrónica del Acuerdo Agente 360
- Portal del agente: "Leer el contrato" + "Firmar contrato" (confirma nombre/DNI/domicilio, firma con el dedo, 2 casillas). Tabla agente_contratos (db/sql_firma_contratos.sql) con datos congelados, SHA-256 del texto, IP, dispositivo y fecha.
- /admin/equipo: estado por agente (Sin firmar / Firmar por GROUP 360 / Firmado ✓), contrafirma con firma dibujada, descarga del firmado, anular firma. Al contrafirmar: paso "contrato" de la formación marcado + WhatsApp al agente.
- PDF firmado = contrato + página "Firmas y evidencias" (firma electrónica simple eIDAS, integridad verificada).

## 13-dic-2026 — Nueva dirección de la empresa
- Carrer de la Costa Brava, 20, Reus (Tarragona): config.contacto.direccion + domicilioEmpresa(). Cambiada en el Acuerdo Agente 360 y el contrato PSI (domicilio social), pie de todos los PDF, footer, contacto de la home, privacidad y datos estructurados (streetAddress).
- El bot sigue diciendo que no hay oficina física (lib/botPrompt.ts): pendiente que Moisés confirme si se atiende al público allí.

## 14-dic-2026 — Oficina física
- Hay oficina física en Carrer de la Costa Brava, 20, Reus. Nicol (botPrompt) ya la da, con cita previa coordinada por WhatsApp y sin inventar horarios; el prompt de equipo y el portal del agente ("Nuestra oficina", con enlace a Google Maps) también.
- Acuerdo Agente 360 en blanco con la nueva dirección en el escritorio (Acuerdo_Agente_360_GROUP360.pdf).
- Pendiente: el agente de llamadas de ElevenLabs tiene su propio prompt; revisar si dice "100% digital".

## 15-dic-2026 — Llamadas WhatsApp al 611: diagnóstico en Meta
- `scripts/diagnostico-llamadas.sh` (solo lectura; lee el token del portapapeles). Resultado: 611 en CLOUD_API y conectado, llamadas ENABLED, sin desvío de webhook, en Group360 solo está suscrita nuestra app.
- Visto en Meta Business: el 611 está vinculado a la cuenta "360Group - ElevenLabs" (1159230163756076), con ElevenLabs de socio con control total. "Enrutamiento de conversaciones" vacío.
- Queda por comprobar en ElevenLabs: si su app está suscrita a `calls` y a esa cuenta. Respuesta a Farhan redactada, la envía Moisés.
- Token permanente creado con el usuario del sistema `whatsappbotapi`. Pendiente: ponerlo en Vercel (WHATSAPP_TOKEN), probar el bot y quitar el cron refresh-wa-token.
- Enviada la respuesta a Farhan (soporte ElevenLabs) desde el gmail de Moisés; a la espera.
- `WHATSAPP_TOKEN` de Vercel Production es del 16-sep: si el bot sigue contestando, ya es de larga duración y no hace falta cambiarlo.
- Código postal de la oficina (43205) en config, web, datos estructurados, privacidad, PDF, contratos y, a través de `domicilioEmpresa()`, en el bot y el portal.
- `acuerdo_agente` guarda el domicilio en los datos congelados; los firmados antes conservan su texto y su huella (probado).
- ElevenLabs: Nicol usaba variables propias que nadie rellena en llamadas entrantes. Creado el agente "Nicol entrantes - GROUP 360" (agent_7701m9x7t1edebsr57z2tm9h6gxb).
- Pendiente: pegar el guion de `docs/NICOL_ENTRANTES.md` en ese agente, publicarlo, asignarlo al WhatsApp del 611 y hacer una llamada de prueba.
- PR #29 en producción. Horario de oficina (L-V 9:00-12:00 y 17:00-20:00, solo con cita) en web, datos estructurados, bot, equipo y portal. Las citas con José Luis siguen de 9:00 a 19:00 (lib/citas.ts).
- "Nicol entrantes" publicada y asignada al WhatsApp del 611; falta la llamada de prueba.

## 15-dic-2026 — Acceso de agentes con correo y contraseña
- Portal del agente en `/equipo` (redirige a `/equipo/portal`): entrada con correo + contraseña, recuperación por WhatsApp, y crear/cambiar contraseña dentro del portal. El alta pide contraseña. El enlace personal sigue funcionando.
- Contraseña cifrada (scrypt) en `agente_accesos`, aparte de `agentes`. 5 fallos → pausa de 15 min.
- SQL: `db/sql_acceso_agentes.sql` (ejecutar ANTES de fusionar). Probado en local con base simulada.

## 15-dic-2026 — Portal de agentes: diseño nuevo y foto de perfil
- Referencia de Moisés (CRM tipo Helix/Workspace): píldoras, tarjetas con esquina recortada, verde lima, modo claro/oscuro. Estilos en `app/equipo/equipo.css` (todo bajo `.eq`, no toca la web pública) y piezas en `components/equipo/portal/`.
- Secciones: Inicio (agenda del día, tareas, clientes, reunión, objetivos, avisos), Clientes, Formación, Equipo y Mi perfil.
- Foto de perfil: se recorta en el navegador y se guarda en el almacén privado `agentes-fotos` (se crea solo con la primera foto, sin SQL). Solo la ven agentes con sesión y el panel.
- PR #31 (acceso con contraseña) en producción.
