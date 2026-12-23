  // ---------- sessão do quiz ----------
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // intercala os temas de forma estável: cada tema se espalha por igual ao longo da lista,
  // então a ordem é sempre a mesma e "Continuar" retoma de onde parou
  function intercalar(b, ns) {
    const grupos = new Map();
    for (const n of ns) { const t = temaDe(b.porN.get(n)); (grupos.get(t) || grupos.set(t, []).get(t)).push(n); }
    const chaves = []; let ti = 0;
    for (const g of grupos.values()) { g.forEach((n, k) => chaves.push({ n, p: (k + 0.5) / g.length, ti })); ti++; }
    return chaves.sort((a, z) => a.p - z.p || a.ti - z.ti).map((x) => x.n);
  }
  const ordemMista = (b) => intercalar(b, b.questoes.map((q) => q.n));
  function montarLista(manterAtual = true) {
    const b = banco(); if (!b) return;
    S.concluida = false;
    const off = S.temasOff[b.id] || new Set();
    const atual = S.lista[S.idx];
    let l = S.escopo === 'fixa' ? (S.listaFixa || []).filter((n) => b.porN.has(n)) : b.questoes.filter((q) => !off.has(temaDe(q))).filter((q) => {
      const r = getResp(b.id, q.n);
      if (S.escopo === 'nao') return !r;
      if (S.escopo === 'erradas') return r && !r.acertou;
      if (S.escopo === 'revisao') { const sr = srsDe(r); return sr && sr.proxima <= hoje(); }
      return true;
    }).map((q) => q.n);
    if (S.escopo === 'fixa') { /* ordem do Ponto fraco: mais erradas primeiro */ }
    else if (S.ordem === 'aleatorio') shuffle(l);
    else if (S.ordem === 'misto') l = intercalar(b, l);
    // na revisão, as acumuladas de dias anteriores vêm primeiro (mais antigas antes)
    if (S.escopo === 'revisao') { const px = (n) => srsDe(getResp(b.id, n))?.proxima || ''; const h0 = hoje(); l = l.filter((n) => px(n) < h0).sort((x, y) => px(x).localeCompare(px(y))).concat(l.filter((n) => px(n) >= h0)); }
    S.lista = l;
    let i = manterAtual && atual != null ? l.indexOf(atual) : -1;
    if (i < 0) {
      if (S.escopo !== 'todas') i = 0;
      else if (S.ordem === 'ordem') i = Math.max(0, l.indexOf(S.idxPor[b.id] ?? -1));
      else if (S.ordem === 'misto') i = Math.max(0, l.findIndex((n) => !getResp(b.id, n)));
      else i = 0;
    }
    S.idx = Math.max(0, i);
    if (!manterAtual) { S.sessao = new Set(); S.listaRefazer = false; }
    S.marcada = null; S.refazer = l.length ? precisaRefazer(key(b.id, l[S.idx])) : S.escopo !== 'todas';
  }
  const TESOURA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/></svg>';
  function altComCorte(btn, L, cortada, alternar) {
    const c = el('button', { class: 'cut', 'aria-pressed': String(!!cortada), 'aria-label': (cortada ? 'Desfazer corte da alternativa ' : 'Cortar alternativa ') + L, title: cortada ? 'Desfazer corte (Shift + ' + L + ')' : 'Cortar alternativa (Shift + ' + L + ')', onclick: alternar });
    c.innerHTML = TESOURA;
    if (cortada) btn.classList.add('riscada');
    return el('div', { class: 'altw' }, btn, c);
  }
  S.cortes = new Map(); S.perms = new Map(); S.permsRev = new Set();
  const altsDe = (q, k) => S.perms.get(k) || LETRAS.filter((L) => q.alternativas[L]);
  function embaralharAlts(q) {
    const base = LETRAS.filter((L) => q.alternativas[L]);
    let p = base;
    for (let t = 0; t < 12; t++) { p = shuffle([...base]); if (p.indexOf(q.gabarito) !== base.indexOf(q.gabarito)) break; }
    return p;
  }
  // tecla (letra exibida) -> letra original da alternativa
  const letraOriginal = (D) => { const b = banco(); const n = S.lista[S.idx]; const q = b?.porN.get(n); if (!q) return D; return altsDe(q, key(b.id, n))[LETRAS.indexOf(D)]; };
  const cortesQ = () => { const k = key(S.bancoId, S.lista[S.idx]); return S.cortes.get(k) || S.cortes.set(k, new Set()).get(k); };
  function cortarQuiz(L) { const c = cortesQ(); c.has(L) ? c.delete(L) : c.add(L); if (c.has(L) && S.marcada === L) S.marcada = null; renderQuiz(); }
  function irPara(i) {
    if (i < 0 || i >= S.lista.length) return;
    S.idx = i; S.marcada = null; S.refazer = precisaRefazer(key(S.bancoId, S.lista[i])); S.concluida = false;
    S.idxPor[S.bancoId] = S.lista[i]; savePrefs();
    renderQuiz(); renderMapa();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function abrirQuestao(bancoId, n) {
    S.bancoId = bancoId; S.escopo = 'todas'; S.ordem = 'ordem';
    S.lista = []; montarLista(false);
    const i = S.lista.indexOf(n);
    if (i < 0) { S.temasOff[bancoId] = new Set(); montarLista(false); }
    // v94: questão retirada do Banco R1 por reporte ainda abre sozinha (Caderno → ver o reporte ou "Desfazer")
    if (S.lista.indexOf(n) < 0 && banco(bancoId)?.porN?.has(n)) { S.escopo = 'fixa'; S.listaFixa = [n]; montarLista(false); }
    S.idx = Math.max(0, S.lista.indexOf(n));
    go('quiz');
  }
  function iniciar(bancoId, escopo, ordem, fila = null) {
    S.filaEmDia = fila;
    S.bancoId = bancoId; S.escopo = escopo; S.ordem = ordem; S.lista = [];
    montarLista(false); savePrefs(); go('quiz');
  }
