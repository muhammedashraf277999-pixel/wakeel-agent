#!/usr/bin/env bash
# إدارة سيرفر وكيلي. شغّله بدون أوامر لعرض المساعدة.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
dc() { docker compose "$@"; }
hex() { openssl rand -hex "${1:-32}"; }
need() { command -v docker >/dev/null && docker compose version >/dev/null 2>&1 || { echo 'ثبّت Docker الأول: https://docs.docker.com/engine/install/'; exit 1; }; }
domain() { grep '^DOMAIN=' .env | cut -d= -f2; }

case "${1:-}" in
  install)
    need
    if [ ! -f .env ]; then
      ip=$(curl -4 -fsS https://api.ipify.org || true)
      auto=${ip:+${ip//./-}.sslip.io}
      read -rp "الدومين (اضغط Enter لاستخدام ${auto:-...}): " d
      d=${d:-$auto}; [[ "$d" =~ ^[A-Za-z0-9.-]+$ ]] || { echo 'اكتب دومين صحيح'; exit 1; }
      read -rsp 'توكن بوت تيليجرام من BotFather (Enter للتخطي): ' tg; echo
      [[ -z "$tg" || "$tg" =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]] || { echo 'التوكن غير صحيح'; exit 1; }
      cat > .env <<EOF
DOMAIN=$d
POSTGRES_PASSWORD=$(hex 24)
APP_DB_PASSWORD=$(hex 24)
AUTH_DB_PASSWORD=$(hex 24)
MASTER_KEY=$(openssl rand -base64 32)
JWT_SECRET=$(hex)
SEARXNG_SECRET=$(hex)
FREELLMAPI_ENCRYPTION_KEY=$(hex)
TELEGRAM_BOT_TOKEN=$tg
EOF
    fi
    chmod 644 Caddyfile searxng/settings.yml caddy-extra/*.caddy; chmod 755 searxng caddy-extra
    dc build web && dc up -d
    echo 'اعمل حساب المالك:'; dc run --rm owner
    echo; echo "تم. عنوان السيرفر في التطبيق: https://$(domain)"
    echo 'الخطوة الجاية: ./wakeel.sh models-open علشان تضيف مفاتيح النماذج في FreeLLMAPI.' ;;
  models-open) # لوحة FreeLLMAPI تتفتح مؤقتاً، ومسار النماذج نفسه يفضل مقفول من برة
    host="llm-$(domain)"
    printf '%s {\n\t@api path /v1 /v1/*\n\trespond @api 403\n\treverse_proxy freellmapi:3001\n}\n' "$host" > caddy-extra/llm.caddy; chmod 644 caddy-extra/llm.caddy
    dc exec caddy caddy reload --config /etc/caddy/Caddyfile
    echo "افتح https://$host واعمل حساب. كود الإعداد لأول مرة:"
    dc logs freellmapi 2>&1 | grep -i 'code' | tail -3 || true
    echo 'لو دومينك خاص، ضيف سجل DNS باسم '"$host"'. بعد ما تخلص: ./wakeel.sh models-close' ;;
  models-close) rm -f caddy-extra/llm.caddy; dc exec caddy caddy reload --config /etc/caddy/Caddyfile; echo 'اللوحة اتقفلت' ;;
  telegram)
    read -rsp 'توكن البوت: ' tg; echo; [[ "$tg" =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]] || { echo 'التوكن غير صحيح'; exit 1; }
    sed -i "s|^TELEGRAM_BOT_TOKEN=.*|TELEGRAM_BOT_TOKEN=$tg|" .env; dc up -d web worker ;;
  update) dc pull --ignore-buildable && dc build web && dc up -d ;;
  backup)
    mkdir -p backups; f="backups/$(date +%Y%m%d-%H%M%S)"
    dc exec -T db pg_dump -U postgres -Fc wakeel > "$f.dump"
    dc run --rm --no-deps -T --entrypoint tar web -C /data -cf - files > "$f-files.tar"
    echo "$f.dump و $f-files.tar. احفظ معاهم نسخة من .env في مكان آمن." ;;
  logs) dc logs --tail 100 -f web worker ;;
  *) echo 'الأوامر: install | models-open | models-close | telegram | update | backup | logs' ;;
esac
