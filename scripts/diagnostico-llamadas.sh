#!/usr/bin/env bash
# ¿Por qué Nicol no recibe las llamadas de WhatsApp al 611? (solo lectura, no imprime claves)
# Uso desde la raíz del repo:  bash scripts/diagnostico-llamadas.sh
set -a; . ./.env.local; set +a
# El token de .env.local está caducado (12-ago-2026): se lee uno recién copiado del portapapeles.
# No se guarda en ningún sitio ni se imprime.
TOKEN=$(powershell.exe -NoProfile -Command Get-Clipboard | tr -d '\r\n ')
case "$TOKEN" in
  EAA*) ;;
  *) echo "Copia primero el token de Meta (empieza por EAA) y vuelve a lanzar este script."; exit 1 ;;
esac
G="https://graph.facebook.com/v26.0"
get() { curl -s "$G/$1" -H "Authorization: Bearer $TOKEN"; echo; echo; }

echo "== 1. Número y desvío de webhooks (webhook_configuration) =="
get "$WHATSAPP_PHONE_ID?fields=display_phone_number,platform_type,status,webhook_configuration"
echo "== 2. Ajustes de llamadas del número (calling) =="
get "$WHATSAPP_PHONE_ID/settings"
for W in 1747480553348187 1159230163756076 909628421822356; do
  echo "== 3. Apps suscritas a la cuenta $W =="
  get "$W/subscribed_apps"
done
