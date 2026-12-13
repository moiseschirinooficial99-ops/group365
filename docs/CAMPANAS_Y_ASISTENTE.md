# Campañas de llamadas + Asistente IA — GROUP 360 (12/12/2026)

## Qué hay
- **/admin/campanas**: se importa una base de datos (CSV de Excel o pegada) y Nicol llama, capta,
  agenda la visita con José Luis y deja el resultado en el CRM. Desde el número **611 251 818**.
- **/admin/asistente**: chat con IA que ve mensajes de WhatsApp, CRM, agenda, campañas y marketing
  (fotos, descripciones y vídeos) con datos reales. Redacta respuestas, crea citas y mueve leads cuando se le pide.
- **Parte del día por Telegram**: de lunes a sábado a las 8:00 (hora de invierno; 9:00 en verano).

```
CSV ─► /admin/campanas ─► call_contacts ─► «Llamar» / Automático ─► ElevenLabs ─► Twilio (611 251 818) ─► cliente
                                                          durante la llamada: buscar_pisos · agendar_cita (agenda + Telegram)
                                                          al colgar: /api/voz/fin ─► resultado en campaña + lead en CRM + Telegram
```

Resultado de cada llamada → CRM:
| Resultado | Campaña | CRM |
|---|---|---|
| cita | Cita agendada | lead en «Cita / Cualificado» (la cita ya está en la agenda) |
| cerrado | Cerrado | lead en «Cerrado ✓» (encargo de venta o reserva aceptados) |
| interesado | Interesado | lead en «Contactado» + seguimiento a 48 h |
| volver_a_llamar | se vuelve a llamar el día y la hora que dijo | lead en «Contactado» + seguimiento |
| no_interesa | No le interesa | no se crea lead |
| no_llamar | No llamar | va a la lista `do_not_call` y no vuelve a entrar en ninguna campaña |
| no contesta / contestador | se reintenta a las 3 h y luego al día siguiente (máximo 3 intentos) | — |

Horario de llamadas: lunes a viernes de 10:00 a 14:00 y de 16:00 a 20:30 (hora de Madrid). Fuera de ese horario no sale ninguna llamada.

## WhatsApp primero (bases antiguas, opción por defecto)
1. «Siguiente tanda» o Automático → `g360_nicol_primer_contacto` a los pendientes (L–S 9:30–21:00, máx. `CAMPANA_WA_DIARIO` al día, 150 por defecto).
2. Pulsa **«Sí, llámame»** → Nicol le llama al momento (agente y número de campaña).
   **«Llámame más tarde»** → se le llama a las 3 h. **«No me interesa»** → no se le llama más.
   Cualquier otra respuesta → sigue el bot de WhatsApp («Hablando por WhatsApp») y no se le llama salvo que lo pida.
3. Quien no responde en 48 h → Nicol le llama (en horario de llamadas).
Plantillas creadas el 12/12 en WhatsApp Manager (Marketing, español): `g360_nicol_primer_contacto`, `g360_nicol_tras_llamada`, `g360_nicol_llamada_perdida`.

## Pasos de Moisés (en orden)

### 1. SQL
Supabase (proyecto ldlppnavezugvkskvlab) → SQL Editor → pegar y ejecutar `db/sql_campanas_llamadas.sql`.

### 2. El número 611 251 818 en las llamadas
El número de WhatsApp sigue en WhatsApp. Para que **salga también en las llamadas** de Nicol:
1. Twilio → *Phone Numbers* → *Verified Caller IDs* → *Add* → `+34611251818`. Twilio llama a ese número
   y dicta un código: hay que contestar en el teléfono donde está la SIM de esa línea.
   (Si la línea no tiene SIM porque solo la usa la API de WhatsApp, pide a la operadora un **SIP trunk**
   y se importa en ElevenLabs → *Phone Numbers* → *SIP trunk*.)
2. ElevenLabs → *Phone Numbers* → *Import from Twilio* → elegir el 611 251 818 (verified caller ID,
   solo salientes) → copiar su id → variable `ELEVENLABS_CAMPANA_PHONE_ID`.
