  // ---------- contador do dia + marcas de 50 e 100 questões (v35) ----------
  // cada marca avisa uma vez por dia; o registro fica no próprio doc `dias/<dia>` (campo marcos), então vale em todos os aparelhos
  const MARCOS = [50, 100];
  let diaBtnDia = null;
  function feitasHoje() { return S.dias.get(hoje())?.feitas || 0; }
  function atualizarDiaBtn(pulsa) {
    const bt = $('#dia-btn'); if (!bt) return;
    diaBtnDia = hoje();
    const n = feitasHoje(); const alvo = n < 50 ? 50 : 100; const base = n < 50 ? 0 : 50;
    const frac = n >= 100 ? 1 : (n - base) / (alvo - base);
    const C = 2 * Math.PI * 9;
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    r.setAttribute('viewBox', '0 0 22 22'); r.setAttribute('class', 'dia-r'); r.setAttribute('aria-hidden', 'true');
    r.innerHTML = `<circle class="tr" cx="11" cy="11" r="9"/><circle class="pg" cx="11" cy="11" r="9" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(2)}"/>`;
    bt.replaceChildren(r, el('b', { text: String(n) }), el('span', { class: 'dia-t', text: 'hoje' }));
    bt.classList.toggle('m50', n >= 50 && n < 100); bt.classList.toggle('m100', n >= 100);
    const t = n >= 100 ? `${n} questões hoje. Marcas de 50 e 100 batidas.` : `${n} ${n === 1 ? 'questão respondida' : 'questões respondidas'} hoje. ${alvo - n === 1 ? "Falta" : "Faltam"} ${alvo - n} para a marca de ${alvo}. Zera à meia-noite.`;
    bt.title = t; bt.setAttribute('aria-label', t);
    if (pulsa) { bt.classList.remove('pulsa'); void bt.offsetWidth; bt.classList.add('pulsa'); }
  }
  // virada do dia: o contador volta a zero à meia-noite do aparelho, mesmo com a página aberta
  setInterval(() => { if (diaBtnDia && diaBtnDia !== hoje()) { atualizarDiaBtn(); atualizarChama(); } }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && diaBtnDia && diaBtnDia !== hoje()) { atualizarDiaBtn(); atualizarChama(); } });
  // aviso a cada 15 questões do dia (v36): cartão leve logo abaixo do contador, some sozinho
  function aviso15(x) {
    document.querySelector('.av15')?.remove();
    const n = x.feitas; const ult = (GM.log || []).slice(-15); const ac = ult.filter((e) => e.acertou).length;
    const prox = n < 50 ? `faltam ${50 - n} para as 50` : n < 100 ? `faltam ${100 - n} para as 100` : 'marcas de 50 e 100 já batidas';
    const meta = metaHoje(); const metaTxt = n < meta ? ` · meta: ${n}/${meta}` : '';
    const c = el('div', { class: 'av15', role: 'status', title: 'Toque para fechar' },
      el('b', { text: `✓ Mais 15 questões: ${n} hoje` }),
      el('span', { text: (ult.length === 15 ? `${ac} de 15 certas neste bloco · ` : '') + prox + metaTxt }));
    const sair = () => { c.classList.add('sai'); setTimeout(() => c.remove(), 220); };
    c.addEventListener('click', sair);
    const r = $('#dia-btn')?.getBoundingClientRect(); if (r && r.bottom > 0) { c.style.top = Math.round(r.bottom + 8) + 'px'; c.style.right = Math.max(12, Math.round(innerWidth - r.right)) + 'px'; }
    document.body.append(c); setTimeout(sair, 5000);
    atualizarDiaBtn(true);
  }
  function confete() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cores = ['var(--accent)', 'var(--flame)', 'var(--flame-2)', 'var(--ok)', 'var(--pearl)'];
    const c = el('div', { class: 'marco-conf', 'aria-hidden': 'true' });
    for (let i = 0; i < 70; i++) { const p = document.createElement('i'); p.style.cssText = `left:${Math.random() * 100}%;background:${cores[i % cores.length]};animation-delay:${(Math.random() * .6).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.4).toFixed(2)}s;transform:rotate(${Math.round(Math.random() * 180)}deg)`; c.append(p); }
    document.body.append(c); setTimeout(() => c.remove(), 3800);
  }
  function marcoDia(x, m, meta) {
    document.querySelector('.tour-bg')?.remove();
    const seq = sequencia(); const nv = nivelDe(xpTotal());
    const fechar = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') fechar(); };
    const metaTxt = x.feitas >= meta ? (x.feitas - 1 < meta ? ` E a meta do dia (${meta}) está cumprida.` : '') : ` A meta acumulada de hoje é ${meta}: faltam ${meta - x.feitas}.`;
    const caixa = el('div', { class: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'marco-t' },
      el('span', { class: 'eyebrow', text: m === 100 ? 'Marca do dia · Plantão de 24 horas' : 'Marca do dia · Plantão de 12 horas' }),
      el('div', { class: 'marco-n' + (m === 100 ? ' m100' : ''), text: String(m) }),
      el('h2', { id: 'marco-t', text: m === 100 ? 'Cem questões hoje. Dia de residente de verdade.' : 'Cinquenta questões hoje. Metade do caminho para as 100.' }),
      el('p', { text: `${x.certas} acertos (${pct(x.certas, x.feitas)}%)${seq >= 2 ? ` · chama de ${seq} dias` : ''} · ${nv.nome}.${metaTxt}` }),
      el('div', { class: 'marco-ck' }, el('span', { class: x.feitas >= 50 ? 'ok' : '', text: (x.feitas >= 50 ? '✓ ' : '') + '50 questões' }), el('span', { class: x.feitas >= 100 ? 'ok' : '', text: (x.feitas >= 100 ? '✓ ' : '') + '100 questões' })),
      el('div', { class: 'tnav' }, el('span', { style: 'flex:1' }),
        el('button', { class: 'btn', onclick: () => { fechar(); go('inicio'); }, text: 'Encerrar por hoje' }),
        el('button', { class: 'btn primary', id: 'marco-ok', onclick: fechar, text: m === 100 ? 'Continuar' : 'Rumo às 100' })));
    const bg = el('div', { class: 'tour-bg', onclick: (e) => { if (e.target === bg) fechar(); } }, caixa);
    document.body.append(bg); document.addEventListener('keydown', esc); $('#marco-ok').focus(); confete();
  }
  function metaCumprida(x, meta) {
    document.querySelector('.tour-bg')?.remove();
    const seq = sequencia();
    const fechar = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') fechar(); };
    const caixa = el('div', { class: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'meta-t' },
      el('div', { class: 'ilus' }, ilus('alvo', 'tilus')),
      el('span', { class: 'eyebrow', text: 'Objetivo do dia concluído' }),
      el('h2', { id: 'meta-t', text: `Você fez as ${meta} questões de hoje.` }),
      el('p', { text: `${x.certas} acertos (${pct(x.certas, x.feitas)}%)${seq >= 2 ? `, ${seq} dias seguidos` : ''}. Pode encerrar por hoje ou continuar estudando.` }),
      el('div', { class: 'tnav' }, el('span', { style: 'flex:1' }),
        el('button', { class: 'btn', onclick: fechar, text: 'Continuar estudando' }),
        el('button', { class: 'btn primary', id: 'meta-ok', onclick: () => { fechar(); go('inicio'); }, text: 'Concluir o dia' })));
    const bg = el('div', { class: 'tour-bg', onclick: (e) => { if (e.target === bg) fechar(); } }, caixa);
    document.body.append(bg); document.addEventListener('keydown', esc); $('#meta-ok').focus();
  }
