  // ---------- previsão de nota e plano até a prova ----------
  // config/geral.prova = {data, banca, corte, bancos:[ids]|null, ritmo, hist{dia:nota}, dia{dia, chave, itens[[b,n]]}}
  const BANCAS = ['ENARE', 'USP-SP', 'USP-RP', 'UNICAMP', 'UNIFESP', 'SUS-SP', 'IAMSPE', 'TE-CBC', 'Outra'];
  const PV = { editar: false, verT: 12 };
  ORIGEM.prova = { nome: 'Plano da prova', treino: 'Plano de hoje até a prova', de: 'plano' };
  const bancosProva = (p) => (p?.bancos?.length ? S.bancos.filter((b) => p.bancos.includes(b.id)) : bancosLista().filter((b) => !b.gerado));
  // valor de cada resposta para a previsão: acerto com certeza vale 1, com dúvida 0,75, no chute 0,35; erro 0.
  // acerto com revisão vencida e não feita perde um pouco (esquecimento).
  function valorResp(r) {
    if (!r) return null;
    if (!r.acertou) return 0;
    let v = r.conf === 'chute' ? 0.35 : r.conf === 'duvida' ? 0.75 : 1;
    const s = srsDe(r); if (s && s.proxima < hoje()) v *= 0.8;
    return v;
  }
  function estimar(p) {
    const bs = bancosProva(p); const K = 4;
    const temas = []; let totalQ = 0, feitasQ = 0;
    for (const b of bs) {
      let sb = 0, nb = 0; const porT = new Map();
      for (const q of b.questoes) {
        const r = getResp(b.id, q.n); const t = temaDe(q);
        const o = porT.get(t) || porT.set(t, { b, t, total: 0, n: 0, s: 0, ineditas: [], erradas: [] }).get(t);
        o.total++; totalQ++;
        const v = valorResp(r);
        if (v == null) { o.ineditas.push(q.n); continue; }
        o.n++; o.s += v; sb += v; nb++; feitasQ++;
        if (!r.acertou) o.erradas.push(q.n);
      }
      const p0 = (sb + 0.6 * 2) / (nb + 2); // média do bloco puxa os temas com poucas respostas
      for (const o of porT.values()) { o.p = (o.s + p0 * K) / (o.n + K); temas.push(o); }
    }
    for (const o of temas) o.w = o.total / (totalQ || 1);
    const nota = temas.reduce((a, o) => a + o.w * o.p, 0);
    const varr = temas.reduce((a, o) => a + o.w * o.w * o.p * (1 - o.p) / (o.n + K), 0);
    const marg = 1.64 * Math.sqrt(varr) + (1 - feitasQ / (totalQ || 1)) * 0.06;
    const cobertura = feitasQ / (totalQ || 1);
    return { bs, temas, nota, lo: Math.max(0, nota - marg), hi: Math.min(1, nota + marg), cobertura, totalQ, feitasQ };
  }
  const corteDe = (p) => (p?.corte || 75) / 100;
  // prioridade de cada tema: peso na prova × o que falta para o domínio, com bônus para temas abaixo da nota de corte e pouco vistos
  function prioridades(est, corte) {
    return est.temas.map((o) => ({ o, pr: o.w * (1 - o.p) * (o.p < corte ? 1.6 : 1) * (1 + 0.6 * (o.ineditas.length / o.total)) })).filter((x) => x.o.ineditas.length + x.o.erradas.length).sort((a, z) => z.pr - a.pr);
  }
  function faseDe(dias) { return dias <= 7 ? { id: 'final', nome: 'Reta final', txt: 'Simulados, erros antigos e flashcards. Pouca questão inédita: agora é consolidar.' } : dias <= 30 ? { id: 'intensivo', nome: 'Intensivo', txt: 'Foco nos temas abaixo da nota de corte, com revisão espaçada em dia.' } : { id: 'base', nome: 'Base', txt: 'Ver todo o conteúdo pelas questões, priorizando os temas mais cobrados e mais fracos.' }; }
  function montarDia(p, est) {
    const dias = Math.max(1, difDias(hoje(), p.data));
    const fase = faseDe(dias);
    const R = p.ritmo || S.cfgG.metaDiaria || 20;
    const bs = est.bs;
    const rev = bs.reduce((a, b) => a + devidas(b).length, 0);
    const cards = filaCards(bs).todos.length;
    // questões do plano = ritmo menos as revisões do dia (cartões são rápidos: contam 1/4)
    let Q = Math.max(5, Math.round(R - rev - cards / 4));
    if (rev + cards / 4 >= R) Q = Math.max(5, Math.round(R * 0.25));
    const pri = prioridades(est, corteDe(p));
    const soma = pri.reduce((a, x) => a + x.pr, 0) || 1;
    // distribui Q pelos temas pela prioridade (maiores restos), respeitando o que cada tema tem
    const cota = pri.map((x) => { const disp = fase.id === 'final' ? x.o.erradas.length : x.o.ineditas.length + x.o.erradas.length; const f = (Q * x.pr) / soma; return { x, disp, n: Math.min(disp, Math.floor(f)), r: f - Math.floor(f) }; });
    let falta = Q - cota.reduce((a, c) => a + c.n, 0);
    for (const c of [...cota].sort((a, z) => z.r - a.r)) { if (falta <= 0) break; if (c.n < c.disp) { c.n++; falta--; } }
    for (const c of cota) { while (falta > 0 && c.n < c.disp) { c.n++; falta--; } }
    const devHoje = new Set(); for (const b of bs) for (const q of devidas(b)) devHoje.add(key(b.id, q.n));
    const itens = [];
    for (const c of cota) {
      if (!c.n) continue;
      const o = c.x.o;
      const err = o.erradas.filter((n) => !devHoje.has(key(o.b.id, n))).sort((a, z) => errosDe(getResp(o.b.id, z)) - errosDe(getResp(o.b.id, a)));
      const ined = intercalar(o.b, o.ineditas);
      // fase base/intensiva: 70% inéditas e 30% erradas antigas; reta final: só erradas
      const nE = fase.id === 'final' ? c.n : Math.min(err.length, Math.max(0, c.n - ined.length, Math.round(c.n * 0.3)));
      const escolha = [...err.slice(0, nE), ...ined.slice(0, c.n - nE)];
      if (escolha.length < c.n) escolha.push(...err.slice(nE, nE + c.n - escolha.length));
      for (const n of escolha) itens.push([o.b.id, n]);
    }
    return { dias, fase, R, rev, cards, Q, itens, pri };
  }
  // plano do dia fica salvo para não mudar enquanto você resolve; refaz no dia seguinte ou ao mudar a configuração
  function planoHoje(p, est) {
    const chave = [p.data, p.corte, (p.bancos || []).join(','), p.ritmo || '', S.cfgG.metaDiaria || 20].join('|');
    const calc = montarDia(p, est);
    if (p.dia?.dia === hoje() && p.dia.chave === chave) calc.itens = p.dia.itens.filter(([b, n]) => banco(b)?.porN?.has(n));
    else { p.dia = { dia: hoje(), chave, itens: calc.itens }; salvarCfg(); }
    calc.feitosPlano = calc.itens.filter(([b, n]) => { const r = getResp(b, n); return r && diaLocal(r.em) === hoje(); }).length;
    return calc;
  }
  // projeção: se o plano for cumprido, quanto da prova você terá visto e revisado
  function projetar(p, est, dia) {
    const L = Math.max(0, dia.dias - 7); // dias de conteúdo novo antes da reta final
    const capNovas = L * dia.Q * 0.7 + Math.max(0, dia.dias - L) * 0;
    const ined = est.totalQ - est.feitasQ;
    const veraFrac = ined ? Math.min(1, capNovas / ined) : 1;
    // ganho esperado: questões inéditas viram respondidas na média do tema; erros revisados no espaçamento sobem para ~60% de retenção
    let proj = 0;
    for (const o of est.temas) {
      const visto = (o.n + o.ineditas.length * veraFrac) / o.total;
      const pf = o.p + (1 - o.p) * 0.35 * visto;
      proj += o.w * pf;
    }
    const ritmoNec = L ? Math.ceil(ined / L) : ined;
    return { proj, veraFrac, ritmoNec, L };
  }
  function registrarHist(p, nota) {
    const v = Math.round(nota * 1000) / 10; p.hist = p.hist || {};
    if (p.hist[hoje()] === v) return;
    p.hist[hoje()] = v;
    const ks = Object.keys(p.hist).sort(); while (ks.length > 120) delete p.hist[ks.shift()];
    clearTimeout(registrarHist.t); registrarHist.t = setTimeout(salvarCfg, 1500);
  }
  function grafHist(p) {
    const pts = Object.entries(p.hist || {}).sort(([a], [z]) => a.localeCompare(z)).slice(-45);
    if (pts.length < 2) return el('p', { class: 'hint', style: 'margin:0', text: 'A evolução da nota prevista aparece aqui a partir do segundo dia de estudo com a prova configurada.' });
    const W = 560, H = 150, pl = 34, pr = 10, pt = 10, pb = 22;
    const corte = p.corte || 75;
    const ys = pts.map(([, v]) => v); const mn = Math.max(0, Math.floor((Math.min(...ys, corte) - 5) / 10) * 10), mx = Math.min(100, Math.ceil((Math.max(...ys, corte) + 5) / 10) * 10);
    const X = (i) => pl + (i * (W - pl - pr)) / (pts.length - 1); const Y = (v) => pt + ((mx - v) * (H - pt - pb)) / (mx - mn || 1);
    const grid = []; for (let g = mn; g <= mx; g += 10) grid.push(`<line x1="${pl}" x2="${W - pr}" y1="${Y(g)}" y2="${Y(g)}" class="pv-grid"/><text x="${pl - 6}" y="${Y(g) + 4}" text-anchor="end" class="pv-ax">${g}%</text>`);
    const d = pts.map(([, v], i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
    const pontos = pts.map(([dd, v], i) => `<g class="pv-pt"><circle cx="${X(i)}" cy="${Y(v)}" r="9" fill="transparent"/><circle cx="${X(i)}" cy="${Y(v)}" r="${i === pts.length - 1 ? 4.5 : 3}" class="pv-dot"/><title>${fmtCurto(dd)}: ${String(v).replace('.', ',')}%</title></g>`).join('');
    const box = document.createElement('div'); box.className = 'pv-graf';
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução da nota prevista, de ${ys[0]}% para ${ys[ys.length - 1]}%; nota de corte ${corte}%">${grid.join('')}
      <line x1="${pl}" x2="${W - pr}" y1="${Y(corte)}" y2="${Y(corte)}" class="pv-corte"/><text x="${W - pr}" y="${Y(corte) - 5}" text-anchor="end" class="pv-ax">corte ${corte}%</text>
      <path d="${d}" class="pv-linha"/>${pontos}
      <text x="${pl}" y="${H - 5}" class="pv-ax">${fmtCurto(pts[0][0])}</text><text x="${W - pr}" y="${H - 5}" text-anchor="end" class="pv-ax">${fmtCurto(pts[pts.length - 1][0])}</text></svg>`;
    return box;
  }
  function formProva(p) {
    const f = { data: p?.data || addDias(hoje(), 90), banca: p?.banca || 'ENARE', corte: p?.corte || 75, bancos: new Set(p?.bancos?.length ? p.bancos : bancosLista().map((b) => b.id)), ritmo: p?.ritmo || S.cfgG.metaDiaria || 20 };
    const iData = el('input', { type: 'date', id: 'pv-data', value: f.data, min: addDias(hoje(), 1) });
    const iBanca = el('select', { id: 'pv-banca' }, BANCAS.map((b) => el('option', { value: b, selected: b === f.banca, text: b })));
    const iCorte = el('input', { type: 'number', id: 'pv-corte', min: '40', max: '100', step: '1', value: String(f.corte), inputmode: 'numeric' });
    const iRitmo = el('select', { id: 'pv-ritmo' }, [10, 20, 30, 40, 50, 60, 80, 100].map((n) => el('option', { value: String(n), selected: n === f.ritmo, text: `${n} questões por dia` })));
    const chk = bancosLista().map((b) => { const c = el('input', { type: 'checkbox', checked: f.bancos.has(b.id) }); c.addEventListener('change', () => (c.checked ? f.bancos.add(b.id) : f.bancos.delete(b.id))); return el('label', { class: 'tema-opt' }, c, el('span', {}, bdot(b.id), b.titulo), el('span', { class: 'num', text: b.total })); });
    const salvar = async () => {
      const data = iData.value; const corte = Math.round(+iCorte.value);
      if (!data || data <= hoje()) { toast('Escolha uma data de prova a partir de amanhã.'); return; }
      if (!(corte >= 40 && corte <= 100)) { toast('A nota de corte precisa ficar entre 40% e 100%.'); return; }
      if (!f.bancos.size) { toast('Marque pelo menos um bloco que cai na prova.'); return; }
      const todos = f.bancos.size === S.bancos.length;
      S.cfgG.prova = { ...(S.cfgG.prova || {}), data, banca: iBanca.value, corte, ritmo: +iRitmo.value, bancos: todos ? null : [...f.bancos], dia: null };
      await salvarCfg(); PV.editar = false; toast('Prova salva. Seu plano de hoje está pronto.'); renderPlanoProva();
    };
    return el('div', { class: 'card pv-form' },
      el('h2', { text: p ? 'Editar a prova' : 'Qual é a sua prova?' }),
      el('p', { class: 'hint', text: 'Com a data e a nota de corte, o app estima sua nota hoje e monta um plano diário com base nos seus erros.' }),
      el('div', { class: 'pv-campos' },
        el('label', { class: 'sel', for: 'pv-data' }, 'Data da prova', iData),
        el('label', { class: 'sel', for: 'pv-banca' }, 'Banca', iBanca),
        el('label', { class: 'sel', for: 'pv-corte' }, 'Nota de corte (%)', iCorte),
        el('label', { class: 'sel', for: 'pv-ritmo' }, 'Tempo por dia', iRitmo)),
      el('p', { class: 'hint pv-obs', text: 'Use a nota de corte da última prova da sua banca e especialidade (veja o edital ou a lista de aprovados). Na dúvida, 75% é um alvo seguro para R+ de cirurgia.' }),
      el('div', {}, el('div', { class: 'eyebrow', style: 'margin-bottom:6px', text: 'Blocos que caem na prova' }), el('div', { class: 'temas pv-bancos' }, chk)),
      el('div', { class: 'actions' },
        el('button', { class: 'btn primary', onclick: salvar, text: p ? 'Salvar alterações' : 'Montar meu plano' }),
        p ? el('button', { class: 'btn', onclick: () => { PV.editar = false; renderPlanoProva(); }, text: 'Cancelar' }) : null,
        p ? el('button', { class: 'btn pv-tirar', onclick: async () => { if (!confirm('Remover a prova e o plano? O histórico da nota prevista também será apagado.')) return; S.cfgG.prova = null; await salvarCfg(); PV.editar = false; renderPlanoProva(); }, text: 'Remover prova' }) : null));
  }
  const pctTxt = (x) => `${Math.round(x * 100)}%`;
  function renderPlanoProva() {
    const v = $('#v-prova');
    const p = S.cfgG.prova;
    const head = el('div', { class: 'stats-head' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Aprovação' }), el('h1', { text: 'Previsão de nota e plano' })),
      p && !PV.editar ? el('button', { class: 'btn sm', onclick: () => { PV.editar = true; renderPlanoProva(); }, text: 'Editar prova' }) : null);
    if (!p || PV.editar || !p.data) { v.replaceChildren(head, formProva(p?.data ? p : null)); return; }
    const est = estimar(p); const corte = corteDe(p);
    const dias = difDias(hoje(), p.data);
    if (dias < 0) {
      v.replaceChildren(head, vazio('alvo', `A prova de ${fmtCurto(p.data)} já passou`, 'Cadastre a próxima prova para montar um novo plano.', el('button', { class: 'btn primary', onclick: () => { PV.editar = true; renderPlanoProva(); }, text: 'Cadastrar a próxima prova' })));
      return;
    }
    registrarHist(p, est.nota);
    const dia = planoHoje(p, est); const proj = projetar(p, est, dia);
    const gap = corte - est.nota;
    const conf = est.cobertura < 0.15 ? 'baixa' : est.cobertura < 0.5 ? 'média' : 'boa';
    const st = est.lo >= corte ? ['ok', 'Acima do corte'] : est.hi < corte ? ['bad', 'Abaixo do corte'] : ['mid', 'Na faixa do corte'];
    // cabeçalho: nota prevista
    const barra = el('div', { class: 'pv-escala', role: 'img', 'aria-label': `Nota prevista ${pctTxt(est.nota)}, faixa ${pctTxt(est.lo)} a ${pctTxt(est.hi)}; nota de corte ${pctTxt(corte)}` },
      el('div', { class: 'pv-faixa', style: `left:${est.lo * 100}%;width:${(est.hi - est.lo) * 100}%` }),
      el('div', { class: 'pv-agora', style: `left:${est.nota * 100}%` }),
      el('div', { class: 'pv-proj', style: `left:${proj.proj * 100}%`, title: `Projeção se cumprir o plano: ${pctTxt(proj.proj)}` }),
      el('div', { class: 'pv-cortel', style: `left:${corte * 100}%` }, el('span', { text: `corte ${pctTxt(corte)}` })));
    const topo = el('div', { class: 'hero pv-hero' },
      el('div', {},
        el('span', { class: 'eyebrow', text: `${p.banca} · ${fmtCurto(p.data)} · ${dias === 0 ? 'é hoje' : dias === 1 ? 'falta 1 dia' : `faltam ${dias} dias`}` }),
        el('div', { class: 'pv-nota' }, el('span', { class: 'num', text: pctTxt(est.nota) }), el('span', { class: 'pv-st ' + st[0], text: st[1] })),
        el('p', { text: `Nota prevista hoje, entre ${pctTxt(est.lo)} e ${pctTxt(est.hi)}. ${gap > 0 ? `Faltam cerca de ${Math.ceil(gap * 100)} pontos para o corte de ${pctTxt(corte)}.` : `Você está ${Math.floor(-gap * 100)} pontos acima do corte de ${pctTxt(corte)}.`} Se cumprir o plano, a projeção para o dia da prova é ${pctTxt(proj.proj)}.` }),
        barra,
        el('div', { class: 'pv-leg' }, el('span', {}, el('i', { class: 'pv-l-agora' }), 'Hoje'), el('span', {}, el('i', { class: 'pv-l-faixa' }), 'Faixa provável'), el('span', {}, el('i', { class: 'pv-l-proj' }), 'Projeção com o plano'), el('span', {}, el('i', { class: 'pv-l-corte' }), 'Nota de corte')),
        el('p', { class: 'pv-conf', text: `Confiança da previsão: ${conf} (${est.feitasQ} de ${est.totalQ} questões respondidas). Acertos no chute, com dúvida e com revisão atrasada valem menos.` })));
    // plano de hoje
    const restante = dia.itens.filter(([b, n]) => { const r = getResp(b, n); return !(r && diaLocal(r.em) === hoje()); });
    const goP = el('button', { class: 'btn primary', disabled: !restante.length, onclick: () => treinarFixa(restante.map(([b, n]) => ({ b: banco(b), n })), 'prova') }, restante.length ? `Fazer as ${restante.length} questões do plano` : 'Questões do plano feitas');
    const temasHoje = []; for (const [b, n] of dia.itens) { const t = temaDe(banco(b).porN.get(n)); const k = b + '|' + t; const o = temasHoje.find((x) => x.k === k) || (temasHoje.push({ k, b, t, n: 0 }), temasHoje[temasHoje.length - 1]); o.n++; }
    const passo = (num, titulo, sub, acao, feito) => el('div', { class: 'pv-passo' + (feito ? ' feito' : '') }, el('span', { class: 'pv-n num', text: feito ? '✓' : String(num) }), el('div', {}, el('b', { text: titulo }), el('small', { text: sub })), acao);
    const cardHoje = el('div', { class: 'card' },
      el('h2', { text: 'Plano de hoje' }),
      el('p', { class: 'hint', text: `Fase: ${dia.fase.nome}. ${dia.fase.txt}` }),
      el('div', { class: 'pv-passos' },
        passo(1, `Revisão espaçada: ${dia.rev} ${dia.rev === 1 ? 'questão' : 'questões'}`, dia.rev ? 'Erros que vencem hoje. Comece por aqui.' : 'Nada vencendo hoje.', dia.rev ? el('button', { class: 'btn sm', onclick: () => emDiaRapido(), text: 'Revisar' }) : null, !dia.rev),
        passo(2, `Flashcards: ${dia.cards} ${dia.cards === 1 ? 'cartão' : 'cartões'}`, dia.cards ? 'Os pontos-chave dos seus erros, em segundos cada.' : 'Cartões em dia.', dia.cards ? el('button', { class: 'btn sm', onclick: () => iniciarCards(filaCards(est.bs).todos), text: 'Revisar' }) : null, !dia.cards),
        passo(3, `Foco nos temas fracos: ${dia.itens.length} ${dia.itens.length === 1 ? 'questão' : 'questões'}`, `${dia.feitosPlano} de ${dia.itens.length} feitas hoje. ${temasHoje.slice(0, 4).map((x) => `${x.t} (${x.n})`).join(', ')}${temasHoje.length > 4 ? '…' : ''}`, goP, dia.itens.length > 0 && !restante.length),
        dia.fase.id !== 'base' ? passo(4, 'Simulado', dia.fase.id === 'final' ? 'Um simulado misto por dia no ritmo da prova.' : 'Um simulado misto por semana para treinar tempo.', el('button', { class: 'btn sm', onclick: () => go('simulados'), text: 'Montar' }), false) : null),
      el('p', { class: 'hint pv-obs', text: `Ritmo: ${dia.R} por dia. ${proj.L ? `Para ver todas as ${est.totalQ - est.feitasQ} inéditas até 7 dias antes da prova, seriam ${proj.ritmoNec} por dia${proj.ritmoNec > dia.Q ? `, mais do que o plano comporta hoje (${dia.Q}). O plano prioriza os temas mais cobrados e mais fracos.` : '.'}` : 'Na reta final, o plano usa só erros antigos.'}` }));
    // próximos 7 dias
    const sem = [];
    let ordem = dia.pri.map((x) => x.o); let rot = 0;
    for (let i = 1; i <= Math.min(7, Math.max(0, dias - 1)); i++) {
      const dd = addDias(hoje(), i);
      let revD = 0; for (const b of est.bs) for (const q of b.questoes) { const s = srsDe(getResp(b.id, q.n)); if (s && s.proxima === dd) revD++; }
      const cardsD = todosCards(est.bs).filter((x) => !x.st.susp && !x.st.novo && x.st.proxima === dd).length;
      const foco = ordem.length ? [0, 1].map((j) => ordem[(rot + j) % ordem.length]).filter((o, j, a) => a.indexOf(o) === j) : []; rot += 2;
      const fase = faseDe(dias - i);
      sem.push(el('div', { class: 'pv-dia' }, el('span', { class: 'pv-dd num', text: fmtCurto(dd) }),
        el('span', { class: 'pv-dc', text: `${revD} revisões · ${cardsD} cartões` }),
        el('span', { class: 'pv-df', text: fase.id === 'final' ? 'Reta final: simulado e erros' : 'Foco: ' + foco.map((o) => o.t).join(' e ') })));
    }
    const cardSem = sem.length ? el('div', { class: 'card' }, el('h2', { text: 'Próximos dias' }), el('p', { class: 'hint', text: 'As revisões já agendadas e os temas que o plano vai puxar. O plano se ajusta todo dia aos seus erros.' }), el('div', { class: 'pv-sem' }, sem)) : null;
    // nota por tema
    const ts = [...est.temas].sort((a, z) => (a.p - corte) * a.w - (z.p - corte) * z.w || a.p - z.p);
    const multi = est.bs.length > 1;
    const cardT = el('div', { class: 'card' },
      el('h2', { text: 'Nota estimada por tema' }),
      el('p', { class: 'hint', text: 'Do tema que mais tira pontos para o que menos tira (peso na prova × distância do corte). A linha marca a nota de corte.' }),
      el('div', { class: 'weak pv-temas' }, ts.slice(0, PV.verT).map((o) => {
        const pp = Math.round(o.p * 100); const n = o.erradas.length + o.ineditas.length;
        return el('div', { class: 'wrow' },
          el('span', { class: 'rank num', text: o.p >= corte ? '✓' : '!' }),
          el('div', { class: 'trow' }, el('span', { class: 'name' }, multi ? bdot(o.b.id) : null, (multi ? curto(o.b.titulo) + ' · ' : '') + o.t), el('span', { class: 'val num', text: `${pp}%` }),
            el('div', { class: 'meter pv-meter', role: 'img', 'aria-label': `${o.t}: estimativa ${pp}%, corte ${Math.round(corte * 100)}%` }, el('div', { class: 'hit ' + (o.p >= corte ? 'lvl-hi' : o.p >= corte - 0.15 ? 'lvl-mid' : 'lvl-lo'), style: `width:${pp}%` }), el('i', { class: 'pv-mk', style: `left:${corte * 100}%` })),
            el('span', { class: 'cov', text: `${o.n}/${o.total} respondidas · peso ${Math.round(o.w * 1000) / 10}% da prova${o.n < 3 ? ' · estimativa ainda incerta' : ''}` })),
          el('button', { class: 'btn sm', disabled: !n, onclick: () => { const err = [...o.erradas].sort((a, z) => errosDe(getResp(o.b.id, z)) - errosDe(getResp(o.b.id, a))); treinarFixa([...err, ...intercalar(o.b, o.ineditas)].slice(0, 20).map((x) => ({ b: o.b, n: x })), 'prova'); }, text: 'Treinar' }));
      })),
      ts.length > PV.verT ? el('button', { class: 'linkbtn pf-mais', onclick: () => { PV.verT += 12; renderPlanoProva(); }, text: `Mostrar mais (${ts.length - PV.verT} restantes)` }) : null);
    const cardH = el('div', { class: 'card' }, el('h2', { text: 'Evolução da nota prevista' }), grafHist(p));
    v.replaceChildren(head, topo, el('div', { class: 'cols' }, cardHoje, el('div', { style: 'display:grid;gap:16px' }, cardSem, cardH)), el('div', { style: 'margin-top:16px' }, cardT));
  }
  // faixa curta na tela inicial
  function faixaProva() {
    const p = S.cfgG.prova;
    if (!p?.data) return el('div', { class: 'pv-faixa-ini vazio' }, el('span', { text: 'Tem data de prova? Veja sua nota prevista e um plano diário até lá.' }), el('button', { class: 'linkbtn', onclick: () => go('prova'), text: 'Configurar prova' }));
    const dias = difDias(hoje(), p.data); if (dias < 0) return null;
    const est = estimar(p); const corte = corteDe(p);
    const cards = contaCardsHoje();
    return el('div', { class: 'pv-faixa-ini' },
      el('span', {}, el('b', { text: `${p.banca} em ${dias} ${dias === 1 ? 'dia' : 'dias'}` }), ` · nota prevista ${pctTxt(est.nota)} (corte ${pctTxt(corte)})`, cards ? ` · ${cards} flashcards hoje` : ''),
      el('button', { class: 'linkbtn', onclick: () => go('prova'), text: 'Ver plano de hoje' }));
  }

