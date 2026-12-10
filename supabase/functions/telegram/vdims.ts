// Largura/altura reais do vídeo (lidas do MP4: caixa tkhd, já com a rotação).
// Sem isto, o Telegram às vezes mostra o vídeo quadrado quando ele baixa pelo link.
const memo = new Map<string, { width: number; height: number } | null>();

async function range(url: string, from: number, to: number) {
  const r = await fetch(url, { headers: { Range: `bytes=${from}-${to}` } });
  const b = new Uint8Array(await r.arrayBuffer());
  return r.status === 206 ? b : b.slice(from, to + 1); // servidor sem Range: devolveu tudo
}

const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const s32 = (b: Uint8Array, i: number) => u32(b, i) | 0;
const type = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

/** Acha a caixa moov olhando só os cabeçalhos do topo do arquivo. */
async function moovOf(url: string) {
  let pos = 0;
  for (let n = 0; n < 20; n++) {
    const h = await range(url, pos, pos + 15);
    if (h.length < 8) return null;
    let size = u32(h, 0);
    if (size === 1) size = u32(h, 8) * 2 ** 32 + u32(h, 12);
    if (type(h, 4) === "moov") return await range(url, pos, pos + size - 1);
    if (size < 8) return null;
    pos += size;
  }
  return null;
}

function parse(m: Uint8Array) {
  for (let i = 4; i + 4 < m.length; i++) {
    if (type(m, i) !== "tkhd") continue;
    const start = i - 4, size = u32(m, start);
    const w = u32(m, start + size - 8) >>> 16, h = u32(m, start + size - 4) >>> 16;
    if (!w || !h) continue;
    const a = s32(m, start + size - 44); // matriz: a = 0 → girado 90°/270°
    return a === 0 ? { width: h, height: w } : { width: w, height: h };
  }
  return null;
}

export async function videoDims(url: string) {
  if (memo.has(url)) return memo.get(url) ?? null;
  const d = await moovOf(url).then((m) => (m ? parse(m) : null)).catch(() => null);
  memo.set(url, d);
  return d;
}

/** Campos extras para sendVideo / item de álbum. */
export async function videoExtra(m: { url: string; type: string }) {
  if (m.type !== "video") return {};
  const d = await videoDims(m.url);
  return { supports_streaming: true, ...(d ?? {}) };
}
