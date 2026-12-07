#!/usr/bin/env bash
# Empacota a função "telegram" num arquivo só (edge-dist/telegram.js).
# A função publicada no Supabase só importa esse arquivo, fixado num commit (jsDelivr),
# assim a publicação não depende de colar 25 arquivos.
set -euo pipefail
cd "$(dirname "$0")/.."
npx esbuild supabase/functions/telegram/index.ts --bundle --format=esm --platform=neutral \
  --external:'https://*' --external:'npm:*' --legal-comments=none --target=es2022 --log-level=warning --outfile=/tmp/sf-telegram.js
python3 - <<'PY'
import re
s = open('/tmp/sf-telegram.js').read()
s, n = re.subn(r'import QRCode from "npm:qrcode@1\.5\.4";', '// QRCode vem do arquivo de entrada da função (npm: só funciona lá).\nvar QRCode = { toBuffer: (...a) => globalThis.__SF_QR.toBuffer(...a) };', s)
assert n == 1, "import do qrcode mudou"
open('edge-dist/telegram.js', 'w').write("// GERADO a partir de supabase/functions/telegram (esbuild). Não editar à mão: rode scripts/build-edge.sh.\n" + s)
PY
npx esbuild supabase/functions/bot-api/index.ts --bundle --format=esm --platform=neutral \
  --external:'https://*' --legal-comments=none --target=es2022 --log-level=warning --outfile=edge-dist/bot-api.js
echo "ok: edge-dist/telegram.js e edge-dist/bot-api.js"
