  // ---------- anatomia cirúrgica: recorte das questões de anatomia de todos os bancos ----------
  // curadoria por banco (n -> região); bancos novos caem na regra automática abaixo
  const AN_REG = { a: 'Artérias e irrigação', d: 'Drenagem venosa e linfática', n: 'Nervos e inervação', f: 'Fáscias, planos e relações', e: 'Embriologia e variações' };
  const AN_MAPA = {
    'cirurgia-vascular-2': { 2: 'a', 20: 'a', 66: 'a' },
    'cirurgia-estomago': { 1: 'a', 2: 'a', 3: 'a', 4: 'a', 5: 'd', 6: 'n', 7: 'n', 89: 'd', 118: 'f' },
    'cirurgia-colon-reto': { 1: 'a', 2: 'd', 3: 'a', 4: 'a', 5: 'n', 6: 'f', 7: 'f', 8: 'd', 9: 'f', 10: 'f', 137: 'f' },
    'cirurgia-pancreas': { 1: 'a', 2: 'd', 3: 'f', 4: 'e', 5: 'e', 6: 'e', 8: 'f', 10: 'f' },
    'tumores-pele-sarcomas': { 21: 'f', 22: 'f', 50: 'd', 97: 'd' },
  };
  function regiaoAuto(q) {
    const t = q.tema || ''; if (!/anatom/i.test(t.split(' — ')[0])) return null;
    const s = (subDe(q) || '') + ' ' + (q.enunciado || '').slice(0, 300);
    if (/fisiolog|secre[çt]|horm[ôo]n|motilidade|insufici[êe]ncia|somatostatina|gastrina|defesa da mucosa/i.test(subDe(q) || '')) return null;
    if (/embri|broto|anular|divisum|varia[çc]/i.test(s)) return 'e';
    if (/nerv|vag|inerva|plexo|simp[áa]tic/i.test(s)) return 'n';
    if (/venos|veia|linf|esta[çc][ãa]o/i.test(s)) return 'd';
    if (/art[ée]ri|irriga|arcada|pedículo|tronco cel/i.test(s)) return 'a';
    return 'f';
  }
  const regiaoDe = (b, q) => { const m = AN_MAPA[b.id]; return m ? (m[q.n] || null) : regiaoAuto(q); };
  const AN = { banco: '*', fonte: 'todas', qtd: 0, regiao: '*' };
  function dadosAN(bs) {
    const itens = [];
    for (const b of bs) for (const q of b.questoes) { const g = regiaoDe(b, q); if (g) itens.push({ b, q, g, r: getResp(b.id, q.n) }); }
    return itens;
  }
  function renderAnatomia() {
    const v = $('#v-anatomia');
    if (AN.banco !== '*' && !S.bancos.some((b) => b.id === AN.banco)) AN.banco = '*';
    const todos = dadosAN(S.bancos);
    const comAnat = S.bancos.filter((b) => todos.some((x) => x.b.id === b.id));
    const itens = AN.banco === '*' ? todos : todos.filter((x) => x.b.id === AN.banco);
    const multi = AN.banco === '*' && comAnat.length > 1;
    const sel = el('select', { id: 'an-banco' }, el('option', { value: '*', text: `Todos os bancos (${todos.length})`, selected: AN.banco === '*' }),
      ...comAnat.map((b) => el('option', { value: b.id, text: `${b.titulo} (${todos.filter((x) => x.b.id === b.id).length})`, selected: b.id === AN.banco })));
    sel.addEventListener('change', () => { AN.banco = sel.value; AN.regiao = '*'; renderAnatomia(); });
    const head = el('div', { class: 'stats-head' },
      el('div', {}, el('span', { class: 'eyebrow', text: 'Recorte de todos os bancos' }), el('h1', { text: 'Anatomia cirúrgica' })),
      el('label', { class: 'sel', for: 'an-banco', style: 'display:grid;gap:4px;font-size:13px;color:var(--ink-2);min-width:240px' }, 'Banco', sel));
    if (!todos.length) { v.replaceChildren(head, vazio('alvo', 'Nenhuma questão de anatomia encontrada', 'Quando um banco tiver questões de anatomia, elas aparecem aqui.')); return; }
    const resp = itens.filter((x) => x.r); const certas = resp.filter((x) => x.r.acertou); const ainda = resp.filter((x) => !x.r.acertou);
    const kp = (val, label, sub) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: val }), el('span', { class: 'sub', text: sub }));
    const kpis = el('div', { class: 'kpis' },
      kp(String(itens.length), 'Questões de anatomia', multi ? `em ${comAnat.length} bancos` : curto(banco(AN.banco)?.titulo || '')),
      kp(`${resp.length}`, 'Respondidas', `${itens.length - resp.length} inéditas`),
      kp(resp.length ? `${pct(certas.length, resp.length)}%` : '—', 'Acerto', resp.length ? `${certas.length} de ${resp.length} na última resposta` : 'responda para ver'),
      kp(String(ainda.length), 'Ainda erradas', 'a última resposta foi errada'));
    // treino
    const doRec = AN.regiao === '*' ? itens : itens.filter((x) => x.g === AN.regiao);
    const fontes = [['todas', 'Todas'], ['ineditas', 'Inéditas'], ['erradas', 'Ainda erradas']];
    const pool = AN.fonte === 'ineditas' ? doRec.filter((x) => !x.r) : AN.fonte === 'erradas' ? doRec.filter((x) => x.r && !x.r.acertou) : doRec;
    const segF = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quais questões' },
      ...fontes.map(([k, t]) => el('button', { 'aria-pressed': String(AN.fonte === k), onclick: () => { AN.fonte = k; renderAnatomia(); }, text: t })));
    segF.style.gridTemplateColumns = 'repeat(3, auto)';
    const qtds = [10, 20, 0].filter((n) => !n || n < pool.length);
    if (!qtds.includes(AN.qtd)) AN.qtd = 0;
    const nT = AN.qtd ? Math.min(AN.qtd, pool.length) : pool.length;
    const segQ = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quantas treinar' },
      ...qtds.map((n) => el('button', { 'aria-pressed': String(AN.qtd === n), onclick: () => { AN.qtd = n; renderAnatomia(); }, text: n ? String(n) : 'Todas' })));
    segQ.style.gridTemplateColumns = `repeat(${qtds.length}, auto)`;
    const regs = Object.keys(AN_REG).filter((k) => itens.some((x) => x.g === k));
    const selR = el('select', { id: 'an-reg', 'aria-label': 'Região' }, el('option', { value: '*', text: 'Todas as regiões', selected: AN.regiao === '*' }),
      ...regs.map((k) => el('option', { value: k, text: AN_REG[k], selected: AN.regiao === k })));
    selR.addEventListener('change', () => { AN.regiao = selR.value; renderAnatomia(); });
    const treinar = (lista) => {
      // erradas primeiro, depois inéditas, depois as já acertadas; embaralha dentro de cada grupo
      const peso = (x) => (!x.r ? 1 : x.r.acertou ? 2 : 0);
      const ord = [0, 1, 2].flatMap((p) => shuffle(lista.filter((x) => peso(x) === p)));
      treinarFixa(ord.map((x) => ({ b: x.b, n: x.q.n })), 'anatomia');
    };
    const cardT = el('div', { class: 'card' },
      el('h2', { text: 'Treinar anatomia' }),
      el('p', { class: 'hint', text: 'Monta uma lista só com as questões de anatomia. As erradas vêm primeiro, depois as inéditas. Respostas contam nas estatísticas e revisões normais.' }),
      el('div', { class: 'pf-acoes' }, el('label', { class: 'sel', for: 'an-reg', style: 'min-width:220px' }, selR)),
      el('div', { class: 'pf-acoes' }, segF),
      pool.length ? el('div', { class: 'pf-acoes' },
        el('button', { class: 'btn primary', onclick: () => treinarFixa(pickN(pool, nT).map((x) => ({ b: x.b, n: x.q.n })), 'anatomia'), text: `Treinar ${nT} ${nT === 1 ? 'questão' : 'questões'}` }),
        qtds.length > 1 ? segQ : null) : el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: AN.fonte === 'erradas' ? 'Nenhuma questão de anatomia ainda errada aqui.' : 'Você já respondeu todas as questões deste recorte.' }));
    function pickN(l, n) { const peso = (x) => (!x.r ? 1 : x.r.acertou ? 2 : 0); return [0, 1, 2].flatMap((p) => shuffle(l.filter((x) => peso(x) === p))).slice(0, n); }
    // desempenho por região
    const linha = (nome, l, dot, onT) => {
      const rs = l.filter((x) => x.r); const c = rs.filter((x) => x.r.acertou).length; const p = pct(c, rs.length);
      return el('div', { class: 'wrow an-wrow' },
        el('div', { class: 'trow' }, el('span', { class: 'name' }, dot, nome), el('span', { class: 'val num', text: rs.length ? `${p}%` : '—' }),
          el('div', { class: 'meter', role: 'img', 'aria-label': `${nome}: ${rs.length ? p + '% de acerto' : 'sem respostas'}` }, el('div', { class: 'hit ' + lvl(p), style: `width:${rs.length ? p : 0}%` })),
          el('span', { class: 'cov', text: `${l.length} questões · ${rs.length} respondidas · ${c} certas · ${l.length - rs.length} inéditas` })),
        el('button', { class: 'btn sm', onclick: onT, text: 'Treinar' }));
    };
    const cardR = el('div', { class: 'card' },
      el('h2', { text: 'Desempenho por região' }),
      el('p', { class: 'hint', text: 'Acerto pela última resposta de cada questão.' }),
      el('div', { class: 'weak' }, regs.map((k) => linha(AN_REG[k], itens.filter((x) => x.g === k), null, () => treinar(itens.filter((x) => x.g === k))))),
      multi ? el('h2', { text: 'Por banco', style: 'margin-top:8px' }) : null,
      multi ? el('div', { class: 'weak' }, comAnat.map((b) => linha(curto(b.titulo), itens.filter((x) => x.b.id === b.id), bdot(b.id), () => treinar(itens.filter((x) => x.b.id === b.id))))) : null);
    // lista agrupada por banco e região
    const st = (r) => !r ? ['ined', 'Inédita'] : r.acertou ? ['ok', 'Acertou'] : ['ainda', 'Errou'];
    const grupos = (AN.banco === '*' ? comAnat : comAnat.filter((b) => b.id === AN.banco)).map((b) => {
      const l = itens.filter((x) => x.b.id === b.id);
      return el('div', { class: 'an-banco' },
        el('h3', { class: 'an-bt' }, bdot(b.id), b.titulo, el('small', { text: ` · ${l.length} questões` })),
        Object.keys(AN_REG).filter((k) => l.some((x) => x.g === k)).map((k) => el('div', { class: 'an-reg' },
          el('span', { class: 'eyebrow', text: AN_REG[k] }),
          el('div', { class: 'pf-list' }, l.filter((x) => x.g === k).map((x) => {
            const [c, t] = st(x.r);
            return el('button', { class: 'pfq anq', onclick: () => abrirQuestao(x.b.id, x.q.n), title: 'Abrir a questão' },
              el('span', { class: 'x num an-n', text: `Q${x.q.n}` }),
              el('span', { class: 't' }, subDe(x.q) || temaDe(x.q), el('small', { text: temaDe(x.q) + (x.r && x.r.tentativas > 1 ? ` · ${x.r.acertos ?? 0}/${x.r.tentativas} acertos` : '') })),
              el('span', { class: 'st ' + c, text: t }));
          })))));
    });
    const cardL = el('div', { class: 'card' }, el('h2', { text: 'Questões de anatomia' }),
      el('p', { class: 'hint', text: 'Separadas por banco e região. Toque numa questão para abri-la.' }), ...grupos);
    v.replaceChildren(head, kpis, el('div', { class: 'cols pf-cols' }, cardT, cardR), cardL);
  }
