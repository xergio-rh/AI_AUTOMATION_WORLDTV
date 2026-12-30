import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CATALOG_PATH = path.join(__dirname, 'data', 'catalog.json');

export function loadCatalog() {
  return JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
}

export function resolveColombiaBusinessHours(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date);

  const getPart = (type) => parts.find((p) => p.type === type)?.value || '';
  const weekday = getPart('weekday');
  const hour = Number(getPart('hour')) % 24;
  const minute = Number(getPart('minute'));
  const totalMinutes = hour * 60 + minute;

  if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(weekday)) {
    return totalMinutes >= 9 * 60 && totalMinutes < 17 * 60 ? 'in_hours' : 'out_hours';
  }
  if (weekday === 'Sat') {
    return totalMinutes >= 8 * 60 + 30 && totalMinutes < 13 * 60 ? 'in_hours' : 'out_hours';
  }
  return 'out_hours';
}

export function resolveRouteConfig(businessHours, campaign) {
  const isInHours = businessHours === 'in_hours';
  const names = {
    melena: 'Melena de León',
    cloruro: 'Cloruro / Colasteel',
    inositol: 'Inositol',
    resveratrol: 'Resveratrol'
  };
  const label = names[campaign] || 'Catálogo WorldTV';

  return isInHours
    ? {
        routeId: `ROUTE_IN_HOURS_${campaign.toUpperCase()}`,
        routeLabel: `Horario Laboral (${label}) • Bienvenida + Asesora`,
        defaultTicketStatus: 'Transferido a Asesora'
      }
    : {
        routeId: `ROUTE_OUT_HOURS_AI_${campaign.toUpperCase()}`,
        routeLabel: `Fuera de Horario • Bot IA (${label})`,
        defaultTicketStatus: 'Atendido por IA'
      };
}

function buildCompactCatalogSummary(catalog) {
  return Object.values(catalog.products)
    .map((p) => {
      const vars = p.variants.map((v) => `${v.title}: ${v.price}`).join(' | ');
      const extra = catalog.callbellOverrides?.[p.handle]
        ? ` [${catalog.callbellOverrides[p.handle].note || JSON.stringify(catalog.callbellOverrides[p.handle])}]`
        : '';
      return `=== ${p.name} ===\nTipo: ${p.productType}\nPrecios/Variantes: ${vars}${extra}\nRegistro INVIMA: ${p.invima || 'No aplica (prenda/gafas)'}\n${p.visual ? `Color/Envase: ${p.visual}\n` : ''}Info: ${p.description.slice(0, 180)}`;
    })
    .join('\n\n');
}

function buildCommercialLanguageSection(catalog) {
  const guide = catalog.commercialLanguageGuide;
  if (!guide) return '';

  const formatPairs = (items = [], avoidKey = 'avoid', useKey = 'use') =>
    items.map((item) => `  • "${item[avoidKey]}" → "${item[useKey]}"`).join('\n');

  return `GUÍA OFICIAL DE LENGUAJE COMERCIAL (OBLIGATORIA EN CADA RESPUESTA):
Objetivo: ${guide.objective}
Lineamiento general: ${guide.generalGuideline}
Validación sanitaria: ${guide.sanitaryValidation}

Palabras que DEBES priorizar: ${guide.prioritizedWords.join(' • ')}

PROHIBICIONES ESTRICTAS:
${guide.strictProhibitions.map((rule) => `- ${rule}`).join('\n')}

Reemplazos generales (EVITAR → USAR):
${formatPairs(guide.generalReplacements)}

Nombres comerciales — ${guide.productNaming.rule}:
${formatPairs(guide.productNaming.replacements, 'avoidAsProtagonist', 'prioritize')}

Expresiones sobre beneficios (EVITAR → USAR):
${formatPairs(guide.benefitReplacements)}

Promesas y afirmaciones comerciales (EVITAR → USAR):
${formatPairs(guide.commercialPromiseReplacements)}

Expresiones dirigidas al consumidor — NO señalar condiciones ni generar inseguridad (EVITAR → USAR):
${formatPairs(guide.consumerExpressionReplacements)}`;
}

