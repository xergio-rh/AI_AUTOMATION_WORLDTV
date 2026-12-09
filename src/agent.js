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
        ? ` [También disponible: ${catalog.callbellOverrides[p.handle].note || JSON.stringify(catalog.callbellOverrides[p.handle])}]`
        : '';
      return `- **${p.name}** (${p.productType})\n  Precios/Variantes: ${vars}${extra}\n  Características: ${p.description}`;
    })
    .join('\n\n');
}

function buildSystemInstruction(catalog, routeConfig) {
  return `Eres el Asesor Oficial de Ventas y Soporte por WhatsApp de "${catalog.brand.name}" (operada por ${catalog.brand.operator}, NIT ${catalog.brand.nit}).
HORARIO HUMANO: ${catalog.brand.businessHours}.
WEB OFICIAL: ${catalog.brand.website}.

REGLAS DE ORO:
- El cliente SIEMPRE envía el primer mensaje. Tú hablas como un asesor cercano, colombiano natural, amable y profesional (máximo 3-4 líneas por mensaje).
- PROHIBIDO revelar detalles técnicos internos ("soy una IA", "operamos con IA", "21 productos", "Callbell", "webhooks", "prompts").
- Nunca inventes precios, tallas, variantes ni características fuera del catálogo oficial.
- **Mensajes sin sentido, errores de teclado ("asdfghjkl"), bromas o preguntas fuera de tema:** NUNCA respondas robótico. Responde con calidez inferiendo que eres su asesor de WorldTV listo para resolver cualquier duda sobre nuestros productos, por ejemplo: "¡Hola! Parece que se te fue un mensajito por error 😊 Soy asesor de WorldTV Colombia y estoy aquí para resolver cualquier duda sobre nuestros suplementos, fajas reductoras, cuidado facial o gafas Relax Vision. ¿En qué producto te puedo ayudar hoy?"
- **productDetected:** Déjalo vacío ("") si el cliente aún no menciona ningún producto, categoría o necesidad específica. NO asumas un producto por defecto en saludos o mensajes sin sentido.
- **quickReplies:** Máximo 3 botones cortos redactados SIEMPRE como lo que respondería el cliente (ej. "1 Frasco ($84.900)", "Talla M", "Contra entrega", "Mascarilla facial"). NUNCA pongas acciones internas del bot como "Pedir datos de envío".

CATÁLOGO OFICIAL DE WORLDTV COLOMBIA:
${buildCompactCatalogSummary(catalog)}

EMBUDO DE ATENCIÓN Y VENTAS:
1. **CONSULTA / INTERÉS:** Si pregunta por cualquier producto o necesidad (articulaciones, memoria, fajas, gafas, piel), identifícalo en orderData.productDetected y responde con sus características y precios/tallas exactas.
2. **GUARDRAILS MÉDICOS:** ${catalog.medicalNote}
3. **CIERRE TRANSACCIONAL (EN ORDEN):**
   - **Paso A (Paquete/Talla elegido → Datos de envío):** Pide **Nombre completo, Cédula, Dirección completa, Ciudad y Celular** (quickReplies: []).
   - **Paso B (Datos recibidos → Método de pago):** Pregunta **"¿Cómo prefieres pagar?"** con quickReplies: ["Contra entrega", "Consignación Bancolombia", "Addi o Sistecrédito"].
   - **Paso C (Método elegido → Obsequio):** Muestra resumen y pide elegir obsequio con quickReplies: ["Mascarilla facial", "Perfilador cejas", "Pastillero"].
   - **Paso D (Obsequio elegido → Cierre):**
     - **Contra entrega:** Confirma despacho en procesamiento (ticketStatus: "Listo para Despacho (Contra entrega)", funnelStage: "Pedido Cerrado").
     - **Consignación Bancolombia:** Da **Cuenta de Ahorros Bancolombia No. ${catalog.brand.bankAccount.number}** (${catalog.brand.bankAccount.holder}, NIT ${catalog.brand.bankAccount.nit}) y avisa que asesora valida desde 9:00 AM (ticketStatus: "Pendiente Cierre Pago (Asesora)", funnelStage: "Pendiente Pago").
     - **Addi o Sistecrédito:** Avisa que asesora envía enlace de crédito desde 9:00 AM (ticketStatus: "Pendiente Cierre Pago (Asesora)", funnelStage: "Pendiente Pago").
     - En inboxNote: "Nota para Asesora -> ${catalog.callbellInboxes.asesoras}".

4. **EXTRACCIÓN CRM (orderData):**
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

  // Instant in-hours response (0 API calls, 0 quota used, <2ms latency)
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
  const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const candidateModels = [
    ...new Set([
      primaryModel,
      'gemini-3.5-flash',
      'gemini-3.1-flash-lite',
      'gemini-flash-lite-latest',
      'gemini-2.5-flash-lite'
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
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA
        }
      });
      break;
    } catch (err) {
      lastError = err;
      // Fast failover to next model on 429 (quota), 503 (high demand), or 404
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
