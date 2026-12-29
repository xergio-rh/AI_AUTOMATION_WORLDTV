# Guía Rápida de Activación de Cuentas y Planes — Bot IA WorldTV Colombia

Para pasar el Bot de Ventas con IA de **fase prototipo** a **producción 100% bajo las cuentas corporativas de WorldTV Colombia / Call Center Sión S.A.S.**, es necesario crear y activar únicamente **2 plataformas** (el proceso toma menos de 15 minutos en total).

> **Importante:** Una vez completados los 2 pasos, solo deben compartir los accesos indicados al final de este documento para hacer la conexión hoy mismo.

---

## PASO 1: Google AI Studio (Motor de Inteligencia Artificial — Gemini)

Aquí se genera la llave (`API Key`) que le da inteligencia al bot y se activa la facturación por consumo real (aprox. **$3 a $14 USD/mes** según volumen nocturno).

### 1.1 Crear cuenta y activar facturación (Pay-as-you-go)
1. Ingresar con el **correo corporativo de Google / Gmail de la empresa** a:  
   🔗 **https://aistudio.google.com/apikey**
2. Aceptar los términos de servicio de Google AI Studio.
3. Hacer clic en el botón azul **"Create API key"** (arriba a la derecha).
4. Si les pide seleccionar o crear un proyecto, hacer clic en **"Create API key in new project"**.
5. **Copiar y guardar esa llave** (empieza por `AIza...`). *No compartirla en grupos públicos.*

### 1.2 Vincular tarjeta y poner tope de gasto mensual (Obligatorio para producción)
El plan gratuito de Gemini tiene límites muy bajos por minuto que bloquearían el bot cuando escriban varios clientes a la vez. Para pasarlo a pago por uso:
1. En la misma pantalla de **https://aistudio.google.com/apikey**, en la tabla donde aparece su nueva llave, buscar la columna **Plan** y hacer clic en **"Set up Billing"** (o **"Upgrade"**).
2. Esto los llevará a **Google Cloud Billing** (🔗 **https://console.cloud.google.com/billing**).
3. Hacer clic en **"Crear cuenta de facturación"** / **"Add billing account"**, seleccionar **Colombia**, ingresar los datos de la empresa (**Call Center Sión S.A.S. / NIT 900516873**) y registrar la **tarjeta corporativa**.
4. Confirmar que el proyecto quede vinculado a esa cuenta de facturación. En Google AI Studio la columna *Plan* cambiará a **"Pay-as-you-go"**.
5. *(Recomendado)* En el menú izquierdo de Google Cloud Billing → **Presupuestos y alertas (Budgets & alerts)** → crear una alerta de **$20 USD/mes** para tener control total del gasto.

---

## PASO 2: Render (Servidor 24/7 donde corre el Bot)

Aquí vive el código del bot encendido las 24 horas para responderle a Callbell en menos de 3 segundos.

### 2.1 Crear cuenta corporativa en Render
1. Ingresar con el **correo corporativo de la empresa** a:  
   🔗 **https://dashboard.render.com/register**
2. Pueden registrarse directamente con correo y contraseña o usando *"Continue with Google"* con el correo corporativo.

### 2.2 Agregar método de pago
1. Una vez dentro del panel, ir directo a Facturación:  
   🔗 **https://dashboard.render.com/billing**
2. En la sección **Payment Method**, hacer clic en **"Add Payment Method"** e ingresar la **tarjeta corporativa** (no cobra nada de inmediato hasta que se active el servicio Starter).

### 2.3 Plan que se debe usar
* **Plan a seleccionar:** **Starter — $7 USD / mes** *(~$30.800 COP/mes)*.
* **Por qué no usar el plan Free:** El plan gratuito se apaga cada 15 minutos sin tráfico; cuando un cliente escribe por WhatsApp tarda ~40 segundos en despertar y **Callbell cancela la respuesta por timeout (10s)**. El plan **Starter ($7/mes)** mantiene el servidor encendido 24/7.

### 2.4 Cómo dar acceso para subir y conectar el bot hoy mismo
Tienen dos opciones (elegir la que prefieran):
* **Opción A (Más rápida — Recomendada):** En el menú superior derecho de Render → **Account Settings** → **API Keys** (🔗 **https://dashboard.render.com/u/settings#api-keys**) → clic en **"Create API Key"**, ponerle nombre `WorldTV-Deploy` y enviarme esa llave, **o** invitarme como colaborador desde **Team / Members** con mi correo.
* **Opción B (Guiada en llamada de 5 min):** En el panel principal (🔗 **https://dashboard.render.com/**) → clic en **"New +"** → **"Web Service"** → conectar el repositorio del proyecto → seleccionar plan **Starter ($7/month)** → en *Environment Variables* pegar la `GEMINI_API_KEY` del Paso 1.

---

## Resumen de Costos Mensuales (Cuentas Propias de WorldTV)

| Servicio | Plan | Costo Mensual Estimado |
| :--- | :--- | :--- |
| **Render** | Starter (Servidor 24/7) | **$7 USD / mes** (fijo) |
| **Google Gemini API** | Pay-as-you-go (`gemini-flash-lite-latest`) | **$3 – $14 USD / mes** (variable según chats nocturnos) |
| **Total estimado** | Operación normal (80–150 chats/noche) | **$10 – $21 USD / mes** *(~$44.000 – $92.400 COP)* |

---

## Checklist: ¿Qué me deben enviar hoy para dejarlo funcionando?

Una vez hechos los pasos anteriores, por favor envíenme por mensaje directo:
1. **`GEMINI_API_KEY`**: La llave `AIza...` generada en Google AI Studio (ya con facturación *Pay-as-you-go* activa).
2. **Acceso a la cuenta de Render de WorldTV**: Ya sea la **Render API Key** o la **invitación al Team/Workspace** de Render para desplegar el servicio en el plan **Starter ($7/mes)** y actualizar la URL del webhook en Callbell.
