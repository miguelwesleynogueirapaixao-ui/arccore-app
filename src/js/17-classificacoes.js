  // ---------- classificações: recorte das questões sobre classificações, estadiamentos e escores de todos os bancos ----------
  const CL_TIPO = { c: 'Clínicas e de gravidade', m: 'Anatômicas e morfológicas', h: 'Histológicas e de risco tumoral', t: 'Estadiamento e ressecabilidade', e: 'Escores e critérios', p: 'Complicações pós-operatórias', o: 'Outras classificações' };
  // grupo -> [nome, tipo]; a ordem aqui é a ordem de exibição dentro de cada tipo
  const CL_GRUPO = {
    fontaine: ['Fontaine e Rutherford (DAP crônica)', 'c'], rutha: ['Rutherford (isquemia aguda)', 'c'], wifi: ['WIfI e GLASS', 'c'], ceap: ['CEAP', 'c'],
    forrest: ['Forrest', 'c'], hinchey: ['Hinchey', 'c'], cdif: ['Gravidade do C. difficile (IDSA/SHEA)', 'c'], atlanta: ['Atlanta revisada', 'c'],
    tasc: ['TASC II', 'm'], tvp: ['TVP proximal × distal', 'm'], johnson: ['Johnson (úlcera gástrica)', 'm'], borrmann: ['Borrmann', 'm'], paris: ['Paris / japonesa (tipo 0)', 'm'],
    siewert: ['Siewert e junção esofagogástrica', 'm'], roma: ['Marselha-Roma', 'm'], ipmn: ['IPMN (Kyoto 2024)', 'm'],
    lauren: ['Lauren', 'h'], haggitt: ['Pólipo maligno: Haggitt e Kikuchi', 'h'], gist: ['Risco do GIST', 'h'], tneg: ['TNE gástrico: tipos I, II e III', 'h'], oms: ['Graduação OMS dos neuroendócrinos', 'h'],
    tnmg: ['TNM gástrico (AJCC 8)', 't'], rcl: ['Classificação R', 't'], d1d2: ['Linfadenectomia D1 × D2 (JGCA)', 't'], lugano: ['Lugano (linfoma gástrico)', 't'],
    tnmc: ['TNM colorretal (AJCC 8)', 't'], tnmp: ['TNM do pâncreas (AJCC 8)', 't'], ressec: ['Ressecabilidade: NCCN e Katz', 't'],
    wells: ['Escore de Wells', 'e'], escpa: ['Escores de gravidade da pancreatite', 'e'], balthazar: ['Balthazar (índice tomográfico)', 'e'], amsterda: ['Critérios de Amsterdã', 'e'], fong: ['Escore de Fong', 'e'],
    isgps: ['Fístula e esvaziamento: ISGPS', 'p'],
    fitz: ['Fitzpatrick (fototipos)', 'c'], iuv: ['Índice ultravioleta (OMS)', 'c'],
    cbcform: ['Formas clínicas do CBC', 'm'], melform: ['Tipos clínico-histológicos do melanoma', 'm'],
    riscopele: ['Alto risco do CBC e do CEC (zona H, EADO)', 'h'], breslow: ['Breslow e Clark', 'h'], fnclcc: ['Gradação FNCLCC (sarcomas)', 'h'], dfsp: ['Alto risco do DFSP', 'h'],
    tnmcec: ['TNM do CEC cutâneo de cabeça e pescoço (AJCC 8)', 't'], tnmmel: ['TNM do melanoma (AJCC 8)', 't'], tnmsarc: ['TNM dos sarcomas (AJCC 8)', 't'],
    abcde: ['ABCDE (melanoma) e AEIOU (Merkel)', 'e'],
  };
  const clMap = (o) => { const m = {}; for (const [g, ns] of Object.entries(o)) for (const n of ns) m[n] = g; return m; };
  const CL_MAPA = {
    'cirurgia-vascular-2': clMap({ fontaine: [3, 6, 7, 8], wifi: [9, 10], tasc: [32, 33], rutha: [39, 40, 41, 42, 44, 49], ceap: [84, 85, 86, 87, 88, 89, 90, 91, 92], tvp: [106], wells: [108, 109] }),
    'cirurgia-estomago': clMap({ johnson: [15, 51], forrest: [32, 33, 34], lauren: [77], borrmann: [78], tnmg: [85, 86, 108], rcl: [87], d1d2: [89], paris: [109], siewert: [118, 119, 120], gist: [131], tneg: [138, 139, 140, 143], oms: [141], lugano: [150] }),
    'cirurgia-colon-reto': clMap({ hinchey: [26, 27], cdif: [44], haggitt: [62, 63, 64], amsterda: [84], tnmc: [100, 101, 102, 105], fong: [132] }),
    'cirurgia-pancreas': clMap({ escpa: [23, 24, 25, 32], atlanta: [26, 27, 28, 29, 44, 45], balthazar: [30], roma: [53], ipmn: [78, 80, 81, 83, 85], tnmp: [103, 104], ressec: [105, 106, 107], isgps: [119, 120, 121, 122, 123], oms: [127, 128] }),
    'tumores-pele-sarcomas': clMap({ fitz: [1], iuv: [114], cbcform: [19], melform: [70], riscopele: [22, 42], breslow: [77, 78, 79], fnclcc: [126], dfsp: [147], tnmcec: [46, 47, 48, 49], tnmmel: [80, 81, 82, 83, 84, 85, 86, 88], tnmsarc: [127, 143], abcde: [62, 69] }),
  };
  // banco novo sem curadoria: pega questões cujo subtema fala em classificação, estadiamento, escore ou critérios
  function grupoClAuto(q) {
    const s = subDe(q) || '';
    if (!/classifica|estadiamento|escore|score|crit[ée]rios? d|graus? |TNM|tipo [IV]+\b/i.test(s)) return null;
    return 'auto:' + s.replace(/^(classifica[çc][ãa]o|crit[ée]rios?|escore) (de |da |do |dos )?/i, '').trim();
  }
  const grupoClDe = (b, q) => { if (b.id === CLX.id) return q.clGrupo || grupoClAuto(q) || 'x:o:Outras'; const m = CL_MAPA[b.id]; return m ? (m[q.n] || null) : grupoClAuto(q); };
  const clNome = (g) => g.startsWith('auto:') ? g.slice(5) : g.startsWith('x:') ? g.slice(4) : (CL_GRUPO[g]?.[0] || g);
  const clTipo = (g) => g.startsWith('auto:') ? 'o' : g.startsWith('x:') ? (CL_TIPO[g[2]] ? g[2] : 'o') : (CL_GRUPO[g]?.[1] || 'o');
  const CL = { banco: '*', fonte: 'todas', qtd: 0, filtro: '*' };
  ORIGEM.classificacoes = { nome: 'Classificações', treino: 'Treino de classificações', de: 'classificações' };
  function dadosCL(bs) {
    const itens = [];
    for (const b of bs) for (const q of b.questoes) { const g = grupoClDe(b, q); if (g) itens.push({ b, q, g, t: clTipo(g), r: getResp(b.id, q.n) }); }
    return itens;
  }
  function renderClassif() {
    const v = $('#v-classificacoes');
    const foco = document.activeElement?.id === 'clx-txt' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    renderClassif0(v);
    if (foco) { const t = $('#clx-txt'); if (t) { t.focus(); try { t.setSelectionRange(foco[0], foco[1]); } catch {} } }
  }
  function renderClassif0(v) {
    if (CL.banco !== '*' && !S.bancos.some((b) => b.id === CL.banco)) CL.banco = '*';
    const todos = dadosCL(S.bancos);
    const comCl = S.bancos.filter((b) => todos.some((x) => x.b.id === b.id));
    const itens = CL.banco === '*' ? todos : todos.filter((x) => x.b.id === CL.banco);
    const multi = CL.banco === '*' && comCl.length > 1;
    const sel = el('select', { id: 'cl-banco' }, el('option', { value: '*', text: `Todos os bancos (${todos.length})`, selected: CL.banco === '*' }),
      ...comCl.map((b) => el('option', { value: b.id, text: `${b.titulo} (${todos.filter((x) => x.b.id === b.id).length})`, selected: b.id === CL.banco })));
    sel.addEventListener('change', () => { CL.banco = sel.value; CL.filtro = '*'; renderClassif(); });
    const head = el('div', { class: 'stats-head' },
      el('div', {}, el('span', { class: 'eyebrow', text: 'Recorte de todos os bancos' }), el('h1', { text: 'Classificações' })),
      el('div', { class: 'cl-hr' },
        el('label', { class: 'sel', for: 'cl-banco', style: 'display:grid;gap:4px;font-size:13px;color:var(--ink-2);min-width:240px' }, 'Banco', sel),
        el('button', { class: 'btn' + (CLX.aberto || CLX.job ? '' : ' primary'), 'aria-expanded': String(!!(CLX.aberto || CLX.job)), 'aria-controls': 'clx-card', onclick: () => { CLX.aberto = !CLX.aberto; renderClassif(); if (CLX.aberto) $('#clx-card')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, text: '+ Anexar questões' })));
    const anexar = CLX.aberto || CLX.job || CLX.erro || CLX.aviso ? cardAnexar() : null;
    if (!todos.length) { v.replaceChildren(head, anexar || '', vazio('alvo', 'Nenhuma questão de classificação encontrada', 'Quando um banco tiver questões sobre classificações, elas aparecem aqui.')); return; }
    // ordem: tipos na ordem de CL_TIPO, grupos na ordem de CL_GRUPO (automáticos no fim)
    const ordemG = Object.keys(CL_GRUPO);
    const gruposDe = (l) => [...new Set(l.map((x) => x.g))].sort((a, z) => (Object.keys(CL_TIPO).indexOf(clTipo(a)) - Object.keys(CL_TIPO).indexOf(clTipo(z))) || ((ordemG.indexOf(a) + 1 || 999) - (ordemG.indexOf(z) + 1 || 999)) || a.localeCompare(z));
    const tipos = Object.keys(CL_TIPO).filter((k) => itens.some((x) => x.t === k));
    const gs = gruposDe(itens);
    if (CL.filtro !== '*' && !(CL.filtro.startsWith('t:') ? tipos.includes(CL.filtro.slice(2)) : gs.includes(CL.filtro.slice(2)))) CL.filtro = '*';
    const resp = itens.filter((x) => x.r); const certas = resp.filter((x) => x.r.acertou); const ainda = resp.filter((x) => !x.r.acertou);
    const kp = (val, label, sub) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: val }), el('span', { class: 'sub', text: sub }));
    const kpis = el('div', { class: 'kpis' },
      kp(String(itens.length), 'Questões de classificação', `${gs.length} classificações${multi ? ` · ${comCl.length} bancos` : ''}`),
      kp(`${resp.length}`, 'Respondidas', `${itens.length - resp.length} inéditas`),
      kp(resp.length ? `${pct(certas.length, resp.length)}%` : '—', 'Acerto', resp.length ? `${certas.length} de ${resp.length} na última resposta` : 'responda para ver'),
      kp(String(ainda.length), 'Ainda erradas', 'a última resposta foi errada'));
    // treino
    const doRec = CL.filtro === '*' ? itens : CL.filtro.startsWith('t:') ? itens.filter((x) => x.t === CL.filtro.slice(2)) : itens.filter((x) => x.g === CL.filtro.slice(2));
    const fontes = [['todas', 'Todas'], ['ineditas', 'Inéditas'], ['erradas', 'Ainda erradas']];
    const pool = CL.fonte === 'ineditas' ? doRec.filter((x) => !x.r) : CL.fonte === 'erradas' ? doRec.filter((x) => x.r && !x.r.acertou) : doRec;
    const segF = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quais questões' },
      ...fontes.map(([k, t]) => el('button', { 'aria-pressed': String(CL.fonte === k), onclick: () => { CL.fonte = k; renderClassif(); }, text: t })));
    segF.style.gridTemplateColumns = 'repeat(3, auto)';
    const qtds = [10, 20, 0].filter((n) => !n || n < pool.length);
    if (!qtds.includes(CL.qtd)) CL.qtd = 0;
    const nT = CL.qtd ? Math.min(CL.qtd, pool.length) : pool.length;
    const segQ = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quantas treinar' },
      ...qtds.map((n) => el('button', { 'aria-pressed': String(CL.qtd === n), onclick: () => { CL.qtd = n; renderClassif(); }, text: n ? String(n) : 'Todas' })));
    segQ.style.gridTemplateColumns = `repeat(${qtds.length}, auto)`;
    const selF = el('select', { id: 'cl-filtro', 'aria-label': 'Classificação' }, el('option', { value: '*', text: 'Todas as classificações', selected: CL.filtro === '*' }),
      ...tipos.map((k) => el('optgroup', { label: CL_TIPO[k] },
        el('option', { value: 't:' + k, text: `${CL_TIPO[k]} (todas)`, selected: CL.filtro === 't:' + k }),
        ...gs.filter((g) => clTipo(g) === k).map((g) => el('option', { value: 'g:' + g, text: `${clNome(g)} (${itens.filter((x) => x.g === g).length})`, selected: CL.filtro === 'g:' + g })))));
    selF.addEventListener('change', () => { CL.filtro = selF.value; renderClassif(); });
    const peso = (x) => (!x.r ? 1 : x.r.acertou ? 2 : 0);
    const ordenar = (l) => [0, 1, 2].flatMap((p) => shuffle(l.filter((x) => peso(x) === p)));
    const treinar = (lista) => treinarFixa(ordenar(lista).map((x) => ({ b: x.b, n: x.q.n })), 'classificacoes');
    const cardT = el('div', { class: 'card' },
      el('h2', { text: 'Treinar classificações' }),
      el('p', { class: 'hint', text: 'Monta uma lista só com as questões de classificações, estadiamentos e escores. As erradas vêm primeiro, depois as inéditas. Respostas contam nas estatísticas e revisões normais.' }),
      el('div', { class: 'pf-acoes' }, el('label', { class: 'sel', for: 'cl-filtro', style: 'min-width:220px;max-width:100%' }, selF)),
      el('div', { class: 'pf-acoes' }, segF),
      pool.length ? el('div', { class: 'pf-acoes' },
        el('button', { class: 'btn primary', onclick: () => treinarFixa(ordenar(pool).slice(0, nT).map((x) => ({ b: x.b, n: x.q.n })), 'classificacoes'), text: `Treinar ${nT} ${nT === 1 ? 'questão' : 'questões'}` }),
        qtds.length > 1 ? segQ : null) : el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: CL.fonte === 'erradas' ? 'Nenhuma questão de classificação ainda errada aqui.' : 'Você já respondeu todas as questões deste recorte.' }));
    // desempenho por tipo e por banco
    const linha = (nome, l, dot, onT) => {
      const rs = l.filter((x) => x.r); const c = rs.filter((x) => x.r.acertou).length; const p = pct(c, rs.length);
      return el('div', { class: 'wrow an-wrow' },
        el('div', { class: 'trow' }, el('span', { class: 'name' }, dot, nome), el('span', { class: 'val num', text: rs.length ? `${p}%` : '—' }),
          el('div', { class: 'meter', role: 'img', 'aria-label': `${nome}: ${rs.length ? p + '% de acerto' : 'sem respostas'}` }, el('div', { class: 'hit ' + lvl(p), style: `width:${rs.length ? p : 0}%` })),
          el('span', { class: 'cov', text: `${l.length} questões · ${rs.length} respondidas · ${c} certas · ${l.length - rs.length} inéditas` })),
        el('button', { class: 'btn sm', onclick: onT, text: 'Treinar' }));
    };
    // classificações mais fracas (≥ 2 respondidas, abaixo de 70%)
    const fracas = gs.map((g) => { const l = itens.filter((x) => x.g === g); const rs = l.filter((x) => x.r); return { g, l, f: rs.length, p: pct(rs.filter((x) => x.r.acertou).length, rs.length) }; })
      .filter((o) => o.f >= 2 && o.p < 70).sort((a, z) => a.p - z.p || z.f - a.f).slice(0, 5);
    const cardR = el('div', { class: 'card' },
      el('h2', { text: 'Desempenho por tipo' }),
      el('p', { class: 'hint', text: 'Acerto pela última resposta de cada questão.' }),
      el('div', { class: 'weak' }, tipos.map((k) => linha(CL_TIPO[k], itens.filter((x) => x.t === k), null, () => treinar(itens.filter((x) => x.t === k))))),
      fracas.length ? el('h2', { text: 'Classificações mais fracas', style: 'margin-top:8px' }) : null,
      fracas.length ? el('div', { class: 'weak' }, fracas.map((o) => linha(clNome(o.g), o.l, null, () => treinar(o.l)))) : null,
      multi ? el('h2', { text: 'Por banco', style: 'margin-top:8px' }) : null,
      multi ? el('div', { class: 'weak' }, comCl.map((b) => linha(curto(b.titulo), itens.filter((x) => x.b.id === b.id), bdot(b.id), () => treinar(itens.filter((x) => x.b.id === b.id))))) : null);
    // lista agrupada por tipo e classificação
    const st = (r) => !r ? ['ined', 'Inédita'] : r.acertou ? ['ok', 'Acertou'] : ['ainda', 'Errou'];
    const lista = tipos.map((k) => {
      const gk = gs.filter((g) => clTipo(g) === k);
      return el('div', { class: 'an-banco' },
        el('h3', { class: 'an-bt' }, CL_TIPO[k], el('small', { text: ` · ${itens.filter((x) => x.t === k).length} questões` })),
        gk.map((g) => { const l = itens.filter((x) => x.g === g); const rs = l.filter((x) => x.r);
          return el('div', { class: 'an-reg' },
            el('div', { class: 'cl-gh' }, el('span', { class: 'eyebrow', text: clNome(g) }),
              el('span', { class: 'cl-gm', text: rs.length ? `${pct(rs.filter((x) => x.r.acertou).length, rs.length)}% · ${rs.length}/${l.length}` : `${l.length} inéditas` }),
              el('button', { class: 'linkbtn', onclick: () => treinar(l), text: 'Treinar' })),
            el('div', { class: 'pf-list' }, l.map((x) => {
              const [c, t] = st(x.r);
              return el('button', { class: 'pfq anq', onclick: () => abrirQuestao(x.b.id, x.q.n), title: 'Abrir a questão' },
                el('span', { class: 'x num an-n', text: `Q${x.q.n}` }),
                el('span', { class: 't' }, subDe(x.q) || temaDe(x.q), el('small', {}, multi ? bdot(x.b.id) : null, (multi ? curto(x.b.titulo) + ' · ' : '') + temaDe(x.q) + (x.r && x.r.tentativas > 1 ? ` · ${x.r.acertos ?? 0}/${x.r.tentativas} acertos` : ''))),
                el('span', { class: 'st ' + c, text: t }));
            })));
        }));
    });
    const cardL = el('div', { class: 'card' }, el('h2', { text: 'Questões por classificação' }),
      el('p', { class: 'hint', text: 'Separadas por tipo de classificação. Toque numa questão para abri-la.' }), ...lista);
    v.replaceChildren(head, ...(anexar ? [anexar] : []), kpis, el('div', { class: 'cols pf-cols' }, cardT, cardR), cardL);
  }
