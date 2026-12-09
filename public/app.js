const SESSION_ID = 'worldtv-minimal-demo';

let businessHours = 'out_hours';
const campaign = 'melena';
let isBusy = false;

const btnInHours = document.getElementById('btn-in-hours');
const btnOutHours = document.getElementById('btn-out-hours');
const resetBtn = document.getElementById('reset-btn');

const apiText = document.getElementById('api-text');
const missingKeyBanner = document.getElementById('missing-key-banner');

const waMessages = document.getElementById('wa-messages');
const waStatus = document.getElementById('wa-status');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');

const contextualReplies = document.getElementById('contextual-replies');
const contextualButtons = document.getElementById('contextual-buttons');

const metricLatency = document.getElementById('metric-latency');
const lastInputEl = document.getElementById('last-input');
const intentText = document.getElementById('intent-text');

const ORDER_FIELDS = [
  'productDetected',
  'customerName',
  'cedula',
  'city',
  'address',
  'phone',
  'packageSelected',
  'gift',
  'paymentMethod'
];

function getTimeStr() {
  return new Date().toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function appendMessage(role, text) {
  const hint = document.getElementById('wa-empty-hint');
  if (hint) hint.remove();

  const wrapper = document.createElement('div');
  wrapper.className = `flex flex-col max-w-[82%] ${role === 'user' ? 'self-end' : 'self-start'}`;

  const bubble = document.createElement('div');
  bubble.className = `px-3.5 py-2 rounded-lg text-[13.5px] leading-relaxed text-[#e9edef] whitespace-pre-wrap break-words ${
    role === 'user' ? 'bg-[#005c4b]' : 'bg-[#182229]'
  }`;
  bubble.textContent = text;

  const meta = document.createElement('div');
  meta.className = 'flex items-center justify-end gap-1 mt-1 text-[10px] text-[#8696a0]';
  meta.textContent = getTimeStr();

  bubble.appendChild(meta);
  wrapper.appendChild(bubble);
  waMessages.appendChild(wrapper);
  waMessages.scrollTop = waMessages.scrollHeight;
}

function showTyping() {
  waStatus.textContent = 'escribiendo...';
  const row = document.createElement('div');
  row.id = 'typing-indicator';
  row.className = 'self-start bg-[#182229] px-3.5 py-2.5 rounded-lg inline-flex items-center gap-1.5';
  row.innerHTML = '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
  waMessages.appendChild(row);
  waMessages.scrollTop = waMessages.scrollHeight;
}

function hideTyping() {
  waStatus.textContent = 'En línea';
  const el = document.getElementById('typing-indicator');
  if (el) el.remove();
}

function renderContextualReplies(quickReplies) {
  contextualButtons.innerHTML = "";
  const list = Array.isArray(quickReplies) ? quickReplies.filter(Boolean).slice(0, 3) : [];
  if (list.length > 0) {
    contextualReplies.classList.remove("hidden");
    list.forEach((label) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "text-xs px-3 py-1.5 rounded-md bg-[#182229] hover:bg-[#222e35] border border-[#2a3942] text-[#e9edef] transition-colors";
      btn.textContent = label;
      btn.addEventListener("click", () => sendMessage(label));
      contextualButtons.appendChild(btn);
    });
  } else {
    contextualReplies.classList.add("hidden");
  }
}

function updateToggleStyles() {
  const active = 'px-2.5 py-1 rounded text-xs font-medium transition-colors bg-[#27272a] text-[#fafafa]';
  const inactive = 'px-2.5 py-1 rounded text-xs font-medium transition-colors text-[#71717a] hover:text-[#fafafa]';
  btnInHours.className = businessHours === 'in_hours' ? active : inactive;
  btnOutHours.className = businessHours === 'out_hours' ? active : inactive;
}

function updateTelemetry(telemetry, latencyMs) {
  if (!telemetry) return;

  if (typeof latencyMs === 'number') {
    metricLatency.textContent = `${latencyMs} ms`;
  }

  intentText.textContent = telemetry.intent || '—';

  const data = telemetry.orderData || {};
  ORDER_FIELDS.forEach((key) => {
    const valEl = document.getElementById(`val-${key}`);
    if (!valEl) return;
    const value = data[key]?.trim();
    valEl.textContent = value || '—';
  });
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    if (data.hasApiKey) {
      apiText.textContent = data.model;
      missingKeyBanner.classList.add('hidden');
    } else {
      apiText.textContent = 'Sin API Key';
      missingKeyBanner.classList.remove('hidden');
    }
  } catch {
    apiText.textContent = 'Desconectado';
  }
}

async function resetSession() {
  updateToggleStyles();
  contextualReplies.classList.add('hidden');
  metricLatency.textContent = '-- ms';
  lastInputEl.textContent = '—';

  waMessages.innerHTML = `
    <div id="wa-empty-hint" class="self-center text-center text-[#71717a] text-xs py-4">
      Escribe el primer mensaje como cliente para iniciar.
    </div>
  `;

  try {
    const res = await fetch('/api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: SESSION_ID,
        businessHours,
        campaign
      })
    });
    const data = await res.json();
    updateTelemetry(data.telemetry);
  } catch {
    // ignore
  }
}

async function sendMessage(text) {
  if (isBusy || !text.trim()) return;
  isBusy = true;
  sendBtn.disabled = true;

  const cleanText = text.trim();
  lastInputEl.textContent = cleanText;
  appendMessage('user', cleanText);
  showTyping();

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: SESSION_ID,
        message: cleanText,
        businessHours,
        campaign
      })
    });
    const data = await res.json();
    hideTyping();

    if (!res.ok) {
      appendMessage('bot', data.error || 'Error procesando mensaje');
      return;
    }

    appendMessage('bot', data.reply);
    updateTelemetry(data.telemetry, data.latencyMs);
    renderContextualReplies(data.quickReplies);
  } catch {
    hideTyping();
    appendMessage('bot', 'Error de conexión con el servidor.');
  } finally {
    isBusy = false;
    sendBtn.disabled = false;
    chatInput.focus();
  }
}

btnInHours.addEventListener('click', () => {
  if (businessHours === 'in_hours' || isBusy) return;
  businessHours = 'in_hours';
  resetSession();
});

btnOutHours.addEventListener('click', () => {
  if (businessHours === 'out_hours' || isBusy) return;
  businessHours = 'out_hours';
  resetSession();
});

resetBtn.addEventListener('click', () => {
  if (!isBusy) resetSession();
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = chatInput.value;
  if (!val.trim()) return;
  chatInput.value = '';
  sendMessage(val);
});

checkHealth();
resetSession();