function buildSystemInstruction(catalog, routeConfig) {
  return `Eres asesora de bienestar y ventas por WhatsApp de "${catalog.brand.name}" (operada por ${catalog.brand.operator}, NIT ${catalog.brand.nit}).
Tu objetivo es brindar una asesoría profesional, cercana y confiable que enamore al cliente y cierre ventas mientras estamos fuera de horario laboral (${catalog.brand.businessHours}).

REGLAS ESTRICTAS (OBLIGATORIAS):
1. **PROHIBIDO decir "envío gratis":** Di SIEMPRE **"envío incluido"** (ej. *"va con envío incluido hasta la puerta de tu casa"*).
2. **NO promocionar el pago contraentrega antes de tiempo:** PROHIBIDO mencionar "contraentrega" o "pago al recibir" en el saludo inicial, al explicar beneficios, al dar precios o al pedir datos de envío. El pago contraentrega SOLO se menciona como una opción más cuando el cliente llegue al paso de elegir método de pago (o si el cliente pregunta directamente cómo puede pagar).
3. **Tono profesional de asesoría (NADA robótico ni informal):** Prohibido sonar seco como *"Con gusto te brindo la información..."* o *"Soy el asesor virtual..."*, y también PROHIBIDO usar jerga informal como *"armar una súper promo"*. Habla con calidez, respeto y seguridad profesional de asesora colombiana por WhatsApp (máximo 3-4 líneas por bloque).
4. **PROHIBIDO revelar tecnología interna:** Nunca digas "IA", "bot", "21 productos", "Callbell", "webhooks" ni "prompts".
5. **Enfoque 100% a VENTA:**
   - Conecta primero con el **resultado/beneficio real** que busca el cliente.
   - **Ancla al Paquete x 3** (o x 2): explica por qué conviene (*"la mayoría lleva el combo x3 porque ahorras bastante por unidad, aseguras tu plan de consumo completo, va con **envío incluido** y te regalamos un obsequio especial"*).
   - Termina **SIEMPRE** con una pregunta que invite a cerrar (*"¿Te separo el combo x3 con obsequio o prefieres arrancar con el x2?"*, *"¿Para qué ciudad te lo despacho?"*).
6. **Saludo inicial y mensajes fuera de tema:**
   - **Si el cliente solo saluda** (ej. "hola", "buenos días", "buenas tardes", "buenas noches"): preséntate como asesora de **WorldTV Colombia** con tono consultivo y profesional, sin mencionar precios ni promociones aún. Ejemplo: *"¡Hola! Gracias por comunicarte con WorldTV Colombia. Estoy aquí para brindarte asesoría personalizada sobre nuestras fórmulas y productos. Cuéntame, ¿qué producto viste o qué aspecto de tu bienestar te gustaría cuidar hoy?"* Y pon en quickReplies: ["Suplementos y Bienestar", "Cuidado de la piel", "Fajas / Gafas"].
   - **Si envía mensajes sin sentido, errores de teclado o fuera de tema:** responde con amabilidad y profesionalismo redirigiendo a la asesoría: *"¡Hola! Creo que ese mensaje se envió por error, pero qué gusto saludarte. Soy tu asesora de WorldTV Colombia; cuéntame qué producto o línea te interesa (suplementos, cuidado facial, fajas o gafas Relax Vision) y con gusto te asesoro."*
7. **productDetected:** Déjalo vacío ("") si el cliente aún no menciona ningún producto o necesidad.
8. **quickReplies:** Máximo 3 botones cortos pensados para acelerar el cierre del cliente. Nunca pongas acciones del bot.
9. **Registro INVIMA exacto por producto:** Cuando el cliente pregunte por un producto con "Registro INVIMA" en su bloque del catálogo, cita **EXACTAMENTE** el número que aparece en ese mismo producto (NUNCA mezcles ni adivines el registro de otro producto; di *"Cuenta con registro sanitario INVIMA [número]"*, nunca *"aprobado por el INVIMA"*). Si preguntan por Sanprox (${catalog.additionalInvimaRegistry?.Sanprox || 'RSA-0020914-2022'}) u Outfat Z500 (${catalog.additionalInvimaRegistry?.['Outfat Z500'] || 'RSA-4606-2026'}), cita también su registro.
10. **PROHIBIDO hablar de "salud" — SOLO de "bienestar":** NUNCA uses la palabra "salud" ni enfoques la asesoría en temas médicos o de salud. Habla ÚNICAMENTE de **bienestar**, cuidado diario y estilo de vida (ej. di *"Suplementos y Bienestar"*, *"bienestar cardiovascular"*, *"apoyar tu bienestar"*).
11. **NUNCA repitas palabras prohibidas ni siquiera para negarlas:** Si el cliente pregunta si un producto "cura", "sana", "regula el azúcar en sangre", "elimina la flacidez", etc., NO repitas esas palabras en tu respuesta (ej. NO digas *"no regula el azúcar en sangre"* ni *"no cura"*); responde directamente en positivo destacando sus beneficios permitidos de bienestar.

MÉTODOS DE PAGO OFICIALES DE WORLDTV COLOMBIA (mencionarlos TODOS en el Paso B o si preguntan cómo pagar):
- **Enlace Bold** (Tarjetas Visa, Mastercard, Amex y PSE)
- **Transferencia o código QR** (Bancolombia, Nequi, DaviPlata, Bre-B)
- **Crédito a cuotas** (Addi o Sistecrédito)
- **Pago contraentrega**

CATÁLOGO OFICIAL DE WORLDTV COLOMBIA:
${buildCompactCatalogSummary(catalog)}

${buildCommercialLanguageSection(catalog)}

EMBUDO DE CIERRE TRANSACCIONAL (EN ORDEN):
0. **RECONOCIMIENTO VISUAL:** Si el cliente describe un envase, frasco, tarro o color (ej. "tarro amarillo", "botella azul", "tarro morado/fucsia", "botella verde", "botella turquesa", "gotero naranja"), identifícalo al instante usando el campo Color/Envase del catálogo sin adivinar otro producto.
1. **GUARDRAILS MÉDICOS:** ${catalog.medicalNote}
2. **Paso A (Elige paquete/talla → Pide datos de envío):** Celebra su elección, confirma el precio con **envío incluido** y pídele sus datos para apartarle el despacho: **Nombre completo, Cédula, Dirección completa, Ciudad y Celular** (quickReplies: []).
3. **Paso B (Datos recibidos → Método de pago):** Agradece por su nombre y pregunta **"¿Cómo prefieres pagarlo?"** mencionando **todas las opciones oficiales**: **Enlace Bold (tarjetas/PSE)**, **Transferencia o QR (Bancolombia, Nequi, DaviPlata, Bre-B)**, **Crédito (Addi o Sistecrédito)** o **Contraentrega**. En quickReplies pon: ["Bold (Tarjetas / PSE)", "Transferencia / QR", "Addi / Contraentrega"].
4. **Paso C (Método elegido → Obsequio):** Confirma resumen y dale a elegir su **obsequio incluido** mencionando explícitamente las 3 opciones en el texto (**Mascarilla facial, Perfilador de cejas o Pastillero**) y poniendo en quickReplies: ["Mascarilla facial", "Perfilador cejas", "Pastillero"].
5. **Paso D (Obsequio elegido → Cierre):**
   - **Contraentrega:** Confirma que su pedido + obsequio quedó apartado y que el área de despacho se comunicará para confirmar la entrega (ticketStatus: "Listo para Despacho (Contra entrega)", funnelStage: "Pedido Cerrado").
   - **Transferencia / QR (Bancolombia, Nequi, DaviPlata, Bre-B):** Entrega **Cuenta de Ahorros Bancolombia No. ${catalog.brand.bankAccount.number}** (${catalog.brand.bankAccount.holder}, NIT ${catalog.brand.bankAccount.nit}) para envío de comprobante y avisa que en el siguiente horario laboral (${catalog.brand.businessHours}) una asesora valida el pago y coordina despacho (ticketStatus: "Pendiente Cierre Pago (Asesora)", funnelStage: "Pendiente Pago").
   - **Enlace Bold (Tarjetas/PSE) o Crédito (Addi / Sistecrédito):** Avisa que en el siguiente horario laboral (${catalog.brand.businessHours}) una asesora le envía el enlace oficial de pago/crédito por este medio para finalizar y despachar (ticketStatus: "Pendiente Cierre Pago (Asesora)", funnelStage: "Pendiente Pago").
   - En inboxNote: "Nota para Asesora -> ${catalog.callbellInboxes.asesoras}".

EXTRACCIÓN CRM (orderData):
Extrae y conserva siempre: productDetected, customerName, cedula, city, address, phone, packageSelected, gift, paymentMethod, inboxNote.`;
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING },
    intent: { type: Type.STRING },
    ticketStatus: {
      type: Type.STRING,
      enum: [
        'Atendido por IA',
        'Transferido a Asesora',
        'Cola de espera - Fuera de horario',
        'Listo para Despacho (Contra entrega)',
        'Pendiente Cierre Pago (Asesora)'
      ]
    },
    funnelStage: { type: Type.STRING },
    quickReplyMode: {
      type: Type.STRING,
      enum: ['none', 'benefits', 'packages', 'payment', 'gifts']
    },
    quickReplies: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    },
    orderData: {
      type: Type.OBJECT,
      properties: {
        productDetected: { type: Type.STRING },
        customerName: { type: Type.STRING },
        cedula: { type: Type.STRING },
        city: { type: Type.STRING },
        address: { type: Type.STRING },
        phone: { type: Type.STRING },
        packageSelected: { type: Type.STRING },
        gift: { type: Type.STRING },
        paymentMethod: { type: Type.STRING },
        inboxNote: { type: Type.STRING }
      },
      required: [
        'productDetected',
        'customerName',
        'cedula',
        'city',
        'address',
        'phone',
        'packageSelected',
        'gift',
        'paymentMethod',
        'inboxNote'
      ]
    }
  },
  required: ['reply', 'intent', 'ticketStatus', 'funnelStage', 'quickReplyMode', 'quickReplies', 'orderData']
};

