# edge-dist

`telegram.js` é a função `telegram` do Supabase empacotada num arquivo só (gerada por `scripts/build-edge.sh`).

Para publicar: rode o script, faça commit e publique a função `telegram` com dois arquivos:
`index.ts` (abaixo, com o hash do commit) e nada mais. O Supabase baixa o arquivo fixo daquele commit na hora de publicar.

```ts
import QRCode from "npm:qrcode@1.5.4";
(globalThis as unknown as { __SF_QR: unknown }).__SF_QR = QRCode;
import "https://cdn.jsdelivr.net/gh/YanGildo/superflowbyclaude@<COMMIT>/edge-dist/telegram.js";
```