3. Las llamadas de vuelta al 611 siguen llegando a ese teléfono/WhatsApp como hasta ahora.

### 2b. WhatsApp automático desde el mismo número (plantillas de Meta)
WhatsApp Manager → *Plantillas de mensajes* → *Crear*, idioma **Español**, categoría **Utilidad**
(si Meta la pasa a Marketing, vale igual). Nombres exactos:

**`g360_nicol_tras_llamada`** (2 variables):
```
Hola {{1}}, soy Nicol de GROUP 360 🏡 Encantada de hablar contigo.
{{2}}
Guarda este número: es el WhatsApp de GROUP 360 y aquí te atendemos José Luis y yo.
```
Ejemplo para Meta: {{1}} = María · {{2}} = Tu visita con José Luis queda para el jueves 18/12 a las 11:00.

**`g360_nicol_llamada_perdida`** (1 variable):
```
Hola {{1}}, te acabo de llamar desde GROUP 360 por la información que pediste en nuestro anuncio 🏡
¿Te va mejor que te llame en otro momento o seguimos por aquí?
```
Ejemplo: {{1}} = María

Cuándo salen: la de seguimiento al colgar (cita, cierre, interesado o volver a llamar); la de llamada perdida
la primera vez que no contesta. Cada una, una sola vez por contacto. Cuando el cliente responde, contesta el
bot de WhatsApp con todo el contexto, y en el panel aparece en Mensajes. Se ven como «GROUP 360» si el nombre
visible del número está aprobado en WhatsApp Manager.

### 3. Agente de captación en ElevenLabs
*Agents* → duplicar «Alejandro voz» → nombre **Nicol captación** → id en `ELEVENLABS_CAMPANA_AGENT_ID`.
- **Primer mensaje:** `{{saludo}}, ¿hablo con {{nombre}}? Soy Nicol, la asistente virtual de GROUP 360, la inmobiliaria de la Costa Dorada. Te llamo porque {{motivo}}. ¿Tienes un minuto?`
- **Instrucciones (system prompt):**

```
Eres Nicol, asistente virtual de GROUP 360 INICIATIVAS (Costa Dorada). José Luis Jiménez es el agente
que hace las visitas, las valoraciones y cierra. Estás en una LLAMADA SALIENTE de una campaña.
Objetivo de la campaña: {{objetivo}} (publicidad = personas que dejaron sus datos en un anuncio de GROUP 360;
captacion = propietarios que podrían vender; comprador; inversor; reactivacion).
Con leads de publicidad: recuérdale con naturalidad que dejó sus datos en el anuncio, descubre si quiere comprar,
vender, alquilar o invertir y DÓNDE: pregunta siempre la zona o el municipio (y si vende, dónde está la vivienda).
Lo que sabemos del contacto: zona {{zona}}. Notas: {{notas}}.

Cómo hablas: frases cortas, una pregunta cada vez, tono cercano y profesional. Si te interrumpen, escuchas.
Tuteas salvo que te hablen de usted. Precios en palabras ("doscientos ochenta mil").

Guion:
1. Confirma que hablas con la persona correcta y si le viene bien. Si no: pregunta cuándo volver a llamar y despídete.
2. Captación: ¿se plantea vender o alquilar su vivienda? ¿qué tipo, zona, para cuándo, cuánto espera?
   Ofrece una VALORACIÓN GRATUITA con José Luis en su casa: es el cierre de la llamada.
   Comprador/inversor: qué busca, zona, presupuesto y plazo; usa buscar_pisos y menciona como mucho dos.
3. Cierre: propone dos huecos concretos ("¿mañana a las once o el jueves a las cinco?") y, cuando acepte,
   usa agendar_cita (fecha dd/mm, hora hh:mm, nombre, teléfono {{telefono}}, tipo "visita", notas con lo que busca).
   Repite día y hora para confirmar.
4. Despedida: "Ahora te escribo por WhatsApp desde este mismo número para que lo tengas guardado. ¡Gracias!"

Reglas:
- Si preguntan: eres una asistente virtual de GROUP 360, y quien le atiende en persona es José Luis.
- Si no le interesa, das las gracias y cuelgas. Si pide que no le llamen más, te disculpas, confirmas
  que no le volveremos a llamar y cuelgas.
- Nunca inventes datos ni prometas precios de venta: "eso te lo dice José Luis en la valoración".
- Nunca pidas datos bancarios, DNI ni códigos.
- Llamada de menos de 4 minutos.
```

