// Compila il modulo "Vendi" di Vinted con i dati passati dal gestionale nell'indirizzo (#rlpub=...).
// Non preme mai "Carica": controlli e pubblichi tu.
(async () => {
  // Il dato arriva nell'indirizzo (#rlpub=...): lo salvo subito, prima che Vinted cambi la pagina.
  const m = location.hash.match(/rlpub=([^&]+)/);
  if (m) { try { sessionStorage.setItem('rlpub', m[1]); history.replaceState(null, '', location.pathname + location.search); } catch {} }
  if (!/\/items\/new/.test(location.pathname)) return;
  const grezzo = sessionStorage.getItem('rlpub');
  if (!grezzo) return;
  sessionStorage.removeItem('rlpub');
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
  let a;
  try { a = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(grezzo))))); } catch { return; }
  const testo = (v, n) => String(v == null ? '' : v).slice(0, n);
  const dati = {
    titolo: testo(a.titolo, 100), descrizione: testo(a.descrizione, 2000), prezzo: testo(a.prezzo, 10),
    marca: testo(a.marca, 60), taglia: testo(a.taglia, 20), condizione: testo(a.condizione, 40),
    categoria: testo(a.categoria, 120), colore: testo(a.colore, 40), foto: Array.isArray(a.foto) ? a.foto.slice(0, 20) : []
  };

  const visibile = el => el && el.offsetParent !== null;
  const scrivi = (el, v) => {
    if (!el || !v) return false;
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  };
  const perEtichetta = (re, sel) => {
    for (const l of document.querySelectorAll('label')) {
      if (!re.test(l.textContent || '')) continue;
      const id = l.getAttribute('for'); let el = id && document.getElementById(id);
      if (!el) el = l.parentElement && l.parentElement.querySelector(sel);
      if (el && el.matches(sel)) return el;
    }
    return null;
  };
  const trova = (sels, re, tipo) => {
    for (const s of sels) { const el = document.querySelector(s); if (visibile(el)) return el; }
    return perEtichetta(re, tipo);
  };
  const campi = () => ({
    titolo: trova(['[data-testid="title--input"]', 'input#title', 'input[name="title"]'], /titolo/i, 'input'),
    descrizione: trova(['[data-testid="description--input"]', 'textarea#description', 'textarea[name="description"]'], /descri/i, 'textarea'),
    prezzo: trova(['[data-testid="price-input--input"]', 'input#price', 'input[name="price"]'], /prezzo/i, 'input'),
    file: document.querySelector('input[type="file"][accept*="image"]') || document.querySelector('input[type="file"]')
  });


  const pausa = ms => new Promise(r => setTimeout(r, ms));
  const norm = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const opzioni = () => [...document.querySelectorAll('[role="option"],[role="menuitem"],[role="radio"],li,[data-testid*="item"],[class*="cell"]')].filter(visibile);
  const cliccaTesto = async (testi, esatto) => {
    for (const t of testi) {
      const n = norm(t); if (!n) continue;
      const el = opzioni().find(o => { const x = norm(o.innerText).split('\n')[0]; return esatto ? x === n : (x === n || x.startsWith(n + ' ') || x.startsWith(n)); });
      if (el) { (el.querySelector('input,button,[role="button"]') || el).click(); await pausa(500); return true; }
    }
    return false;
  };
  const apriCampo = async re => {
    let el = null;
    for (const l of document.querySelectorAll('label,[class*="title"],[class*="label"]')) {
      if (!re.test(l.textContent || '') || (l.textContent || '').length > 40) continue;
      const id = l.getAttribute && l.getAttribute('for');
      el = (id && document.getElementById(id)) || (l.parentElement && l.parentElement.querySelector('input,[role="button"],button,[role="combobox"]'));
      if (el && visibile(el)) break; el = null;
    }
    if (!el) return false;
    el.click(); if (el.focus) el.focus(); await pausa(700); return true;
  };
  const cerca = async v => {
    const inp = document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement
      : [...document.querySelectorAll('input[type="search"],input[placeholder*="erca"]')].find(visibile);
    if (inp && v) { scrivi(inp, v); await pausa(900); }
  };
  const condVinted = c => { const n = norm(c); if (n.includes('con cartellino')) return ['Nuovo con cartellino']; if (n.includes('senza cartellino')) return ['Nuovo senza cartellino']; if (n.startsWith('ottim')) return ['Ottime', 'Ottime condizioni']; if (n.startsWith('buon')) return ['Buone', 'Buone condizioni']; if (n.startsWith('discret')) return ['Discrete', 'Discrete condizioni']; return [c]; };
  const menu = async (fatti) => {
    try { if (dati.categoria && await apriCampo(/^\s*categoria/i)) { let ok = true; for (const pz of dati.categoria.split('>').map(x => x.trim()).filter(Boolean)) { if (!await cliccaTesto([pz])) { ok = false; break; } } if (ok) fatti.push('categoria'); } } catch {}
    try { if (dati.marca && await apriCampo(/^\s*marca/i)) { await cerca(dati.marca); if (await cliccaTesto([dati.marca, 'Polo Ralph Lauren', 'Ralph Lauren'])) fatti.push('marca'); } } catch {}
    try { if (dati.taglia && await apriCampo(/^\s*taglia/i)) { if (await cliccaTesto([dati.taglia], true) || await cliccaTesto([dati.taglia])) fatti.push('taglia'); } } catch {}
    try { if (dati.condizione && await apriCampo(/^\s*condizion/i)) { if (await cliccaTesto(condVinted(dati.condizione))) fatti.push('condizioni'); } } catch {}
    try { if (dati.colore && await apriCampo(/^\s*colore/i)) { if (await cliccaTesto([dati.colore.split(/[ ,]/)[0]])) fatti.push('colore'); } } catch {}
    document.body.click();
  };

  const pannello = document.createElement('div');
  pannello.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:340px;background:#111214;color:#fff;font:14px/1.45 system-ui,sans-serif;padding:14px 16px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.35)';
  const riga = (k, v) => v ? `<div style="display:flex;justify-content:space-between;gap:10px;margin-top:6px"><span><b>${k}:</b> ${v.replace(/[<>&]/g, '')}</span><button data-c="${encodeURIComponent(v)}" style="background:#2b2d31;color:#fff;border:0;border-radius:8px;padding:2px 8px;cursor:pointer">Copia</button></div>` : '';
  const mostra = stato => {
    pannello.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b>Gestionale RL</b><button id="rlx" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer">×</button></div>
      <div style="margin-top:6px">${stato}</div>
      <div style="margin-top:8px;opacity:.85">Se un menu è rimasto vuoto, sceglilo tu:</div>
      ${riga('Categoria', dati.categoria)}${riga('Marca', dati.marca)}${riga('Taglia', dati.taglia)}${riga('Condizioni', dati.condizione)}${riga('Colore', dati.colore)}
      <div style="margin-top:8px;opacity:.85">Controlla tutto e poi premi tu "Carica".</div>`;
    pannello.querySelector('#rlx').onclick = () => pannello.remove();
    pannello.querySelectorAll('[data-c]').forEach(b => b.onclick = () => navigator.clipboard.writeText(decodeURIComponent(b.dataset.c)).then(() => { b.textContent = 'Copiato'; }));
  };
  document.body.appendChild(pannello);
  mostra('Compilo l\'annuncio…');

  let tentativi = 0;
  const prova = async () => {
    const c = campi();
    if (!c.titolo && tentativi++ < 60) return setTimeout(prova, 500);
    const fatti = [];
    if (scrivi(c.titolo, dati.titolo)) fatti.push('titolo');
    if (scrivi(c.descrizione, dati.descrizione)) fatti.push('descrizione');
    if (scrivi(c.prezzo, dati.prezzo)) fatti.push('prezzo');
    if (c.file && dati.foto.length) {
      mostra('Carico le foto…');
      const foto = await new Promise(ok => chrome.runtime.sendMessage({ tipo: 'foto', url: dati.foto }, r => ok(r || [])));
      if (foto.length) {
        const dt = new DataTransfer();
        foto.forEach((f, i) => {
          const bin = Uint8Array.from(atob(f.b64), ch => ch.charCodeAt(0));
          dt.items.add(new File([bin], `foto-${i + 1}.jpg`, { type: f.tipo }));
        });
        c.file.files = dt.files;
        c.file.dispatchEvent(new Event('change', { bubbles: true }));
        c.file.dispatchEvent(new Event('input', { bubbles: true }));
        fatti.push(foto.length + ' foto');
      }
    }
    mostra('Scelgo categoria, marca, taglia e condizioni…');
    await menu(fatti);
    const serve = ['titolo', 'descrizione', 'prezzo', 'categoria', 'marca', 'taglia', 'condizioni'];
    const mancano = serve.filter(x => !fatti.includes(x));
    if (!fatti.some(x => /foto$/.test(x))) mancano.push('foto');
    const bottone = [...document.querySelectorAll('button,[role="button"]')].filter(visibile).find(b => /^\s*(carica|pubblica)\s*$/i.test(b.innerText || ''))
      || document.querySelector('[data-testid="upload-item-submit-button"]');
    if (!mancano.length && bottone) {
      let annullato = false;
      for (let t = 5; t > 0 && !annullato; t--) {
        mostra('Tutto compilato: pubblico tra ' + t + ' secondi. <button id="rlstop" style="margin-left:6px;background:#c0392b;color:#fff;border:0;border-radius:8px;padding:2px 10px;cursor:pointer">Annulla</button>');
        pannello.querySelector('#rlstop').onclick = () => { annullato = true; };
        await pausa(1000);
      }
      if (!annullato) { bottone.click(); mostra('Annuncio inviato a Vinted. Controlla che sia online.'); return; }
      mostra('Pubblicazione annullata: controlla e premi tu "Carica".'); return;
    }
    if (mancano.length) fatti.push('<br>Non pubblico da sola perché manca: ' + mancano.join(', '));
    mostra(fatti.length ? 'Fatto: ' + fatti.join(', ') + '.' : 'Non ho trovato i campi: Vinted potrebbe aver cambiato la pagina. Usa i pulsanti Copia.');
    // Descrizione e titolo anche nel pannello, nel caso un campo non si sia compilato
    if (!fatti.includes('titolo')) pannello.insertAdjacentHTML('beforeend', riga('Titolo', dati.titolo));
    if (!fatti.includes('descrizione')) pannello.insertAdjacentHTML('beforeend', riga('Descrizione', dati.descrizione));
    if (!fatti.includes('prezzo')) pannello.insertAdjacentHTML('beforeend', riga('Prezzo', dati.prezzo));
    pannello.querySelectorAll('[data-c]').forEach(b => b.onclick = () => navigator.clipboard.writeText(decodeURIComponent(b.dataset.c)).then(() => { b.textContent = 'Copiato'; }));
  };
  prova();
})();
