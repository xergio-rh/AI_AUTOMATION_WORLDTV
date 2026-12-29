# Costos y Gastos de Operación y Mantenimiento — WorldTV Colombia IA

Este documento detalla los gastos reales para operar y mantener en producción el proyecto **WorldTV Colombia (`worldtv-whatsapp-ai-demo`)**, combinando el presupuesto base documentado en [`Cotizacion_Bot_IA_WorldTV.pdf`](./Cotizacion_Bot_IA_WorldTV.pdf) con los hallazgos técnicos identificados directamente en el código fuente (`src/server.js`, `src/agent.js`, `render.yaml`).

> **Referencia cambiaria base:** TRM `$4.400 COP / USD` (según cotización del proyecto).  
> **Horario cubierto por IA:** Fuera de horario laboral (noches entre semana después de las 5:00 PM, sábados después de la 1:00 PM, domingos y festivos en zona `America/Bogota`). En horario laboral (`in_hours`), el bot responde con un mensaje fijo sin consumir tokens de IA (`$0`).

---

## 1. Resumen Ejecutivo por Escenario (Mensual)

| Escenario Operativo | Volumen Nocturno | Servidor 24/7 + BD | Consumo IA (Gemini) | Total Mensual (USD) | Total Aprox. (COP) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Piloto / Pruebas** *(actual en `render.yaml`)* | Pruebas internas | `$0` (Render Free) | `$0` (Free Tier) | **$0 USD** | **$0 COP** |
| **Producción Moderada** | ~80 chats/noche (2.400/mes) | `$7 USD` | `$3 – $7 USD` | **$10 – $14 USD** | **$44.000 – $61.600 COP** |
| **Producción Alta** | ~150 chats/noche (4.500/mes) | `$7 – $10 USD` | `$7 – $14 USD` | **$14 – $24 USD** | **$61.600 – $105.600 COP** |
| **Producción Masiva** | ~300 chats/noche (9.000/mes) | `$10 USD` | `$14 – $28 USD` | **$24 – $38 USD** | **$105.600 – $167.200 COP** |

---

## 2. Desglose Detallado de Componentes y Costos

### A. Motor de Inteligencia Artificial (Google Gemini API)
* **Modelo configurado:** `gemini-flash-lite-latest` (definido en `src/agent.js` y `src/server.js`).
* **Consumo estimado por conversación:** ~10.000 tokens de entrada y ~700 tokens de salida en conversaciones completas de 4 a 6 turnos (incluyendo el catálogo de 21 productos, guía comercial INVIMA, métodos de pago y extracción CRM). Consultas cortas de precio (1–2 turnos) consumen ~70% menos.
* **Costo mensual estimado:**
  * 80 chats/noche: **$3 – $7 USD/mes**
  * 150 chats/noche: **$7 – $14 USD/mes**
  * 300 chats/noche: **$14 – $28 USD/mes**
* **Riesgo técnico de costo en el código actual:**
  * `src/agent.js` tiene un fallback automático a `gemini-3.5-flash` si `gemini-flash-lite-latest` o `gemini-3.5-flash-lite` devuelven error `429`, `503` o `404`. El modelo `flash` estándar tiene un costo por token mayor que `flash-lite`.
  * El historial (`session.history`) no tiene límite de turnos y el `systemInstruction` completo se reenvía en cada turno; conversaciones muy largas incrementan el consumo de entrada.
* **Control recomendado:** Configurar alertas y tope mensual de gasto en Google Cloud (ej. `$20 USD/mes`) y añadir autenticación en `/api/webhook/callbell` para evitar consumo no autorizado.