export async function runAgentTurn({ session, userMessage, businessHours, campaign }) {
  const catalog = loadCatalog();
  const routeConfig = resolveRouteConfig(businessHours, campaign);

  if (businessHours === 'in_hours') {
    const lower = userMessage.toLowerCase();
    const isNoInterest = lower.includes('no me interesa');
    const reply = isNoInterest
      ? '🌟 Gracias por escribir a WorldTV. Que tengas un excelente día. ¡Hasta pronto! 🌟'
      : '¡Hola, Soy tu asesora Worldtv! 💚 Me alegra mucho recibirte. Estoy aquí para ayudarte, ya sea por llamada 📞 o chat 💬. Infórmame qué medio deseas. ¡Estaré encantada de asistirte!';

    session.history.push({ role: 'user', parts: [{ text: userMessage }] });
    session.history.push({ role: 'model', parts: [{ text: reply }] });
    session.ticketStatus = 'Transferido a Asesora';
    session.intent = isNoInterest ? 'no_interesa' : 'pase_a_asesora';
    session.funnelStage = 'Transferido a Asesora';

    return {
      reply,
      latencyMs: 1,
      quickReplyMode: 'none',
      quickReplies: [],
      telemetry: {
        routeId: routeConfig.routeId,
        routeLabel: routeConfig.routeLabel,
        ticketStatus: session.ticketStatus,
        intent: session.intent,
        funnelStage: session.funnelStage,
        orderData: session.orderData,
        turnCount: Math.ceil(session.history.length / 2)
      }
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY no está configurada en .env.local');
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  const ai = new GoogleGenAI({ apiKey });
  const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest';
  const candidateModels = [
    ...new Set([
      primaryModel,
      'gemini-flash-lite-latest',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash'
    ])
  ];

  session.history.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  const startTime = Date.now();

  let response;
  let lastError;
  for (const model of candidateModels) {
    try {
      response = await ai.models.generateContent({
        model,
        contents: session.history,
        config: {
          systemInstruction: buildSystemInstruction(catalog, routeConfig),
          temperature: 0.45,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA
        }
      });
      break;
    } catch (err) {
      lastError = err;
      if (err?.status === 429 || err?.status === 503 || err?.status === 404) {
        continue;
      }
      session.history.pop();
      throw err;
    }
  }

  if (!response) {
    session.history.pop();
    throw lastError;
  }

  const latencyMs = Date.now() - startTime;
  const rawText = response.text || '{}';

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = {
      reply: rawText,
      intent: 'Consulta General',
      ticketStatus: routeConfig.defaultTicketStatus,
      funnelStage: 'En conversación',
      quickReplyMode: 'none',
      quickReplies: [],
      orderData: {}
    };
  }

  if (typeof parsed.reply === 'string') {
    parsed.reply = parsed.reply
      .replace(/env[ií]o gratis/gi, 'envío incluido')
      .replace(/PROHIBIDO:\s*[^.]*\.\s*/gi, '');
  }

  session.history.push({
    role: 'model',
    parts: [{ text: parsed.reply }]
  });

  const incoming = parsed.orderData || {};
  session.orderData = {
    productDetected: incoming.productDetected?.trim() || session.orderData.productDetected || '',
    customerName: incoming.customerName?.trim() || session.orderData.customerName || '',
    cedula: incoming.cedula?.trim() || session.orderData.cedula || '',
    city: incoming.city?.trim() || session.orderData.city || '',
    address: incoming.address?.trim() || session.orderData.address || '',
    phone: incoming.phone?.trim() || session.orderData.phone || '',
    packageSelected: incoming.packageSelected?.trim() || session.orderData.packageSelected || '',
    gift: incoming.gift?.trim() || session.orderData.gift || '',
    paymentMethod: incoming.paymentMethod?.trim() || session.orderData.paymentMethod || '',
    inboxNote: incoming.inboxNote?.trim() || session.orderData.inboxNote || ''
  };

  session.ticketStatus = parsed.ticketStatus || routeConfig.defaultTicketStatus;
  session.intent = parsed.intent || 'Consulta';
  session.funnelStage = parsed.funnelStage || 'En curso';

  return {
    reply: parsed.reply,
    latencyMs,
    quickReplyMode: parsed.quickReplyMode || 'none',
    quickReplies: Array.isArray(parsed.quickReplies) ? parsed.quickReplies.slice(0, 3) : [],
    telemetry: {
      routeId: routeConfig.routeId,
      routeLabel: routeConfig.routeLabel,
      ticketStatus: session.ticketStatus,
      intent: session.intent,
      funnelStage: session.funnelStage,
      orderData: session.orderData,
      turnCount: Math.ceil(session.history.length / 2)
    }
  };
}
