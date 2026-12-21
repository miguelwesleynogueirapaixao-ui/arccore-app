  // ---------- simulados ----------
  const SIM = { lista: new Map(), atual: null, modo: 'montar', idx: 0, sujo: false, cfg: null, ver: null, armed: false, abertos: new Set(), filtro: 'todas' };
  const LSIM = 'questr-simulados';
  const loadSimLocal = () => { try { const o = JSON.parse(localStorage.getItem(LSIM) || '{}'); for (const [k, v] of Object.entries(o)) SIM.lista.set(k, v); } catch {} };
  const saveSimLocal = () => { try { localStorage.setItem(LSIM, JSON.stringify(Object.fromEntries(SIM.lista))); } catch {} };
  const byCriadoDesc = (a, b) => (b.criado || '').localeCompare(a.criado || '');
  const fmtT = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const fmtMin = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`);
  const fmtData = (iso) => { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

  async function salvarSim(sim) {
    SIM.lista.set(sim.id, JSON.parse(JSON.stringify(sim)));
    if (S.db) {
      try { await S.db.doc('simulados/' + sim.id).set(sim); }
      catch { toast('Não consegui salvar o simulado na nuvem. Suas respostas continuam nesta tela.'); }
    } else saveSimLocal();
  }
  let simSaveT = null;
  function salvarSimDepois() {
    SIM.sujo = true; clearTimeout(simSaveT);
    simSaveT = setTimeout(async () => { if (SIM.atual) await salvarSim(SIM.atual); SIM.sujo = false; }, 800);
  }

  const MODO_TXT = {
    real: 'Modo padrão: como na prova, sem gabarito durante a resolução. Ao entregar, você vê nota, tempo, desempenho por banco e por tema e a correção comentada.',
    estudo: 'Modo tutor: assim que você marca, aparecem o gabarito e o comentário da questão. As estatísticas completas saem no fim.',
  };
  function cfgPadrao() { return { bancos: new Set(bancosLista().map((b) => b.id)), temasOff: {}, n: 30, fonte: 'todas', dist: 'prop', tempo: 2, estilo: 'real' }; }
  function poolDe(b, cfg) {
    const off = cfg.temasOff[b.id] || new Set();
    return b.questoes.filter((q) => !off.has(temaDe(q))).filter((q) => {
      const r = getResp(b.id, q.n);
      return cfg.fonte === 'nao' ? !r : cfg.fonte === 'erradas' ? r && !r.acertou : true;
    });
  }
  function planejar(cfg) {
    const pools = S.bancos.filter((b) => cfg.bancos.has(b.id)).map((b) => ({ b, pool: poolDe(b, cfg) }));
    const disp = pools.reduce((a, x) => a + x.pool.length, 0);
    const N = Math.min(cfg.n, disp);
    const quota = new Map(pools.map((x) => [x.b.id, 0]));
    if (N > 0) {
      if (cfg.dist === 'prop') pools.forEach((x) => quota.set(x.b.id, Math.floor((N * x.pool.length) / disp)));
      let falta = N - [...quota.values()].reduce((a, c) => a + c, 0);
      while (falta > 0) {
        let andou = false;
        const ord = cfg.dist === 'prop' ? [...pools].sort((a, c) => (c.pool.length - quota.get(c.b.id)) - (a.pool.length - quota.get(a.b.id))) : pools;
        for (const x of ord) {
          if (falta <= 0) break;
          if (quota.get(x.b.id) < x.pool.length) { quota.set(x.b.id, quota.get(x.b.id) + 1); falta--; andou = true; }
        }
        if (!andou) break;
      }
    }
    return { pools, N, disp, quota };
  }

  function criarSim(cfg, itensFixos, segPorQuestao, estiloFixo, extra) {
    let itens;
    if (itensFixos) itens = extra?.manterOrdem ? [...itensFixos] : shuffle([...itensFixos]);
    else {
      const pl = planejar(cfg);
      itens = shuffle(pl.pools.flatMap((x) => shuffle([...x.pool]).slice(0, pl.quota.get(x.b.id)).map((q) => ({ b: x.b.id, n: q.n }))));
    }
    if (!itens.length) { toast('Nenhuma questão disponível com essas escolhas.'); return; }
    const ids = [...new Set(itens.map((i) => i.b))];
    const seg = segPorQuestao ?? (cfg.tempo || 0) * 60;
    const sim = {
      id: 'sim-' + Date.now().toString(36), criado: new Date().toISOString(),
      titulo: ids.map((id) => banco(id)?.titulo).filter(Boolean).join(' + '),
      bancos: ids, itens, marcadas: {}, flags: [],
      limiteSeg: Math.round(seg * itens.length), gastoSeg: 0,
      status: 'andamento', fim: null, acertos: 0, total: itens.length,
      estilo: (estiloFixo || cfg.estilo) === 'estudo' ? 'estudo' : 'real', reveladas: [],
    };
    if (extra) { const { manterOrdem, ...resto } = extra; Object.assign(sim, resto); }
    SIM.atual = sim; SIM.modo = 'prova'; SIM.idx = 0; SIM.armed = false;
    salvarSim(sim);
    if (S.view !== 'simulados') go('simulados'); else renderSim();
    window.scrollTo({ top: 0 });
  }
  function continuarSim(sim) {
    SIM.atual = JSON.parse(JSON.stringify(sim));
    SIM.atual.marcadas = SIM.atual.marcadas || {}; SIM.atual.flags = SIM.atual.flags || []; SIM.atual.reveladas = SIM.atual.reveladas || [];
    const j = SIM.atual.itens.findIndex((_, k) => !SIM.atual.marcadas[k]);
    SIM.idx = j < 0 ? 0 : j; SIM.modo = 'prova'; SIM.armed = false;
    renderSim(); window.scrollTo({ top: 0 });
  }
  async function entregar(auto) {
    const sim = SIM.atual; if (!sim) return;
    let ac = 0; const porBanco = {};
    sim.itens.forEach((it, i) => {
      const q = banco(it.b)?.porN.get(it.n); const m = sim.marcadas[i];
      const pb = porBanco[it.b] || (porBanco[it.b] = { total: 0, acertos: 0 });
      pb.total++; if (q && m === q.gabarito) { ac++; pb.acertos++; }
    });
    Object.assign(sim, { status: 'entregue', fim: new Date().toISOString(), acertos: ac, porBanco });
    clearTimeout(simSaveT); SIM.sujo = false;
    SIM.atual = null; SIM.modo = 'resultado'; SIM.ver = sim.id; SIM.filtro = 'todas';
    await salvarSim(sim);
    renderSim(); window.scrollTo({ top: 0 });
    if (!sim.revDiaria) toast(auto ? 'Tempo esgotado. O simulado foi entregue.' : 'Simulado entregue.');
    // as respostas do simulado também entram nas estatísticas de cada banco
    for (const [i, it] of sim.itens.entries()) {
      const m = sim.marcadas[i]; const q = banco(it.b)?.porN.get(it.n);
      // na revisão do dia, questão de dúvida/chute sem certeza marcada continua como estava (não sai da fila)
      if (m && q) await gravar(q, m, it.b, (sim.confs || {})[i] || (sim.revDiaria && it.dc ? confUltima(getResp(it.b, it.n)) : null));
    }
    // v82: pontos e sequência da revisão do dia (depois das respostas; se a janela da meta ou da marca do dia abriu, espera ela fechar)
    if (sim.revDiaria) { const mostrar = (k = 0) => (document.querySelector('.tour-bg') && k < 240 ? setTimeout(() => mostrar(k + 1), 500) : revdConcluida(sim.id)); mostrar(); }
  }
  const simCortes = () => { const sim = SIM.atual; sim.cortes = sim.cortes || {}; return sim.cortes[SIM.idx] || (sim.cortes[SIM.idx] = []); };
  const simEstudo = (sim) => !!sim && sim.estilo === 'estudo';
  const simRevelada = (sim, i) => simEstudo(sim) && (sim.reveladas || []).includes(i);
  function simVerResposta() { const sim = SIM.atual; if (!simEstudo(sim) || simRevelada(sim, SIM.idx)) return; sim.reveladas = sim.reveladas || []; sim.reveladas.push(SIM.idx); salvarSimDepois(); renderSim(); }
  function simMarcar(L) { const sim = SIM.atual; if (!sim || simRevelada(sim, SIM.idx)) return; const c = simCortes(); if (c.includes(L)) c.splice(c.indexOf(L), 1); sim.marcadas[SIM.idx] = L;
    if (simEstudo(sim) && !sim.revDiaria) { sim.reveladas = sim.reveladas || []; sim.reveladas.push(SIM.idx); } // v70: modo tutor mostra gabarito e comentário logo após responder
    salvarSimDepois(); renderSim(); }
  function simCortar(L) { const sim = SIM.atual; if (!sim || simRevelada(sim, SIM.idx)) return; const c = simCortes(); if (c.includes(L)) c.splice(c.indexOf(L), 1); else { c.push(L); if (sim.marcadas[SIM.idx] === L) delete sim.marcadas[SIM.idx]; } salvarSimDepois(); renderSim(); }
  function simIr(j) { const sim = SIM.atual; if (!sim || j < 0 || j >= sim.itens.length) return; SIM.idx = j; renderSim(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function simConf(c) { const sim = SIM.atual; if (!sim || !sim.marcadas[SIM.idx]) return; sim.confs = sim.confs || {};
    // v81: na revisão do dia funciona como no Resolver: marca, escolhe Certeza/Dúvida/Chute e só então vê a resposta
    if (sim.revDiaria) { if (simRevelada(sim, SIM.idx)) return; sim.confs[SIM.idx] = c; sim.reveladas = sim.reveladas || []; sim.reveladas.push(SIM.idx); salvarSimDepois(); renderSim(); return; } if (sim.confs[SIM.idx] === c) delete sim.confs[SIM.idx]; else sim.confs[SIM.idx] = c; salvarSimDepois(); renderSim(); }
  function simFlag() { const sim = SIM.atual; if (!sim) return; const k = sim.flags.indexOf(SIM.idx); k >= 0 ? sim.flags.splice(k, 1) : sim.flags.push(SIM.idx); salvarSimDepois(); renderSim(); }
  function simKey(e) {
    if (SIM.modo !== 'prova' || !SIM.atual || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    const k = e.key.toUpperCase(); const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'E' };
    const L = LETRAS.includes(k) ? k : map[k];
    if (L && e.shiftKey && LETRAS.includes(k)) { simCortar(L); e.preventDefault(); }
    else if (L) { simMarcar(L); e.preventDefault(); }
    else if (k === 'R') { simFlag(); e.preventDefault(); }
    else if (k === 'V' && simEstudo(SIM.atual)) { simVerResposta(); e.preventDefault(); }
    else if (k === 'J' || k === 'K' || k === 'L') { simConf(k === 'J' ? 'certeza' : k === 'K' ? 'duvida' : 'chute'); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { simIr(SIM.idx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { simIr(SIM.idx - 1); e.preventDefault(); }
  }
  function tickTimer() {
    const t = $('#sim-timer'); const sim = SIM.atual; if (!t || !sim) return;
    const g = sim.gastoSeg || 0;
    if (sim.limiteSeg) { const r = sim.limiteSeg - g; t.textContent = fmtT(r); t.classList.toggle('low', r <= 300); t.title = 'Tempo restante'; }
    else { t.textContent = fmtT(g); t.title = 'Tempo decorrido'; }
  }
  setInterval(() => {
    const sim = SIM.atual;
    if (!sim || SIM.modo !== 'prova' || S.view !== 'simulados' || document.hidden) return;
    sim.gastoSeg = (sim.gastoSeg || 0) + 1;
    if (sim.limiteSeg && sim.gastoSeg >= sim.limiteSeg) { entregar(true); return; }
    if (sim.gastoSeg % 15 === 0) salvarSimDepois();
    tickTimer();
  }, 1000);

  function renderSim() {
    const v = $('#v-simulados');
    setTimeout(estadoCorpo, 0);
    setTimeout(() => { if (S.view === 'simulados') marcarGrupo('simulados'); }, 0);
    if (!S.bancos.length) return;
    if (SIM.modo !== 'resultado') delete v.dataset.res;
    if (SIM.modo === 'prova' && SIM.atual) return renderProva(v);
    if (SIM.modo === 'resultado' && SIM.lista.get(SIM.ver)) return renderResultado(v, SIM.lista.get(SIM.ver));
    SIM.modo = 'montar'; renderMontar(v);
  }
  const segBtns = (opts, val, set, cls, upd) => el('div', { class: 'seg ' + (cls || ''), role: 'group' },
    opts.map(([x, label]) => el('button', { 'aria-pressed': String(x === val), onclick: () => { set(x); upd(); }, text: label })));
  const kpi = (v, label, sub) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: v }), el('span', { class: 'sub', text: sub }));
  const barra = (nome, ac, tot) => {
    const p = pct(ac, tot);
    return el('div', { class: 'trow' }, el('span', { class: 'name', text: nome }), el('span', { class: 'val num', text: `${p}%` }),
      el('div', { class: 'meter', role: 'img', 'aria-label': `${nome}: ${p}% de acerto` }, el('div', { class: 'hit ' + lvl(p), style: `width:${p}%` })),
      el('span', { class: 'cov', text: `${ac} de ${tot} certas` }));
  };

  function renderMontar(v) {
    const cfg = SIM.cfg || (SIM.cfg = cfgPadrao());
    for (const id of [...cfg.bancos]) if (!banco(id)) cfg.bancos.delete(id);
    const pl = planejar(cfg);
    const upd = () => renderMontar(v);
    const sel = S.bancos.filter((b) => cfg.bancos.has(b.id));

    const fBancos = el('div', { class: 'field' }, el('span', { class: 'eyebrow', text: 'Bancos' }),
      el('div', { class: 'checks' }, S.bancos.map((b, i) => { // Engenharia Reversa aparece como opção, desmarcada por padrão (cfgPadrao)
        const cb = el('input', { type: 'checkbox', id: 'sb-' + i, checked: cfg.bancos.has(b.id) });
        cb.addEventListener('change', () => { cb.checked ? cfg.bancos.add(b.id) : cfg.bancos.delete(b.id); upd(); });
        return el('label', { class: 'check', for: 'sb-' + i }, cb, el('span', { text: b.titulo }), el('span', { class: 'num', text: `${poolDe(b, cfg).length} disponíveis` }));
      })));

    const fTemas = sel.length ? el('div', { class: 'field' }, el('span', { class: 'eyebrow', text: 'Temas' }), sel.map((b, bi) => {
      const off = cfg.temasOff[b.id] || (cfg.temasOff[b.id] = new Set());
      const cont = {}; b.questoes.forEach((q) => (cont[temaDe(q)] = (cont[temaDe(q)] || 0) + 1));
      const d = el('details', { class: 'tgroup', open: SIM.abertos.has(b.id) },
        el('summary', {}, el('span', { text: b.titulo }), el('span', { text: off.size ? `${b.temas.length - off.size} de ${b.temas.length} temas` : 'Todos os temas' })),
        el('div', { class: 'temas' }, b.temas.map((t, ti) => {
          const id = `st-${bi}-${ti}`;
          const cb = el('input', { type: 'checkbox', id, checked: !off.has(t) });
          cb.addEventListener('change', () => { cb.checked ? off.delete(t) : off.add(t); upd(); });
          return el('label', { class: 'tema-opt', for: id }, cb, el('span', { text: t }), el('span', { class: 'num', text: cont[t] }));
        })));
      d.addEventListener('toggle', () => (d.open ? SIM.abertos.add(b.id) : SIM.abertos.delete(b.id)));
      return d;
    })) : null;

    const nIn = el('input', { type: 'number', id: 'sim-n', min: '1', max: '300', value: String(cfg.n), 'aria-label': 'Número de questões' });
    nIn.addEventListener('change', () => { const x = Math.max(1, Math.min(300, parseInt(nIn.value, 10) || 1)); cfg.n = x; upd(); });
    const fQtd = el('div', { class: 'field' }, el('span', { class: 'eyebrow', text: 'Número de questões' }),
      el('div', { class: 'qtd' }, segBtns([[10, '10'], [20, '20'], [30, '30'], [50, '50']], cfg.n, (x) => (cfg.n = x), 'four', upd), nIn));
    const fFonte = el('div', { class: 'field' }, el('span', { class: 'eyebrow', text: 'De onde sortear' }),
      segBtns([['todas', 'Todas'], ['nao', 'Inéditas'], ['erradas', 'Erradas']], cfg.fonte, (x) => (cfg.fonte = x), '', upd));
    const fDist = sel.length > 1 ? el('div', { class: 'field' }, el('span', { class: 'eyebrow', text: 'Divisão entre bancos' }),
      segBtns([['prop', 'Proporcional'], ['igual', 'Igual']], cfg.dist, (x) => (cfg.dist = x), 'two', upd)) : null;
    const fModo = el('div', { class: 'field' }, el('span', { class: 'eyebrow', text: 'Modo' }),
      segBtns([['real', 'Modo padrão'], ['estudo', 'Modo tutor']], cfg.estilo || 'real', (x) => { cfg.estilo = x; if (x === 'estudo' && cfg.tempo) cfg.tempo = 0; else if (x === 'real' && !cfg.tempo) cfg.tempo = 2; }, 'two', upd),
      el('p', { class: 'hint', style: 'margin:6px 0 0', text: cfg.estilo === 'estudo' ? MODO_TXT.estudo : MODO_TXT.real }));
    const fTempo = el('div', { class: 'field' }, el('span', { class: 'eyebrow', text: 'Tempo por questão' }),
      segBtns([[0, 'Livre'], [1.5, '1,5 min'], [2, '2 min'], [3, '3 min']], cfg.tempo, (x) => (cfg.tempo = x), 'four', upd));

    const partes = pl.pools.filter((x) => pl.quota.get(x.b.id)).map((x) => `${pl.quota.get(x.b.id)} de ${x.b.titulo}`);
    const plano = el('div', { class: 'plan' },
      el('span', {}, el('b', { text: `${pl.N} questões` }), cfg.tempo ? ` · ${fmtMin(pl.N * cfg.tempo * 60)} de prova` : ' · sem limite de tempo'),
      partes.length ? el('span', { text: partes.join(' + ') }) : null,
      pl.N < cfg.n ? el('span', { class: 'warnline', text: sel.length ? `Só há ${pl.disp} questões com esses filtros.` : 'Escolha pelo menos um banco.' }) : null);
    const iniciar = el('button', { class: 'btn primary', id: 'sim-iniciar', disabled: !pl.N, onclick: () => criarSim(cfg), text: cfg.estilo === 'estudo' ? 'Iniciar no modo tutor' : 'Iniciar no modo padrão' });

    const form = el('div', { class: 'card form' }, el('h2', { text: 'Novo simulado' }),
      el('p', { class: 'hint', text: 'Misture bancos e temas e escolha o modo: padrão, como na prova, ou tutor, com gabarito e comentário a cada questão.' }),
      fModo, fBancos, fTemas, fQtd, fFonte, fDist, fTempo, plano, el('div', { class: 'actions' }, iniciar));

    const todos = [...SIM.lista.values()].sort(byCriadoDesc);
    const andamento = todos.filter((s) => s.status === 'andamento' && s.id !== simDiaId()); // o de hoje fica no cartão próprio
    const feitos = todos.filter((s) => s.status === 'entregue');
    const lado = el('div', { style: 'display:grid;gap:16px;min-width:0' });
    if (andamento.length) lado.append(el('div', { class: 'card' }, el('h2', { text: 'Em andamento' }), el('div', { class: 'hist' }, andamento.map((s) => {
      const r = Object.keys(s.marcadas || {}).length;
      return el('button', { class: 'hrow', onclick: () => continuarSim(s) },
        el('span', { class: 'pill', text: s.estilo === 'estudo' ? 'Tutor' : 'Pausado' }),
        el('span', {}, s.titulo, el('small', { text: `${r} de ${s.itens.length} respondidas · ${fmtData(s.criado)}${s.limiteSeg ? ` · resta ${fmtT(s.limiteSeg - (s.gastoSeg || 0))}` : ''}` })),
        el('span', { class: 'btn primary', text: 'Continuar' }));
    }))));
    lado.append(el('div', { class: 'card' }, el('h2', { text: 'Histórico' }),
      feitos.length ? el('div', { class: 'hist' }, feitos.map((s) => {
        const p = pct(s.acertos, s.total);
        return el('button', { class: 'hrow', onclick: () => { SIM.ver = s.id; SIM.modo = 'resultado'; SIM.filtro = 'todas'; renderSim(); window.scrollTo({ top: 0 }); } },
          el('span', { class: 'score', style: `color:var(--${p >= 70 ? 'ok' : p >= 50 ? 'pearl' : 'bad'})`, text: `${p}%` }),
          el('span', {}, s.titulo, el('small', { text: `${s.estilo === 'estudo' ? 'Tutor · ' : ''}${s.acertos}/${s.total} · ${fmtData(s.criado)} · ${fmtT(s.gastoSeg || 0)}` })),
          el('span', { class: 'kbd', text: 'Ver' }));
      })) : el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: 'Seus simulados entregues aparecem aqui, com nota e correção.' })));

    v.replaceChildren(
      el('div', { class: 'hello' }, el('span', { class: 'eyebrow', text: 'Simulados' }), el('h1', { text: 'Monte uma prova com questões de todos os seus bancos.' })),
      cartaoSimDia(),
      el('div', { class: 'sim' }, form, lado));
  }

  function renderProva(v) {
    const sim = SIM.atual; const N = sim.itens.length;
    if (SIM.idx >= N) SIM.idx = N - 1;
    const i = SIM.idx; const it = sim.itens[i]; const b = banco(it.b); const q = b?.porN.get(it.n);
    const resp = Object.keys(sim.marcadas).length;
    const entregarBtn = el('button', { class: 'btn primary', id: 'sim-entregar', text: 'Entregar' });
    entregarBtn.addEventListener('click', () => {
      const brancos = N - Object.keys(sim.marcadas).length;
      if (!SIM.armed) {
        SIM.armed = true; entregarBtn.textContent = brancos ? `Confirmar entrega (${brancos} em branco)` : 'Confirmar entrega';
        setTimeout(() => { SIM.armed = false; if (entregarBtn.isConnected) entregarBtn.textContent = 'Entregar'; }, 5000);
        return;
      }
      SIM.armed = false; entregar(false);
    });
    const head = el('div', { class: 'examhead' },
      el('div', {}, el('span', { class: 'eyebrow', text: sim.revDiaria ? `Revisão do dia · modo tutor · ${sim.dc || 0} de ${N} com dúvida ou chute` : simEstudo(sim) ? 'Simulado · modo tutor' : 'Simulado · modo padrão' }), el('h1', { text: sim.titulo })),
      el('span', { class: 'meta num', text: `${resp}/${N} respondidas` }),
      el('span', { class: 'timer', id: 'sim-timer' }),
      el('button', { class: 'btn', onclick: () => { salvarSim(sim); SIM.atual = null; SIM.modo = 'montar'; renderSim(); toast('Simulado pausado. O cronômetro parou.'); }, text: 'Pausar' }),
      entregarBtn);

    const sh = el('article', { class: 'sheet', 'aria-live': 'polite' });
    if (!q) {
      sh.append(vazio('alerta', 'Esta questão não está mais no banco.', 'Pule para a próxima.'));
    } else {
      const marcada = sim.marcadas[i]; const flag = sim.flags.includes(i);
      sh.append(el('div', { class: 'sheet-head' },
        el('div', { class: 'qid' }, el('span', { class: 'num', text: `Questão ${i + 1}` }), el('span', { class: 'qbank' }, bdot(b.id), b.titulo)),
        el('div', { class: 'tools' }, el('span', { class: 'num', style: 'font-size:13px;color:var(--ink-3);margin-right:6px', text: `${i + 1} de ${N}` }), ferramentas())));
      sh.append(el('div', { class: 'prog' }, el('div', { style: `width:${(resp / N) * 100}%` })));
      const body = el('div', { class: 'sheet-body', 'data-hlq': key(b.id, q.n) }, el('p', { class: 'enun', 'data-hl': 'enun', text: q.enunciado }), figuraQ(q));
      const cortadas = simCortes();
      const revelada = simRevelada(sim, i);
      if (revelada) body.append(altsRevisao(q, marcada));
      else body.append(el('div', { class: 'alts', role: 'radiogroup', 'aria-label': 'Alternativas' }, LETRAS.filter((L) => q.alternativas[L]).map((L) =>
        altComCorte(altEl({ class: 'alt' + (L === marcada ? ' sel' : ''), role: 'radio', 'aria-checked': String(L === marcada), onclick: () => simMarcar(L) },
          el('span', { class: 'L', text: L }), el('span', { class: 'T', 'data-hl': 'alt-' + L, text: q.alternativas[L] })), L, cortadas.includes(L), () => simCortar(L)))));
      if (simEstudo(sim) && !revelada && !(sim.revDiaria && marcada)) body.append(el('div', { class: 'simver' },
        el('button', { class: 'btn' + (marcada ? ' primary' : ''), id: 'sim-ver', onclick: simVerResposta, title: 'Atalho: V', text: 'Ver resposta sem marcar' }),
        el('span', { class: 'sub', text: sim.revDiaria ? 'Marque a alternativa e escolha Certeza, Dúvida ou Chute para ver o gabarito e o comentário. Ver sem marcar conta como em branco.' : 'Ao marcar, o gabarito e o comentário aparecem logo abaixo. Ver sem marcar conta como em branco.' })));
      if (revelada) {
        const ok = marcada === q.gabarito;
        if (sim.revDiaria && marcada) { const cf = (sim.confs || {})[i]; body.append(el('p', { class: 'sub rd-conf-feita', style: 'margin:14px 0 0', text: cf ? `Sua certeza: ${CONF_NOME[cf]}.` : 'Sem certeza marcada.' })); }
        body.append(el('p', { class: 'simveredito ' + (ok ? 'ok' : 'bad'), text: !marcada ? `Em branco. Gabarito: ${q.gabarito}.` : ok ? `Você acertou: ${q.gabarito}.` : `Você marcou ${marcada}. Gabarito: ${q.gabarito}.` }));
        body.append(buildExpl(q, marcada, b.id, !ok));
      }
      if (sim.revDiaria && marcada && !revelada) {
        body.append(el('div', { class: 'confbar simconf rd-conf', role: 'group', 'aria-label': 'Quanta certeza você tem nesta resposta?' },
          el('span', { class: 'eyebrow', text: 'Confirme com a sua certeza' }),
          CONF.map(([c, label, tecla]) => el('button', { class: 'btn conf conf-' + c + (c === 'certeza' ? ' primary' : ''), id: 'rd-conf-' + c, title: `Atalho: ${tecla}`, onclick: () => simConf(c) }, lbl(label, CONF_NOME[c]))),
          el('span', { class: 'sub', text: 'A resposta e o comentário aparecem depois que você escolher.' })));
      } else if (sim.revDiaria) {
        // na revisão do dia a certeza já foi escolhida antes da resposta (aparece junto do veredito)
      } else if (marcada && (!revelada || simEstudo(sim))) {
        const cf = (sim.confs || {})[i];
        body.append(el('div', { class: 'confbar simconf', role: 'group', 'aria-label': 'Quanta certeza você tem nesta resposta?' },
          el('span', { class: 'eyebrow', text: 'Sua certeza' }),
          CONF.map(([c, label, tecla]) => el('button', { class: 'btn sm conf conf-' + c, 'aria-pressed': String(cf === c), title: `Atalho: ${tecla}`, onclick: () => simConf(c), text: label })),
          el('span', { class: 'sub', text: cf ? '' : 'Opcional. Acerto com dúvida ou chute volta para revisão.' })));
      }
      body.append(el('div', { class: 'bar dock' },
        el('button', { class: 'btn', disabled: i === 0, onclick: () => simIr(i - 1), 'aria-label': 'Anterior' }, lbl('← Anterior', '←')),
        el('button', { class: 'btn flagbtn', 'aria-pressed': String(flag), onclick: simFlag }, lbl(flag ? 'Marcada para revisar' : 'Marcar para revisar', flag ? 'Revisar ✓' : 'Revisar')),
        marcada && !revelada ? el('button', { class: 'btn', onclick: () => { delete sim.marcadas[i]; if (sim.confs) delete sim.confs[i]; salvarSimDepois(); renderSim(); }, text: 'Limpar' }) : null,
        el('span', { class: 'spacer' }),
        i < N - 1 ? el('button', { class: 'btn' + (marcada ? ' primary' : ''), onclick: () => simIr(i + 1), 'aria-label': 'Próxima' }, lbl('Próxima →', '→'))
          : el('button', { class: 'btn primary', id: 'sim-concluir', onclick: (e) => { entregarBtn.click(); if (entregarBtn.isConnected) e.currentTarget.textContent = entregarBtn.textContent.replace('Confirmar entrega', 'Confirmar conclusão'); } }, lbl('Concluir simulado ✓', 'Concluir ✓'))));
      sh.append(body);
      HL.pintar(sh);
    }
    const side = el('aside', { class: 'side' },
      el('div', { class: 'panel' },
        el('div', { style: 'display:flex;justify-content:space-between;align-items:baseline' }, el('span', { class: 'eyebrow', text: 'Mapa do simulado' }), el('span', { class: 'num', style: 'font-size:12px;color:var(--ink-3)', text: `${sim.flags.length} para revisar` })),
        el('div', { class: 'grid-q' }, sim.itens.map((it2, j) => el('button', { class: 'cell' + (simRevelada(sim, j) ? (sim.marcadas[j] && sim.marcadas[j] === banco(it2.b)?.porN.get(it2.n)?.gabarito ? ' ok' : ' bad') : sim.marcadas[j] ? ' ans' : '') + (sim.flags.includes(j) ? ' flag' : '') + (j === i ? ' cur' : ''), 'aria-label': `Questão ${j + 1}`, onclick: () => simIr(j), text: j + 1 }))),
        el('div', { class: 'legend' }, el('span', {}, el('i', { class: 'l-ans' }), 'Respondida'), el('span', {}, el('i', { class: 'l-flag' }), 'Revisar'), el('span', {}, el('i'), 'Em branco'), simEstudo(sim) ? el('span', {}, el('i', { class: 'l-ok' }), 'Certa') : null, simEstudo(sim) ? el('span', {}, el('i', { class: 'l-bad' }), 'Errada') : null)),
      el('div', { class: 'panel kbd' }, el('span', {}, el('kbd', { text: 'A' }), '–', el('kbd', { text: 'E' }), ' marca · ', el('kbd', { text: 'Shift' }), '+letra corta · ', el('kbd', { text: '←' }), ' ', el('kbd', { text: '→' }), ' navega · ', el('kbd', { text: 'R' }), ' revisar · ', simEstudo(sim) ? el('kbd', { text: 'V' }) : null, simEstudo(sim) ? ' ver resposta · ' : null, el('kbd', { text: 'J' }), ' ', el('kbd', { text: 'K' }), ' ', el('kbd', { text: 'L' }), ' certeza, dúvida, chute')));
    v.replaceChildren(head, el('div', { class: 'quiz' }, side, sh));
    estadoCorpo();
    tickTimer();
  }

  function altsRevisao(q, m) {
    return el('div', { class: 'alts' }, LETRAS.filter((L) => q.alternativas[L]).map((L) => {
      let cls = 'alt', tag = '';
      if (L === q.gabarito) { cls += ' right'; tag = L === m ? 'Sua resposta · correta' : 'Gabarito'; }
      else if (L === m) { cls += ' wrong'; tag = 'Sua resposta'; }
      else cls += ' dim';
      const ax = altExpl(q, L);
      return altEl({ class: cls + (ax ? ' temexp' : ''), disabled: true }, el('span', { class: 'L', text: L }), el('span', { class: 'T', 'data-hl': 'alt-' + L, text: q.alternativas[L] }), tag ? el('span', { class: 'tag', text: tag }) : null, ax);
    }));
  }

  function renderResultado(v, sim) {
    const N = sim.itens.length; const marc = sim.marcadas || {};
    const linhas = sim.itens.map((it, i) => { const b = banco(it.b); const q = b?.porN.get(it.n); const m = marc[i]; return { i, it, b, q, m, c: (sim.confs || {})[i], ok: !!q && m === q.gabarito }; }).filter((x) => x.q);
    const ac = linhas.filter((x) => x.ok).length; const brancos = linhas.filter((x) => !x.m).length; const erros = linhas.length - ac - brancos;
    const p = pct(ac, N);
    const porBanco = new Map(), porTema = new Map();
    for (const x of linhas) {
      for (const [mapa, nome] of [[porBanco, x.b.titulo], [porTema, (sim.bancos.length > 1 ? x.b.titulo + ' · ' : '') + temaDe(x.q)]]) {
        const o = mapa.get(nome) || mapa.set(nome, { t: 0, a: 0 }).get(nome); o.t++; if (x.ok) o.a++;
      }
    }
    const temas = [...porTema].sort((a, b) => pct(a[1].a, a[1].t) - pct(b[1].a, b[1].t));
    const filtradas = linhas.filter((x) => SIM.filtro === 'todas' || (SIM.filtro === 'erradas' && !x.ok));
    // v70: a tela é refeita quando chegam dados (ex.: as respostas gravadas logo após a entrega); as questões abertas continuam abertas
    if (!SIM.resAbertos || SIM.resAbertos.id !== sim.id) SIM.resAbertos = { id: sim.id, set: new Set() };
    const abertas = SIM.resAbertos.set;
    const corpo = (x) => el('div', { class: 'rbody', 'data-hlq': key(x.b.id, x.q.n) }, el('p', { class: 'enun', 'data-hl': 'enun', text: x.q.enunciado }), figuraQ(x.q), altsRevisao(x.q, x.m), buildExpl(x.q, x.m, x.b.id, !x.ok));
    const lista = el('div', { class: 'rlist' }, filtradas.map((x) => {
      const d = el('details', { class: 'rrow ' + (x.ok ? 'ok' : x.m ? 'bad' : 'blank'), 'data-i': String(x.i) },
        el('summary', {}, el('span', { class: 'num', text: x.i + 1 }),
          el('span', {}, subDe(x.q) || temaDe(x.q), el('small', {}, bdot(x.b.id), `${temaDe(x.q)} · ${x.b.titulo} · Q${x.it.n}`, x.q.nivel ? ' · ' : null, x.q.nivel ? el('span', { class: 'qnivel', 'data-n': x.q.nivel, title: x.q.perfil ? `Estilo de banca: ${x.q.perfil}` : null, text: x.q.nivel }) : null)),
          el('span', { class: 'res', text: (x.m ? `${x.m} → ${x.q.gabarito}` : `branco → ${x.q.gabarito}`) + (x.c ? ` · ${CONF_NOME[x.c]}` : '') })));
      if (abertas.has(x.i)) { d.open = true; d.append(corpo(x)); }
      d.addEventListener('toggle', () => {
        if (d.open) abertas.add(x.i); else abertas.delete(x.i);
        if (d.open && !d.querySelector('.rbody')) { d.append(corpo(x)); HL.pintar(d); }
      }, { once: false });
      return d;
    }));
    const refazer = linhas.filter((x) => !x.ok).map((x) => ({ b: x.it.b, n: x.it.n }));
    const del = el('button', { class: 'btn warn', text: 'Excluir do histórico' });
    del.addEventListener('click', async () => {
      if (!del.classList.contains('armed')) { del.classList.add('armed'); del.textContent = 'Confirmar exclusão'; setTimeout(() => { if (del.isConnected) { del.classList.remove('armed'); del.textContent = 'Excluir do histórico'; } }, 5000); return; }
      SIM.lista.delete(sim.id);
      if (S.db) { try { await S.db.doc('simulados/' + sim.id).delete(); } catch (e) { registrarErro('apagar simulados', e, false); } } else saveSimLocal();
      SIM.modo = 'montar'; renderSim(); toast('Simulado excluído. As estatísticas dos bancos não mudam.');
    });
    const yAntes = window.scrollY; const mesmaTela = v.dataset.res === sim.id; v.dataset.res = sim.id;
    v.replaceChildren(
      el('div', { class: 'stats-head' },
        el('div', {}, el('span', { class: 'eyebrow', text: `Resultado${sim.estilo === 'estudo' ? ' · modo tutor' : ' · modo padrão'} · ${fmtData(sim.criado)}` }), el('h1', { text: sim.titulo })),
        el('div', { class: 'actions' },
          el('button', { class: 'btn', onclick: () => { SIM.modo = 'montar'; renderSim(); }, text: '← Simulados' }),
          refazer.length ? botaoRefazer(refazer, sim, N) : null,
          el('button', { class: 'btn primary', onclick: () => { SIM.modo = 'montar'; renderSim(); }, text: 'Novo simulado' }))),
      sim.revDiaria ? faixaRevdResultado(sim) : null,
      el('div', { class: 'kpis' },
        kpi(`${p}%`, 'Nota', `${ac} de ${N} questões`),
        kpi(String(erros), 'Erros', `${brancos} em branco`),
        kpi(fmtT(sim.gastoSeg || 0), 'Tempo usado', sim.limiteSeg ? `de ${fmtMin(sim.limiteSeg)} disponíveis` : 'Sem limite de tempo'),
        kpi(fmtT((sim.gastoSeg || 0) / Math.max(1, N)), 'Média por questão', 'Tempo de prova ÷ questões')),
      el('div', { class: 'cols' },
        el('div', { class: 'card' }, el('h2', { text: 'Correção' }),
          segBtns([['todas', `Todas (${linhas.length})`], ['erradas', `Erradas e em branco (${linhas.length - ac})`]], SIM.filtro, (x) => (SIM.filtro = x), 'two', () => renderSim()),
          filtradas.length ? lista : el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: 'Nenhuma questão errada. Excelente.' })),
        el('div', { style: 'display:grid;gap:16px;min-width:0' },
          porBanco.size > 1 ? el('div', { class: 'card' }, el('h2', { text: 'Por banco' }), el('div', { style: 'display:grid;gap:14px' }, [...porBanco].map(([n, o]) => barra(n, o.a, o.t)))) : null,
          el('div', { class: 'card' }, el('h2', { text: 'Por tema' }), el('p', { class: 'hint', text: 'Do pior para o melhor desempenho neste simulado.' }), el('div', { style: 'display:grid;gap:14px' }, temas.map(([n, o]) => barra(n, o.a, o.t)))))),
      el('div', { class: 'danger' }, del, el('span', { text: sim.revDiaria ? 'As respostas já contaram nas estatísticas de cada banco. Excluir tira esta revisão do histórico, dos pontos e da sequência.' : 'As respostas já contaram nas estatísticas de cada banco.' })));
    if (abertas.size) HL.pintar(lista);
    if (mesmaTela && window.scrollY !== yAntes) window.scrollTo({ top: yAntes });
  }
  // refazer erradas: escolher o modo antes de começar
  function botaoRefazer(itens, sim, N) {
    const seg = sim.limiteSeg ? sim.limiteSeg / N : 120;
    const box = el('span', { class: 'refazer-modo' });
    const b = el('button', { class: 'btn', id: 'sim-refazer', text: `Refazer erradas e em branco (${itens.length})` });
    b.addEventListener('click', () => box.replaceChildren(el('span', { class: 'sub', text: 'Modo:' }),
      el('button', { class: 'btn', onclick: () => criarSim(SIM.cfg || cfgPadrao(), itens, seg, 'real'), text: 'Padrão' }),
      el('button', { class: 'btn', onclick: () => criarSim(SIM.cfg || cfgPadrao(), itens, 0, 'estudo'), text: 'Tutor' })));
    box.append(b); return box;
  }