### B. Servidor Backend 24/7 (Node.js / Express)
* **Estado actual (`render.yaml`):** Configurado en `plan: free`.
* **Por qué NO sirve el plan Free para producción:** Render Free suspende el servicio tras 15 minutos de inactividad. El arranque en frío (*cold start*) tarda más que el timeout de Callbell (~10 segundos), provocando fallos en el webhook y pérdida de sesiones en RAM.
* **Costo en producción:**
  * **Render Starter:** **$7 USD/mes** (siempre encendido, respuesta < 3s).
  * **VPS propio / compartido (ej. Hetzner, DigitalOcean, Contabo):** **$7 – $10 USD/mes** (o **$0** si Call Center Sión S.A.S. ya cuenta con un servidor propio).

### C. Base de Datos / Persistencia de Sesiones
* **Estado actual en código:** Las sesiones se guardan en memoria RAM (`const sessions = new Map()` en `src/server.js`), por lo que se pierden en cada reinicio o despliegue.
* **Costo estimado:** **$0 USD/mes** utilizando un tier gratuito (PostgreSQL/Redis externo) o instalando Redis/PostgreSQL dentro del mismo VPS de `$7–$10 USD`.
* *Nota:* Si se opta por Render Postgres Free, recordar que las bases gratuitas en Render tienen vigencia limitada (expiran y requieren migración o upgrade a plan pago desde ~$7 USD/mes).

### D. Callbell (Enrutamiento y Mensajería)
* **Costo adicional del proyecto:** **$0 USD adicionales** (el bloque Webhook + Google Sheets viene incluido en el plan actual que opere la empresa).
* *Dependencia:* Se asume que la licencia base de Callbell con acceso a Bot Builder y Webhooks ya está cubierta dentro del presupuesto operativo del call center.

### E. WhatsApp Business API (Meta)
* **Costo dentro de la ventana de 24h:** **$0 USD** para respuestas de servicio cuando el cliente inicia la conversación desde Meta Ads (esquema actual del bot).
* **Posible costo futuro (no incluido en el flujo actual):** Si más adelante se automatizan mensajes salientes *fuera* de la ventana de 24 horas (ej. recordatorios de carrito abandonado o notificaciones proactivas con plantillas de utilidad/marketing), Meta cobrará por plantilla enviada según la tarifa vigente en Colombia.

### F. Automatizaciones Opcionales (Fase 2)
* **Orquestación n8n:** **$0 USD/mes** usando *Community Edition* autoalojada en el mismo VPS.
* **Shopify Admin API:** **$0 USD adicionales** mediante una *Custom App* privada dentro de la tienda Shopify existente (para crear órdenes contraentrega o *Draft Orders* sin digitación manual).

---

## 3. Gastos de Mantenimiento Operativo y Técnico (No Infraestructura)

Aunque la infraestructura mensual oscila entre **$10 y $38 USD/mes**, mantener el proyecto saludable requiere considerar:

1. **Actualización del catálogo (`src/data/catalog.json`):** Cambios de precios, nuevos productos, agotados, promociones, cuentas bancarias o registros INVIMA requieren editar el JSON y redesplegar (o migrar el catálogo a una hoja de cálculo/base de datos).
2. **Hardening pendiente antes de producción masiva:**
   * Migrar `sessions` de RAM (`Map`) a Redis o PostgreSQL.
   * Proteger `POST /api/webhook/callbell` con un token secreto o validación de origen.
   * Cachear `catalog.json` y el prompt base en memoria al arrancar el servidor.
   * Limpiar datos de categoría/tags en `catalog.json` (ej. referencias de gafas *Relax Vision* etiquetadas como `"Bebida funcional"`).
3. **Monitoreo:** Revisión periódica de logs en Render/VPS y consumo en Google AI Studio / Google Cloud Billing.

---

## 4. Retorno de Inversión (ROI) Estimado

* **Ticket promedio de productos / combos:** entre `$94.900 COP` y `$225.000 COP` (1 a 3 unidades).
* **Punto de equilibrio:** Con **1 sola venta cerrada** en horario nocturno o festivo se cubre prácticamente todo el costo operativo mensual del escenario de producción moderada o alta (`$44.000 – $105.600 COP/mes`).
