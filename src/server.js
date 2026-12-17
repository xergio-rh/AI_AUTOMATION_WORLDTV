import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { loadCatalog, resolveColombiaBusinessHours, resolveRouteConfig, runAgentTurn } from './agent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env.local') });
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(ROOT_DIR, 'public')));

const sessions = new Map();

function createEmptySession(id, businessHours = 'out_hours', campaign = 'melena') {
  const route = resolveRouteConfig(businessHours, campaign);
  return {
    id,
    businessHours,
    campaign,
    ticketStatus: 'Esperando mensaje del cliente',
    intent: 'En espera (Inbound Meta Ads)',
    funnelStage: 'Inicio',
    orderData: {
      productDetected: '',
      customerName: '',
      cedula: '',
      city: '',
      address: '',
      phone: '',
      packageSelected: '',
      gift: '',
      paymentMethod: '',
      inboxNote: ''
    },
    // Empty history: customer ALWAYS sends the first message
    history: []
  };
}

function getOrCreateSession(sessionId, businessHours, campaign) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, createEmptySession(sessionId, businessHours, campaign));
  }
  return sessions.get(sessionId);
}

app.get('/api/health', (_req, res) => {
  const hasApiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest';
  const catalog = loadCatalog();
  res.json({
    ok: true,
    model,
    hasApiKey,
    brand: catalog.brand.name,
    currentBusinessHours: resolveColombiaBusinessHours()
  });
});

app.post('/api/chat', async (req, res) => {
  const {
    sessionId = 'demo-session',
    message,
    businessHours = 'out_hours',
    campaign = 'melena'
  } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
  }

  const session = getOrCreateSession(sessionId, businessHours, campaign);
  session.businessHours = businessHours;
  session.campaign = campaign;

  try {
    const result = await runAgentTurn({
      session,
      userMessage: message.trim(),
      businessHours,
      campaign
    });
    return res.json(result);
  } catch (error) {
    if (error.code === 'MISSING_API_KEY') {
      return res.status(400).json({
        error: 'Falta configurar GEMINI_API_KEY en .env.local.',
        code: 'MISSING_API_KEY'
      });
    }
    console.error('Error en /api/chat:', error);
    const isOverloaded = error?.status === 503;
    return res.status(isOverloaded ? 503 : 500).json({
      error: isOverloaded
        ? 'Google Gemini está con alta demanda temporal (503). Por favor haz clic en enviar nuevamente en unos segundos.'
        : 'Error al consultar el modelo Gemini. Verifica tu GEMINI_API_KEY o intenta de nuevo.',
      details: error.message
    });
  }
});

app.post('/api/reset', (req, res) => {
  const {
    sessionId = 'demo-session',
    businessHours = 'out_hours',
    campaign = 'melena'
  } = req.body || {};

  const fresh = createEmptySession(sessionId, businessHours, campaign);
  sessions.set(sessionId, fresh);
  const route = resolveRouteConfig(businessHours, campaign);

  res.json({
    ok: true,
    telemetry: {
      routeId: route.routeId,
      routeLabel: route.routeLabel,
      ticketStatus: fresh.ticketStatus,
      intent: fresh.intent,
      funnelStage: fresh.funnelStage,
      orderData: fresh.orderData,
      turnCount: 0
    }
  });
});

// Real Callbell Bot Builder Webhook endpoint (free-tier compatible)
app.post('/api/webhook/callbell', async (req, res) => {
  const {
    contactId,
    phone,
    message,
    campaign = 'cloruro',
    businessHours = 'auto'
  } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Campo "message" requerido desde Callbell.' });
  }

  const resolvedBusinessHours =
    businessHours === 'in_hours' || businessHours === 'out_hours'
      ? businessHours
      : resolveColombiaBusinessHours();

  const sessionKey = `callbell-${contactId || phone || 'anon'}`;
  const session = getOrCreateSession(sessionKey, resolvedBusinessHours, campaign);
  session.businessHours = resolvedBusinessHours;
  session.campaign = campaign;

  try {
    const result = await runAgentTurn({
      session,
      userMessage: message.trim(),
      businessHours: resolvedBusinessHours,
      campaign
    });

    // Flat JSON response easy to map to Callbell Bot variables
    return res.json({
      reply: result.reply,
      ticketStatus: result.telemetry.ticketStatus,
      funnelStage: result.telemetry.funnelStage,
      quickReplyMode: result.quickReplyMode,
      productDetected: result.telemetry.orderData.productDetected,
      customerName: result.telemetry.orderData.customerName,
      cedula: result.telemetry.orderData.cedula,
      city: result.telemetry.orderData.city,
      address: result.telemetry.orderData.address,
      phone: result.telemetry.orderData.phone,
      packageSelected: result.telemetry.orderData.packageSelected,
      gift: result.telemetry.orderData.gift,
      paymentMethod: result.telemetry.orderData.paymentMethod,
      inboxNote: result.telemetry.orderData.inboxNote
    });
  } catch (error) {
    console.error('Error en /api/webhook/callbell:', error);
    return res.status(error?.status === 503 ? 503 : 500).json({
      reply: 'En un momento una de nuestras asesoras de WorldTV Colombia te atenderá con gusto.',
      ticketStatus: 'Transferido a Asesora'
    });
  }
});

app.listen(PORT, () => {
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest';
  const keyStatus = process.env.GEMINI_API_KEY?.trim() ? 'CONFIGURADA' : 'NO CONFIGURADA';
  console.log(`\n🚀 WorldTV Colombia - Bot Enrutamiento & Ventas IA`);
  console.log(`   URL: http://localhost:${PORT}`);
  console.log(`   Modelo: ${model}`);
  console.log(`   GEMINI_API_KEY: ${keyStatus}\n`);
});
