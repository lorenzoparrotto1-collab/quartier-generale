// Scarica le foto del capo dallo spazio pubblico del gestionale (solo da questo indirizzo).
const BASE = 'https://vkdygpgipnruydjjlwhc.supabase.co/storage/v1/object/public/foto/';
chrome.runtime.onMessage.addListener((msg, _s, rispondi) => {
  if (!msg || msg.tipo !== 'foto' || !Array.isArray(msg.url)) return;
  (async () => {
    const out = [];
    for (const u of msg.url.slice(0, 20)) {
      if (typeof u !== 'string' || !u.startsWith(BASE)) continue;
      try {
        const r = await fetch(u); if (!r.ok) continue;
        const b = new Uint8Array(await r.arrayBuffer()); let s = '';
        for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        out.push({ tipo: r.headers.get('content-type') || 'image/jpeg', b64: btoa(s) });
      } catch {}
    }
    rispondi(out);
  })();
  return true;
});
