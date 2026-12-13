  // ---------- design: texto rico, foco, fonte, cores dos bancos ----------
  const lbl = (lg, sm) => [el('span', { class: 'lbl-lg', text: lg }), el('span', { class: 'lbl-sm', text: sm })];
  const corBanco = (id) => `var(--bank-${Math.max(0, banco(id)?.gerado ? S.gerados.findIndex((b) => b.id === id) : S.bancos.findIndex((b) => b.id === id)) % 5})`;
  const bdot = (id) => el('i', { class: 'bdot', style: `background:${corBanco(id)}`, 'aria-hidden': 'true' });
  function rich(text) {
    const box = el('div', { class: 'rich' });
    let ul = null;
    const comRotulo = (t) => {
      const m = t.match(/^([^.:;!?]{2,48}):\s+(.*)$/s);
      if (m && !/^https?$/i.test(m[1])) return [el('b', { text: m[1] + ':' }), ' ' + m[2]];
      return [t];
    };
    const partir = (t) => {
      if (t.length <= 520) return [t];
      const frases = t.match(/[^.!?]+(?:[.!?]+["”)]?|$)\s*/g) || [t];
      const out = []; let cur = '';
      for (const f of frases) { if (cur && (cur + f).length > 340) { out.push(cur.trim()); cur = ''; } cur += f; }
      if (cur.trim()) out.push(cur.trim());
      return out;
    };
    for (const raw of String(text || '').split('\n')) {
      const t = raw.trim(); if (!t) continue;
      if (/^[•\-–]\s*/.test(t) && t.length > 2) { if (!ul) { ul = el('ul'); box.append(ul); } ul.append(el('li', {}, comRotulo(t.replace(/^[•\-–]\s*/, '')))); continue; }
      ul = null;
      partir(t).forEach((pt, i) => box.append(el('p', {}, i === 0 ? comRotulo(pt) : [pt])));
    }
    return box;
  }
  const LFS = 'questr-fs', LFO = 'questr-foco';
  try { S.fs = parseFloat(localStorage.getItem(LFS)) || 1; } catch { S.fs = 1; }
  try { S.foco = localStorage.getItem(LFO) === '1'; } catch { S.foco = false; }
  const aplicarFs = () => document.documentElement.style.setProperty('--fs', String(S.fs));
  aplicarFs();
  function mudarFs(d) { S.fs = Math.round(Math.min(1.4, Math.max(0.85, S.fs + d)) * 100) / 100; aplicarFs(); try { localStorage.setItem(LFS, String(S.fs)); } catch {} }
  function alternarFoco() { S.foco = !S.foco; try { localStorage.setItem(LFO, S.foco ? '1' : '0'); } catch {} estadoCorpo(); const b = document.querySelectorAll('.foco-btn'); b.forEach((x) => x.setAttribute('aria-pressed', String(S.foco))); window.scrollTo({ top: 0 }); }
  function estadoCorpo() {
    const resolvendo = S.view === 'quiz' || (S.view === 'simulados' && SIM.modo === 'prova' && !!SIM.atual);
    document.body.classList.toggle('has-dock', resolvendo);
    document.body.classList.toggle('foco', !!S.foco && resolvendo);
  }
  const ICON_FOCO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  function ferramentas() {
    const foco = el('button', { class: 'iconbtn foco-btn', 'aria-pressed': String(!!S.foco), title: 'Modo foco (F). Esc sai.', 'aria-label': 'Modo foco', onclick: alternarFoco });
    foco.innerHTML = ICON_FOCO;
    return el('div', { class: 'tools' },
      el('button', { class: 'iconbtn', title: 'Diminuir texto', 'aria-label': 'Diminuir texto', onclick: () => mudarFs(-0.1), text: 'A−' }),
      el('button', { class: 'iconbtn', title: 'Aumentar texto', 'aria-label': 'Aumentar texto', onclick: () => mudarFs(0.1), text: 'A+' }),
      HL.botoes(), foco);
  }
  function faixaTemas(b) {
    const dados = b.temas.map((t) => { const qs = b.questoes.filter((q) => temaDe(q) === t); let f = 0, c = 0; for (const q of qs) { const r = getResp(b.id, q.n); if (r) { f++; if (r.acertou) c++; } } return { t, n: qs.length, f, c, p: pct(c, f) }; });
    const com = dados.filter((d) => d.f >= 3).sort((a, z) => a.p - z.p);
    const strip = el('div', { class: 'strip', role: 'img', 'aria-label': 'Acerto por tema: ' + dados.map((d) => `${d.t} ${d.f ? d.p + '%' : 'sem respostas'}`).join('; ') },
      dados.map((d) => el('span', { class: d.f ? lvl(d.p) : '', style: `flex:${d.n}`, title: `${d.t}: ${d.f ? d.p + '% de acerto' : 'sem respostas'} (${d.f}/${d.n})`, onclick: () => toast(`${d.t}: ${d.f ? d.p + '% de acerto, ' + d.f + ' de ' + d.n + ' respondidas' : 'nenhuma respondida ainda'}`) })));
    const cap = com.length ? el('div', { class: 'strip-cap' }, el('span', {}, 'Mais fraco: ', el('b', { text: `${com[0].t} (${com[0].p}%)` })), com.length > 1 ? el('span', {}, 'Mais forte: ', el('b', { text: `${com[com.length - 1].t} (${com[com.length - 1].p}%)` })) : null)
      : el('div', { class: 'strip-cap' }, el('span', { text: `${b.temas.length} temas. Responda 3 questões de um tema para ver o acerto.` }));
    const leg = el('div', { class: 'strip-leg' }, el('span', {}, el('i', { style: 'background:var(--ok)' }), '≥70%'), el('span', {}, el('i', { style: 'background:var(--pearl)' }), '50–69%'), el('span', {}, el('i', { style: 'background:var(--bad)' }), '<50%'), el('span', {}, el('i', { style: 'background:var(--surface-2);border:1px solid var(--line)' }), 'sem respostas'));
    return el('div', { style: 'display:grid;gap:8px' }, el('span', { class: 'eyebrow', text: 'Acerto por tema · um bloco por tema' }), strip, cap, leg);
  }
