  // ---------- marca-texto: destaques coloridos no enunciado, alternativas e comentários ----------
  // cada destaque é {z: zona, s: início, e: fim, c: cor}, com posições no texto da zona (data-hl) dentro da questão (data-hlq)
  const HL_CORES = [['amarelo', 'Amarelo'], ['verde', 'Verde'], ['azul', 'Azul'], ['rosa', 'Rosa'], ['laranja', 'Laranja']];
  const LHL = 'questr-destaques', LHLC = 'questr-marca';
  const ICON_MARCA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>';
  const ICON_APAGAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 21"/><path d="M22 21H7M5 11l9 9"/></svg>';
  S.hl = new Map();
  const HL = { modo: false, borracha: false, cor: 'amarelo', pop: null, menu: null, timer: null, ponteiro: 'mouse', info: null };
  try { const c = JSON.parse(localStorage.getItem(LHLC) || '{}'); if (HL_CORES.some(([k]) => k === c.cor)) HL.cor = c.cor; HL.modo = !!c.modo; } catch {}
  const hz = (node, z) => { node.dataset.hl = z; return node; };
  const nomeCor = (c) => (HL_CORES.find(([k]) => k === c) || [, c])[1].toLowerCase();
  // alternativa como div (botões não deixam selecionar o texto para destacar)
  function altEl(a, ...kids) {
    const { disabled, onclick, ...at } = a;
    const n = el('div', { ...at, tabindex: disabled ? null : '0', 'aria-disabled': disabled ? 'true' : null }, ...kids);
    if (!disabled && onclick) {
      n.addEventListener('click', (e) => { if (HL.bloqueiaClique(n, e)) return; onclick(e); });
      n.addEventListener('keydown', (e) => { if (e.key === ' ' && e.target === n) { e.preventDefault(); onclick(e); } });
    }
    return n;
  }
  Object.assign(HL, {
    itens: (k) => { const a = S.hl.get(k)?.itens || []; const rv = revAtiva(); return rv ? a.filter((it) => it.rv === rv) : a; },
    salvarPrefs() { try { localStorage.setItem(LHLC, JSON.stringify({ cor: HL.cor, modo: HL.modo })); } catch {} },
    estado() {
      document.body.classList.toggle('hl-on', HL.modo);
      document.body.classList.toggle('hl-er', HL.borracha);
      document.querySelectorAll('.hl-er-btn').forEach((b) => b.setAttribute('aria-pressed', String(HL.borracha)));
      document.body.style.setProperty('--hl-sel', `var(--hl-${HL.cor})`);
      document.querySelectorAll('.hl-btn').forEach((b) => { b.setAttribute('aria-pressed', String(HL.modo)); b.className = 'iconbtn hl-btn hl-' + HL.cor; });
    },
    alternar(v = !HL.modo) {
      HL.modo = v; if (v) HL.borracha = false; HL.salvarPrefs(); HL.estado(); HL.fecharMenu();
      toast(v ? `Marca-texto ${nomeCor(HL.cor)} ligado. Selecione um trecho para destacar.` : 'Marca-texto desligado.');
    },
    alternarBorracha(v = !HL.borracha) {
      HL.borracha = v; if (v) HL.modo = false; HL.salvarPrefs(); HL.estado(); HL.fecharMenu(); HL.fecharPop();
      toast(v ? 'Borracha ligada. Toque num destaque (ou selecione um trecho) para desmarcar.' : 'Borracha desligada.');
    },
    ocupado() { const s = getSelection(); return !!HL.pop || !!(s && !s.isCollapsed && s.anchorNode && s.anchorNode.parentElement?.closest?.('[data-hlq]')); },
    soltar() { if (S.pendente && !HL.ocupado() && !document.activeElement?.classList?.contains('nota-in')) { S.pendente = false; setTimeout(() => safeRender(), 200); } },
    bloqueiaClique(n, e) {
      const s = getSelection();
      if (s && !s.isCollapsed && s.rangeCount && s.getRangeAt(0).intersectsNode(n)) return true; // arrastou para selecionar texto
      return (HL.modo || HL.borracha) && !!e.target.closest('mark.hl');
    },
    limpar(zone) { zone.querySelectorAll('mark.hl').forEach((m) => m.replaceWith(...m.childNodes)); zone.normalize(); },
    envolver(zone, it, i) {
      const tw = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT); const nodes = []; let pos = 0, t;
      while ((t = tw.nextNode())) { nodes.push([t, pos]); pos += t.length; }
      for (const [node, p0] of nodes) {
        const a = Math.max(it.s, p0), z = Math.min(it.e, p0 + node.length);
        if (a >= z) continue;
        let alvo = node;
        if (a > p0) alvo = alvo.splitText(a - p0);
        if (z - a < alvo.length) alvo.splitText(z - a);
        if (!alvo.textContent.trim()) continue;
        const m = el('mark', { class: 'hl hl-' + it.c, 'data-i': String(i) });
        alvo.replaceWith(m); m.append(alvo);
      }
    },
    pintar(root = document) {
      const qs = [...root.querySelectorAll('[data-hlq]')]; if (root.matches?.('[data-hlq]')) qs.unshift(root);
      for (const q of qs) {
        const itens = HL.itens(q.dataset.hlq);
        for (const zone of q.querySelectorAll('[data-hl]')) {
          if (zone.closest('[data-hlq]') !== q) continue;
          if (zone.querySelector('mark.hl')) HL.limpar(zone);
          itens.forEach((it, i) => { if (it.z === zone.dataset.hl) HL.envolver(zone, it, i); });
        }
      }
    },
    repintar() { if (HL.ocupado()) { S.pendente = true; return; } HL.pintar(document); },
    posicao(zone, node, off) { const r = document.createRange(); r.setStart(zone, 0); r.setEnd(node, off); return r.toString().length; },
    selecao() {
      const s = getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null;
      const range = s.getRangeAt(0); let c = range.commonAncestorContainer; if (c.nodeType !== 1) c = c.parentElement;
      const q = c?.closest?.('[data-hlq]') || [...document.querySelectorAll('[data-hlq]')].find((x) => x.contains(range.startContainer));
      if (!q) return null;
      const partes = [];
      for (const zone of q.querySelectorAll('[data-hl]')) {
        if (zone.closest('[data-hlq]') !== q || !range.intersectsNode(zone)) continue;
        const total = zone.textContent.length;
        const s0 = zone.contains(range.startContainer) ? HL.posicao(zone, range.startContainer, range.startOffset) : 0;
        const e0 = zone.contains(range.endContainer) ? HL.posicao(zone, range.endContainer, range.endOffset) : total;
        if (e0 > s0 && zone.textContent.slice(s0, e0).trim()) partes.push({ z: zone.dataset.hl, s: s0, e: e0 });
      }
      if (!partes.length) return null;
      return { q, k: q.dataset.hlq, partes, rect: range.getBoundingClientRect() };
    },
    aplicar(itens, p, cor) {
      const out = [];
      for (const it of itens) {
        if (it.z !== p.z || it.e <= p.s || it.s >= p.e) { out.push(it); continue; }
        if (it.s < p.s) out.push({ ...it, e: p.s });
        if (it.e > p.e) out.push({ ...it, s: p.e });
      }
      if (cor) out.push({ z: p.z, s: p.s, e: p.e, c: cor, ...(revAtiva() ? { rv: revAtiva() } : {}) });
      out.sort((a, b) => a.z.localeCompare(b.z) || a.s - b.s);
      const m = [];
      for (const it of out) { const u = m[m.length - 1]; if (u && u.z === it.z && u.c === it.c && it.s <= u.e) u.e = Math.max(u.e, it.e); else m.push({ ...it }); }
      return m;
    },
    async gravar(k, itens) {
      { const rv = revAtiva(); if (rv) itens = [...(S.hl.get(k)?.itens || []).filter((it) => it.rv !== rv), ...itens.map((it) => ({ ...it, rv }))]; } // revisão: preserva os destaques antigos, só escondidos
      const i = k.lastIndexOf('__'); const rec = { banco: k.slice(0, i), n: Number(k.slice(i + 2)), itens, em: new Date().toISOString() };
      if (itens.length) S.hl.set(k, rec); else S.hl.delete(k);
      if (S.db) {
        try { if (itens.length) await S.db.doc('destaques/' + k).set(rec); else await S.db.doc('destaques/' + k).delete(); }
        catch { toast('Não consegui salvar o destaque. Tente de novo.'); }
      } else saveLocalMap(LHL, S.hl);
    },
    marcar(info, cor) {
      let itens = HL.itens(info.k);
      for (const p of info.partes) itens = HL.aplicar(itens, p, cor);
      try { getSelection().removeAllRanges(); } catch {}
      HL.fecharPop();
      HL.gravar(info.k, itens);
      document.querySelectorAll('[data-hlq]').forEach((q) => { if (q.dataset.hlq === info.k) HL.pintar(q); });
      HL.soltar();
    },
    trocar(k, i, cor) {
      const itens = HL.itens(k).map((x) => ({ ...x })); const it = itens[i]; if (!it) return;
      let novos = itens.filter((_, j) => j !== i);
      if (cor) novos = HL.aplicar(novos, it, cor);
      HL.fecharPop(); HL.gravar(k, novos);
      document.querySelectorAll('[data-hlq]').forEach((q) => { if (q.dataset.hlq === k) HL.pintar(q); });
      HL.soltar();
    },
    posicionar(box, rect) {
      const w = box.offsetWidth, h = box.offsetHeight, vw = innerWidth, vh = innerHeight;
      let top = rect.bottom + 10; if (top + h > vh - 12) top = Math.max(12, rect.top - h - 10);
      const left = Math.min(vw - w - 12, Math.max(12, rect.left + rect.width / 2 - w / 2));
      box.style.top = top + 'px'; box.style.left = left + 'px';
    },
    abrirPop(rect, kids) {
      HL.fecharPop();
      const box = el('div', { class: 'hl-pop', role: 'toolbar', 'aria-label': 'Marca-texto' }, kids.flat(Infinity));
      box.addEventListener('pointerdown', (e) => { HL.toquePop = Date.now(); if (e.pointerType === 'mouse') e.preventDefault(); });
      document.body.append(box); HL.pop = box; HL.posicionar(box, rect);
    },
    fecharPop() { if (HL.pop) { HL.pop.remove(); HL.pop = null; HL.info = null; } },
    swatches(atual, onPick, rotulo) {
      return HL_CORES.map(([c, nome]) => el('button', { class: 'hl-sw hl-' + c, 'aria-pressed': atual ? String(atual === c) : null, title: nome, 'aria-label': rotulo + ' ' + nome.toLowerCase(), onclick: () => onPick(c) }));
    },
    popSelecao(info) {
      HL.info = info;
      const temMarca = info.partes.some((p) => HL.itens(info.k).some((it) => it.z === p.z && it.s < p.e && it.e > p.s));
      const apagar = el('button', { class: 'hl-x hl-des', title: 'Desmarcar o trecho selecionado', onclick: () => HL.marcar(info, null) }); apagar.innerHTML = ICON_APAGAR; apagar.append('Desmarcar');
      HL.abrirPop(info.rect, [HL.swatches(null, (c) => { HL.cor = c; HL.salvarPrefs(); HL.estado(); HL.marcar(info, c); }, 'Destacar em'), temMarca ? [el('span', { class: 'sep' }), apagar] : null]);
    },
    popMarca(m) {
      const q = m.closest('[data-hlq]'); if (!q) return;
      const k = q.dataset.hlq, i = Number(m.dataset.i), it = HL.itens(k)[i]; if (!it) return;
      const rem = el('button', { class: 'hl-x hl-des', title: 'Desmarcar este destaque', onclick: () => HL.trocar(k, i, null) }); rem.innerHTML = ICON_APAGAR; rem.append('Desmarcar');
      HL.abrirPop(m.getBoundingClientRect(), [HL.swatches(it.c, (c) => HL.trocar(k, i, c), 'Trocar para'), el('span', { class: 'sep' }), rem]);
    },
    checar() {
      const info = HL.selecao();
      if (!info && Date.now() - (HL.toquePop || 0) < 800) return;
      if (!info) { if (HL.pop && HL.info) HL.fecharPop(); HL.soltar(); return; }
      if (HL.borracha) HL.marcar(info, null); else if (HL.modo) HL.marcar(info, HL.cor); else HL.popSelecao(info);
    },
    botoes() {
      const b = el('button', { class: 'iconbtn hl-btn hl-' + HL.cor, 'aria-pressed': String(HL.modo), title: 'Marca-texto (H): toque para ligar ou desligar', 'aria-label': 'Marca-texto', onclick: () => HL.alternar() });
      b.innerHTML = ICON_MARCA; b.append(el('i', { class: 'hl-bar', 'aria-hidden': 'true' }));
      const c = el('button', { class: 'iconbtn hl-cor', title: 'Cor do marca-texto', 'aria-label': 'Escolher cor do marca-texto', 'aria-haspopup': 'true', onclick: (e) => HL.abrirMenu(e.currentTarget) },
        el('span', { class: 'hl-sw hl-' + HL.cor, style: 'width:16px;height:16px;display:block;border:0', 'aria-hidden': 'true' }));
      const er = el('button', { class: 'iconbtn hl-er-btn', 'aria-pressed': String(HL.borracha), title: 'Borracha: desmarcar destaques', 'aria-label': 'Borracha: desmarcar destaques', onclick: () => HL.alternarBorracha() });
      er.innerHTML = ICON_APAGAR;
      return el('span', { class: 'hl-tool' }, b, c, er);
    },
    abrirMenu(btn) {
      if (HL.menu) { HL.fecharMenu(); return; }
      const q = btn.closest('.sheet, #sheet, .quiz')?.querySelector('[data-hlq]') || document.querySelector('[data-hlq]');
      const k = q?.dataset.hlq; const n = k ? HL.itens(k).length : 0;
      const box = el('div', { class: 'hl-menu', role: 'dialog', 'aria-label': 'Marca-texto' },
        el('span', { class: 'eyebrow', text: 'Cor do marca-texto' }),
        el('div', { class: 'cores' }, HL.swatches(HL.cor, (c) => { HL.cor = c; HL.modo = true; HL.salvarPrefs(); HL.estado(); HL.fecharMenu(); toast(`Marca-texto ${nomeCor(c)} ligado. Selecione um trecho para destacar.`); }, 'Usar')),
        el('p', { text: 'Com o marca-texto ligado, selecionar um trecho já destaca na cor escolhida. Desligado, aparece um menu de cores ao selecionar. Para desmarcar: toque num destaque e escolha Desmarcar, ou ligue a borracha e toque nos destaques. Vale para enunciado, alternativas e comentários, e fica salvo na questão.' }),
        el('div', { class: 'linha' },
          el('button', { class: 'btn sm', onclick: () => HL.alternar(), text: HL.modo ? 'Desligar' : 'Ligar' }),
          n ? el('button', { class: 'btn sm', onclick: () => { HL.fecharMenu(); HL.gravar(k, []); document.querySelectorAll('[data-hlq]').forEach((x) => { if (x.dataset.hlq === k) HL.pintar(x); }); toast('Destaques da questão apagados.'); }, text: `Limpar destaques da questão (${n})` }) : null));
      document.body.append(box); HL.menu = box;
      HL.posicionar(box, btn.getBoundingClientRect());
      setTimeout(() => box.querySelector('.hl-sw')?.focus(), 0);
    },
    fecharMenu() { if (HL.menu) { HL.menu.remove(); HL.menu = null; } },
  });
  document.addEventListener('pointerdown', (e) => {
    HL.ponteiro = e.pointerType || 'mouse';
    if (HL.pop && !HL.pop.contains(e.target)) { const p = HL.pop; setTimeout(() => { if (HL.pop === p && !HL.selecao()) { HL.fecharPop(); HL.soltar(); } }, 0); }
    if (HL.menu && !HL.menu.contains(e.target) && !e.target.closest('.hl-cor')) HL.fecharMenu();
  }, true);
  document.addEventListener('mouseup', () => { if (HL.ponteiro === 'mouse') setTimeout(() => HL.checar(), 0); });
  document.addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Shift') HL.checar(); });
  document.addEventListener('selectionchange', () => {
    clearTimeout(HL.timer);
    if (HL.ponteiro === 'mouse') { const s = getSelection(); if (s?.isCollapsed && HL.pop && HL.info) { HL.fecharPop(); HL.soltar(); } return; }
    HL.timer = setTimeout(() => HL.checar(), HL.modo ? 700 : 350);
  });
  document.addEventListener('click', (e) => {
    const m = e.target.closest?.('mark.hl'); if (!m || !m.isConnected) return;
    const s = getSelection(); if (s && !s.isCollapsed) return;
    if (HL.borracha) { const q = m.closest('[data-hlq]'); if (q) HL.trocar(q.dataset.hlq, Number(m.dataset.i), null); return; }
    if (!HL.modo && m.closest('.alt:not([aria-disabled="true"])')) return; // tocar na alternativa continua marcando a resposta
    HL.popMarca(m);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (HL.menu) { HL.fecharMenu(); e.stopImmediatePropagation(); } else if (HL.pop) { HL.fecharPop(); HL.soltar(); e.stopImmediatePropagation(); } } }, true);
  addEventListener('scroll', () => { if (HL.pop && HL.info) { const s = getSelection(); if (s?.rangeCount && !s.isCollapsed) HL.posicionar(HL.pop, s.getRangeAt(0).getBoundingClientRect()); } else if (HL.pop) HL.fecharPop(); if (HL.menu) HL.fecharMenu(); }, { passive: true });
  if (document.body) HL.estado(); else addEventListener('DOMContentLoaded', () => HL.estado());
  const LD = 'questr-dias', LN = 'questr-notas', LC = 'questr-cfg';
  const loadEstudoLocal = () => {
    try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(LD) || '{}'))) S.dias.set(k, v); } catch {}
    try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(LN) || '{}'))) S.notas.set(k, v); } catch {}
    try { Object.assign(S.cfgG, JSON.parse(localStorage.getItem(LC) || '{}')); } catch {}
    try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(LHL) || '{}'))) S.hl.set(k, v); } catch {}
  };
  const saveLocalMap = (k, m) => { try { localStorage.setItem(k, JSON.stringify(Object.fromEntries(m))); } catch {} };
  async function contarDia(b, acertou, conf) {
    const d = hoje();
    const x = JSON.parse(JSON.stringify(S.dias.get(d) || { dia: d, feitas: 0, certas: 0, conf: {}, porBanco: {} }));
    x.conf = x.conf || {}; x.porBanco = x.porBanco || {};
    x.feitas++; if (acertou) x.certas++; x.meta = S.cfgG.metaDiaria || 20;
    if (conf) { const c = x.conf[conf] || (x.conf[conf] = { f: 0, c: 0 }); c.f++; if (acertou) c.c++; }
    const pb = x.porBanco[b] || (x.porBanco[b] = { f: 0, c: 0 }); pb.f++; if (acertou) pb.c++;
    // v44: questões do Quiz de PDF também contam nas realizadas do dia (pedido do Miguel em 2026-11-29)
    S.dias.set(d, x);
    const meta = metaHoje();
    const marco = MARCOS.find((m) => x.feitas >= m && !x.marcos?.[m]);
    if (marco) { x.marcos = { ...(x.marcos || {}), [marco]: true }; setTimeout(() => marcoDia(x, marco, meta), 900); }
    else if (x.feitas === meta) setTimeout(() => metaCumprida(x, meta), 900);
    else if (x.feitas === 1) { const sq = sequencia(); setTimeout(() => toast(sq >= 2 ? `Chama acesa: ${sq} dias seguidos.` : 'Chama acesa. Volte amanhã para começar a sequência.'), 700); }
    else if (x.feitas % 15 === 0) setTimeout(() => aviso15(x), 500);
    if (x.feitas % 10 === 0) setTimeout(() => { try { gmBloco(x); } catch (e) { console.warn(e); } }, x.feitas === meta || marco ? 2200 : 650);
    atualizarChama(); atualizarDiaBtn(marco);
    if (S.db) { try { await S.db.doc('dias/' + d).set(x); } catch (e) { registrarErro('salvar dias', e, true); } } else saveLocalMap(LD, S.dias);
  }
  function sequencia() {
    let d = hoje(); if (!(S.dias.get(d)?.feitas > 0)) d = addDias(d, -1);
    let n = 0; while (S.dias.get(d)?.feitas > 0) { n++; d = addDias(d, -1); }
    return n;
  }
  async function salvarMeta(v) {
    S.cfgG.metaDiaria = v;
    if (S.db) { try { await S.db.doc('config/geral').set({ ...S.cfgG }); } catch (e) { registrarErro('salvar config', e, true); } } else { try { localStorage.setItem(LC, JSON.stringify(S.cfgG)); } catch {} }
  }

  // caderno de erros
  async function salvarNota(bId, q, texto) {
    const k = key(bId, q.n);
    if (!texto) { S.notas.delete(k); if (S.db) { try { await S.db.doc('notas/' + k).delete(); } catch (e) { registrarErro('apagar notas', e, false); } } else saveLocalMap(LN, S.notas); return; }
    const rec = { banco: bId, n: q.n, tema: temaDe(q), subtema: subDe(q), texto, em: new Date().toISOString() };
    S.notas.set(k, rec);
    if (S.db) { try { await S.db.doc('notas/' + k).set(rec); } catch { toast('Não consegui salvar a anotação. Tente de novo.'); } } else saveLocalMap(LN, S.notas);
  }
  function notaEditor(bId, q, aberta) {
    const k = key(bId, q.n); const atual = S.notas.get(k)?.texto || '';
    const ta = el('textarea', { class: 'nota-in', id: 'nota-' + k, rows: '3', placeholder: 'Por que você errou ou ficou em dúvida? Escreva a regra que quer lembrar na prova.' });
    ta.value = atual;
    const st = el('span', { class: 'nota-st', text: atual ? 'Salvo no caderno' : '' });
    let t;
    const salvar = async () => { const txt = ta.value.trim(); if (txt === (S.notas.get(k)?.texto || '')) return; await salvarNota(bId, q, txt); st.textContent = txt ? 'Salvo no caderno' : 'Anotação removida'; };
    ta.addEventListener('input', () => { st.textContent = 'Salvando ao parar de digitar…'; clearTimeout(t); t = setTimeout(salvar, 1200); });
    ta.addEventListener('blur', () => { clearTimeout(t); salvar().then(() => { if (S.pendente) { S.pendente = false; setTimeout(() => renderAll(), 300); } }); });
    const box = el('details', { class: 'block nota', open: aberta || !!atual }, el('summary', {}, el('span', { text: 'Caderno de erros' }), el('span', { class: 'nota-st2', text: atual ? '1 anotação' : 'Anotar' })), ta, st);
    return box;
  }
  // v64: várias leituras do banco chegam juntas na abertura; em vez de redesenhar a cada uma, redesenha uma vez por quadro
  let renderAgendado = 0;
  const ocupadoDigitando = () => document.activeElement?.classList?.contains('nota-in') || HL.ocupado();
  function safeRender() {
    if (ocupadoDigitando()) { S.pendente = true; return; }
    if (renderAgendado) return;
    renderAgendado = requestAnimationFrame(() => {
      renderAgendado = 0;
      if (ocupadoDigitando()) { S.pendente = true; return; }
      renderAll();
    });
  }