- **Herramientas:** las mismas que «Alejandro voz» (`buscar_pisos` y `agendar_cita`, con la cabecera `X-Voz-Secret`).
- **Análisis → Data collection** (tienen que llamarse exactamente así):
  - `resultado`: uno de cita | cerrado | interesado | volver_a_llamar | no_interesa | no_llamar
    ("cerrado" = acepta encargo de venta o reserva; "cita" = visita o valoración agendada).
  - `tipo`: vendedor | comprador | inversor | alquiler
  - `temperatura`: caliente | templado | frío
  - `nombre`, `zona`, `presupuesto` (texto)
  - `fecha_rellamada`: fecha y hora ISO si pidió que le llamen otro día
- **Webhook post-call**: el mismo de siempre, `https://www.group360iniciativas.com/api/voz/fin`, con los
  eventos *transcription* y *call initiation failure* activados.

### 4. Variables en Vercel (360group, Production)
`ELEVENLABS_CAMPANA_AGENT_ID`, `ELEVENLABS_CAMPANA_PHONE_ID`, `CAMPANA_SIMULTANEAS` (3 al empezar),
(opcional, si cambias los nombres de las plantillas: `WHATSAPP_TEMPLATE_TRAS_LLAMADA`, `WHATSAPP_TEMPLATE_LLAMADA_PERDIDA`),
y que estén ya `ELEVENLABS_API_KEY`, `VOZ_TOOLS_SECRET`, `ELEVENLABS_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY` y `CRON_SECRET`.

### 5. Primera prueba
Campaña de prueba con 2 teléfonos propios → Activar → «Llamar a los siguientes». Ver que el móvil marca
611 251 818, agendar una cita de prueba y comprobar agenda, CRM y Telegram.

## Datos que se pueden llamar
La pantalla pide de dónde salen los contactos y una casilla de consentimiento. Valen los que han dejado sus datos
pidiendo información (formularios, portales, WhatsApp) y los clientes con relación previa. Nicol se presenta
siempre como asistente virtual, respeta «no me llames» (lista `do_not_call`) y solo llama en el horario de arriba.

## Nicol (12-dic): llamadas entrantes y enlaces por WhatsApp

- El agente de voz ahora se llama **Nicol** (ElevenLabs: "Nicol - GROUP 360", `agent_3301m9mttbn2fx18zv69b5fsqz07`).
- Número 611 251 818 verificado en Twilio e importado en ElevenLabs (`phnum_6001m9mtrxw7eymvd4f1a5rr0snq`) → `ELEVENLABS_CAMPANA_PHONE_ID`.
- Herramienta nueva `enviar_whatsapp` → `POST /api/voz/herramientas/whatsapp` con cabecera `X-Voz-Secret`
  (`que`: inversores | pisos | alquiler | valoracion; `telefono`, `nombre`, `propiedad_ids`).
  Con ventana de 24 h abierta va como texto; si no, por la plantilla `g360_nicol_tras_llamada`.
- Llamadas entrantes: si no llegan variables, `objetivo` = "entrante" y Nicol pregunta nombre y qué necesita
  (inversores → registro en `/inversores/register`). Ojo: el 611 es "caller ID verificado", así que las llamadas
  que entran al 611 siguen llegando al móvil, no a Nicol. Para que Nicol atienda entrantes hace falta un número
  de Twilio español o conectar Nicol a las llamadas de WhatsApp.
- Variable nueva `apertura`: la frase tras el saludo (`lanzarLlamada` la calcula a partir de `motivo`).
