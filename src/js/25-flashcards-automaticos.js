  // ---------- flashcards automáticos: cada questão errada vira um cartão curto com revisão espaçada própria ----------
  // estado em db `cartoes/<banco>__<n>` {banco,n,srs{etapa,proxima},reps,lapsos,ult,criado,susp}; sem db: localStorage
  const LFC = 'questr-cartoes';
  S.cards = new Map();
  const FC = { banco: '*', sessao: null, verso: false, ver: 30, filtro: 'hoje' };
  const loadCardsLocal = () => { try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(LFC) || '{}'))) S.cards.set(k, v); } catch {} };
  const fcNovosDia = () => S.cfgG.fcNovos ?? 20;
  // a pergunta do cartão: a última frase interrogativa do enunciado (ex.: "Qual a conduta mais adequada?")
  function perguntaDe(q) {
    const t = String(q.enunciado || '').replace(/\s+/g, ' ').trim();
    const fr = t.match(/[^.?!]*\?/g);
    let p = fr ? fr[fr.length - 1].trim() : '';
    if (!p || p.length < 12) { const m = t.match(/[^.!?]+[.!?:]?\s*$/); p = m ? m[0].trim() : t.slice(-160); }
    return p.length > 260 ? '…' + p.slice(-258) : p;
  }
  function rotuloCard(b, q) {
    const g = grupoClDe(b, q); if (g) return 'Classificação · ' + clNome(g);
    const a = regiaoDe(b, q); if (a) return 'Anatomia · ' + AN_REG[a];
    return temaDe(q);
  }
  // situação efetiva do cartão: um erro novo na questão depois da última revisão do cartão reinicia o cartão
  function estadoCard(b, q, r, c) {
    if (c?.susp) return { susp: true };
    if (c?.srs) {
      if (!r.acertou && (r.em || '') > (c.ult || '')) return { etapa: 0, proxima: addDias(diaLocal(r.em), 1), lapso: true };
      return { ...c.srs };
    }
    return { etapa: -1, proxima: addDias(diaLocal(r.em), r.acertou ? 0 : 1), novo: true };
  }
  // v67 (pedido do Miguel): flashcards retirados do app. Os cartões já salvos ficam guardados (e no backup), mas nada novo aparece.
  const FLASHCARDS_ATIVO = false;
  function todosCards(bs = S.bancos) {
    const out = [];
    if (!FLASHCARDS_ATIVO) return out;
    for (const b of bs) { if (b.gerado) continue; for (const q of b.questoes) {
      const r = getResp(b.id, q.n); if (!r || !errosDe(r)) continue;
      const k = key(b.id, q.n); const c = S.cards.get(k);
      out.push({ b, q, r, k, c, st: estadoCard(b, q, r, c) });
    } }
    return out;
  }
  const novosHoje = () => [...S.cards.values()].filter((c) => c.criado === hoje()).length;
  function filaCards(bs = S.bancos) {
    const h0 = hoje(); const xs = todosCards(bs).filter((x) => !x.st.susp && x.st.proxima <= h0);
    const rev = xs.filter((x) => !x.st.novo).sort((a, z) => a.st.proxima.localeCompare(z.st.proxima) || a.st.etapa - z.st.etapa);
    const vagas = Math.max(0, fcNovosDia() - novosHoje());
    // novos: mais erradas primeiro, depois as mais recentes
    const nov = xs.filter((x) => x.st.novo).sort((a, z) => errosDe(z.r) - errosDe(a.r) || (z.r.em || '').localeCompare(a.r.em || '')).slice(0, vagas);
    return { rev, nov, todos: [...rev, ...nov], novosEsperando: xs.filter((x) => x.st.novo).length - nov.length };
  }
  const contaCardsHoje = () => filaCards().todos.length;
  // intervalo de cada botão, para mostrar no próprio botão
  function agendaCard(st, nota) {
    const e0 = st.novo ? -1 : st.etapa;
    if (nota === 'denovo') return { etapa: 0, dias: 1 };
    if (nota === 'dificil') { const e = Math.max(0, e0); return { etapa: e, dias: Math.max(1, Math.round(INTERVALOS[e] / 2)) }; }
    const e = Math.min(INTERVALOS.length - 1, e0 + (nota === 'facil' ? 2 : 1) + (st.novo ? 1 : 0));
    return { etapa: e, dias: INTERVALOS[e] };
  }
  const fmtInt = (d) => (d < 30 ? `${d} d` : d < 365 ? `${Math.round(d / 30)} m` : `${Math.round(d / 365)} a`);
  async function salvarCard(k, c) {
    S.cards.set(k, c);
    if (S.db) { try { await S.db.doc('cartoes/' + k).set(c); } catch { toast('Não consegui salvar o cartão. Tente de novo.'); } }
    else saveLocalMap(LFC, S.cards);
  }
  async function avaliarCard(nota) {
    const ss = FC.sessao; const x = ss?.fila[ss.i]; if (!x || !FC.verso) return;
    const ag = agendaCard(x.st, nota);
    const ant = S.cards.get(x.k) || {};
    const c = { banco: x.b.id, n: x.q.n, srs: { etapa: ag.etapa, proxima: addDias(hoje(), ag.dias) }, reps: (ant.reps || 0) + 1, lapsos: (ant.lapsos || 0) + (nota === 'denovo' ? 1 : 0), ult: new Date().toISOString(), criado: ant.criado || hoje(), susp: false };
    salvarCard(x.k, c);
    ss.notas[nota] = (ss.notas[nota] || 0) + 1; ss.feitos++;
    // "De novo" volta uma vez no fim desta mesma sessão
    if (nota === 'denovo' && !ss.repetidos.has(x.k)) { ss.repetidos.add(x.k); ss.fila.push({ ...x, st: { etapa: 0, proxima: hoje() }, repete: true }); }
    ss.i++; FC.verso = false; renderFlash();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function pausarCard(x, susp) {
    const ant = S.cards.get(x.k) || { banco: x.b.id, n: x.q.n, criado: hoje(), reps: 0, lapsos: 0 };
    await salvarCard(x.k, { ...ant, susp });
    toast(susp ? 'Cartão pausado. Ele não entra mais nas revisões.' : 'Cartão de volta às revisões.');
  }
  function iniciarCards(fila) {
    if (!fila.length) { toast('Nenhum cartão para revisar agora.'); return; }
    FC.sessao = { fila: [...fila], i: 0, feitos: 0, notas: {}, repetidos: new Set() }; FC.verso = false;
    go('flashcards');
  }
  function caraCard(x, verso) {
    const { b, q, r } = x; const multi = S.bancos.length > 1;
    const corretaTxt = q.alternativas?.[q.gabarito] || '';
    const marcada = r.acertou ? null : r.marcada;
    const frente = el('div', { class: 'fc-frente' },
      el('div', { class: 'fc-meta' }, bdot(b.id), el('span', { text: `${multi ? curto(b.titulo) + ' · ' : ''}Q${q.n}` }), el('span', { class: 'fc-tag', text: rotuloCard(b, q) }),
        x.st.novo ? el('span', { class: 'fc-tag novo', text: 'Novo' }) : x.st.lapso || x.repete ? el('span', { class: 'fc-tag lapso', text: 'Errou de novo' }) : null),
      el('h2', { class: 'fc-sub', text: subDe(q) || temaDe(q) }),
      el('p', { class: 'fc-perg', text: perguntaDe(q) }),
      el('details', { class: 'fc-caso' }, el('summary', { text: 'Ver o caso da questão' }), el('p', { text: q.enunciado })));
    if (!verso) return el('div', { class: 'fc-card' }, frente, el('p', { class: 'fc-dica', text: 'Lembre a resposta e o ponto-chave antes de virar.' }));
    return el('div', { class: 'fc-card virado' }, frente,
      el('div', { class: 'fc-verso' },
        el('div', { class: 'fc-resp' }, el('span', { class: 'eyebrow', text: 'Resposta' }), el('p', {}, el('b', { text: q.gabarito + ') ' }), corretaTxt)),
        q.perola ? el('div', { class: 'block pearl' }, el('h3', { text: 'Ponto-chave' }), rich(q.perola)) : null,
        q.resumo ? el('div', { class: 'block resumo' }, el('h3', { text: 'Resumo' }), rich(q.resumo)) : null,
        q.pegadinhas ? el('details', { class: 'block trap fc-det' }, el('summary', { text: 'Pegadinha de prova' }), rich(q.pegadinhas)) : null,
        marcada && q.alternativas?.[marcada] ? el('p', { class: 'fc-erro' }, el('b', { text: 'Seu último erro: ' }), `${marcada}) ${q.alternativas[marcada]}`) : null,
        el('button', { class: 'linkbtn', onclick: () => abrirQuestao(b.id, q.n), text: 'Abrir a questão completa' })));
  }
  function renderFlash() {
    const v = $('#v-flashcards');
    const ss = FC.sessao;
    if (ss) {
      const x = ss.fila[ss.i];
      if (!x) { // fim da sessão
        const n = ss.notas; const lembrou = (n.lembrei || 0) + (n.facil || 0);
        const resta = contaCardsHoje();
        v.replaceChildren(el('div', { class: 'concl' }, ilus('check'), el('span', { class: 'eyebrow', text: 'Flashcards dos seus erros' }),
          el('h2', { text: 'Revisão de cartões concluída' }),
          el('div', { class: 'cnum' },
            el('div', {}, el('span', { class: 'num', text: String(ss.feitos) }), el('span', { text: 'respostas' })),
            el('div', {}, el('span', { class: 'num c-ok', text: String(lembrou) }), el('span', { text: 'lembrou' })),
            el('div', {}, el('span', { class: 'num c-bad', text: String(n.denovo || 0) }), el('span', { text: 'esqueceu' }))),
          el('p', { class: 'cmeta', text: 'Os cartões que você esqueceu voltam amanhã; os que lembrou se espaçam cada vez mais.' }),
          el('div', { class: 'actions', style: 'justify-content:center' },
            resta ? el('button', { class: 'btn primary', onclick: () => iniciarCards(filaCards().todos), text: `Mais ${resta} para hoje` }) : null,
            el('button', { class: 'btn' + (resta ? '' : ' primary'), onclick: () => { FC.sessao = null; renderFlash(); }, text: 'Ver todos os cartões' }),
            S.cfgG.prova?.data ? el('button', { class: 'btn', onclick: () => { FC.sessao = null; go('prova'); }, text: 'Voltar ao plano da prova' }) : null,
            el('button', { class: 'btn', onclick: () => { FC.sessao = null; go('inicio'); }, text: 'Voltar ao início' }))));
        return;
      }
      const total = ss.fila.length;
      const notas = FC.verso ? el('div', { class: 'fc-notas' }, [['denovo', 'De novo', 'Esqueci', '1'], ['dificil', 'Difícil', 'Lembrei com esforço', '2'], ['lembrei', 'Lembrei', 'Lembrei bem', '3'], ['facil', 'Fácil', 'Sabia de cara', '4']].map(([k, t, ttl, atalho]) =>
        el('button', { class: 'btn fc-n fc-' + k, title: `${ttl} (tecla ${atalho})`, onclick: () => avaliarCard(k) }, el('b', { text: t }), el('small', { text: fmtInt(agendaCard(x.st, k).dias) }))))
        : el('div', { class: 'fc-notas um' }, el('button', { class: 'btn primary fc-virar', onclick: () => { FC.verso = true; renderFlash(); }, text: 'Virar o cartão' }));
      v.replaceChildren(
        el('div', { class: 'fc-top' },
          el('button', { class: 'linkbtn', onclick: () => { FC.sessao = null; renderFlash(); }, text: '← Sair da revisão' }),
          el('span', { class: 'num', text: `${Math.min(ss.i + 1, total)} de ${total}` }),
          el('div', { class: 'mbar fc-prog', role: 'img', 'aria-label': `${ss.i} de ${total} cartões` }, el('div', { style: `width:${pct(ss.i, total)}%` }))),
        caraCard(x, FC.verso), notas,
        el('p', { class: 'fc-atalho', text: FC.verso ? 'Atalhos: 1 De novo · 2 Difícil · 3 Lembrei · 4 Fácil' : 'Atalho: Espaço ou Enter vira o cartão' }));
      return;
    }
    // painel dos cartões
    if (FC.banco !== '*' && !S.bancos.some((b) => b.id === FC.banco)) FC.banco = '*';
    const bs = FC.banco === '*' ? S.bancos : S.bancos.filter((b) => b.id === FC.banco);
    const todos = todosCards(bs); const fila = filaCards(bs);
    const ativos = todos.filter((x) => !x.st.susp);
    const firmes = ativos.filter((x) => !x.st.novo && x.st.etapa >= 3).length;
    const sel = el('select', { id: 'fc-banco' }, el('option', { value: '*', text: 'Todos os bancos', selected: FC.banco === '*' }), ...S.bancos.map((b) => el('option', { value: b.id, text: b.titulo, selected: b.id === FC.banco })));
    sel.addEventListener('change', () => { FC.banco = sel.value; FC.ver = 30; renderFlash(); });
    const head = el('div', { class: 'stats-head' },
      el('div', {}, el('span', { class: 'eyebrow', text: 'Revisão rápida' }), el('h1', { text: 'Flashcards dos seus erros' })),
      el('label', { class: 'sel', for: 'fc-banco', style: 'display:grid;gap:4px;font-size:13px;color:var(--ink-2);min-width:240px' }, 'Banco', sel));
    const kp = (val, label, sub) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: val }), el('span', { class: 'sub', text: sub }));
    const kpis = el('div', { class: 'kpis' },
      kp(String(fila.todos.length), 'Para hoje', `${fila.rev.length} revisões · ${fila.nov.length} novos`),
      kp(String(ativos.length), 'Cartões', 'um por questão que você errou'),
      kp(String(firmes), 'Já firmes', 'lembrou em 3+ revisões seguidas'),
      kp(String(todos.length - ativos.length), 'Pausados', 'fora das revisões'));
    if (!todos.length) {
      v.replaceChildren(head, kpis, vazio('caderno', 'Nenhum cartão ainda', 'Cada questão que você errar vira um cartão curto com a resposta e o ponto-chave. Eles voltam no dia certo, como a revisão espaçada.',
        el('button', { class: 'btn primary', onclick: () => go('inicio'), text: 'Resolver questões' })));
      return;
    }
    const novosSel = el('select', { 'aria-label': 'Cartões novos por dia' }, [10, 20, 30, 50, 100].map((n) => el('option', { value: String(n), selected: n === fcNovosDia(), text: `${n} novos por dia` })));
    novosSel.addEventListener('change', async () => { S.cfgG.fcNovos = +novosSel.value; await salvarCfg(); renderFlash(); });
    const go1 = el('button', { class: 'btn primary go', disabled: !fila.todos.length, onclick: () => iniciarCards(fila.todos) }); go1.append(el('span', { text: fila.todos.length ? `Revisar ${fila.todos.length} ${fila.todos.length === 1 ? 'cartão' : 'cartões'}` : 'Nada para hoje' })); go1.insertAdjacentHTML('beforeend', SETA);
    const proximo = ativos.filter((x) => x.st.proxima > hoje()).sort((a, z) => a.st.proxima.localeCompare(z.st.proxima))[0];
    const cardIni = el('div', { class: 'hero fc-hero' },
      el('div', {},
        el('span', { class: 'eyebrow', text: 'Hoje' }),
        el('h1', { text: fila.todos.length ? `${fila.todos.length} ${fila.todos.length === 1 ? 'cartão volta' : 'cartões voltam'} hoje.` : 'Cartões em dia.' }),
        el('p', { text: fila.todos.length ? 'Cada cartão mostra a pergunta da questão que você errou. Tente lembrar a resposta e o ponto-chave, vire e diga como foi. Leva segundos por cartão.' : (proximo ? `O próximo cartão volta ${fmtDia(proximo.st.proxima)}.` : 'Nenhum cartão agendado.') }),
        el('div', { class: 'hmeta' }, novosSel, fila.novosEsperando > 0 ? el('span', { text: `${fila.novosEsperando} novos esperando a vez nos próximos dias` }) : null)),
      el('div', { class: 'hcta' }, go1,
        fila.rev.length && fila.nov.length ? el('button', { class: 'btn sm', onclick: () => iniciarCards(fila.rev), text: `Só as revisões (${fila.rev.length})` }) : null));
    // lista
    const filtros = [['hoje', 'Para hoje'], ['todos', 'Todos'], ['firmes', 'Firmes'], ['pausados', 'Pausados']];
    const lista = FC.filtro === 'hoje' ? fila.todos : FC.filtro === 'firmes' ? ativos.filter((x) => !x.st.novo && x.st.etapa >= 3) : FC.filtro === 'pausados' ? todos.filter((x) => x.st.susp) : todos;
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quais cartões' }, ...filtros.map(([k, t]) => el('button', { 'aria-pressed': String(FC.filtro === k), onclick: () => { FC.filtro = k; FC.ver = 30; renderFlash(); }, text: t })));
    seg.style.gridTemplateColumns = 'repeat(4, auto)';
    const multi = bs.length > 1;
    const cardLista = el('div', { class: 'card' },
      el('h2', { text: 'Seus cartões' }),
      el('p', { class: 'hint', text: 'Um cartão por questão errada. Se você errar a questão de novo, o cartão volta para o começo da escada. Toque para estudar um cartão sozinho.' }),
      el('div', { class: 'pf-acoes' }, seg),
      lista.length ? el('div', { class: 'pf-list' }, lista.slice(0, FC.ver).map((x) => el('div', { class: 'fcl' },
        el('button', { class: 'pfq', onclick: () => iniciarCards([x]), title: 'Estudar este cartão' },
          el('span', { class: 'x num' }, `${errosDe(x.r)}×`, el('small', { text: 'erros' })),
          el('span', { class: 't' }, subDe(x.q) || temaDe(x.q), el('small', {}, bdot(x.b.id), `${multi ? curto(x.b.titulo) + ' · ' : ''}Q${x.q.n} · ${rotuloCard(x.b, x.q)}`)),
          el('span', { class: 'st ' + (x.st.susp ? '' : x.st.proxima <= hoje() ? 'ainda' : 'ok'), text: x.st.susp ? 'Pausado' : x.st.novo ? (x.st.proxima <= hoje() ? 'Novo' : 'Novo ' + fmtDia(x.st.proxima)) : x.st.proxima <= hoje() ? 'Hoje' : 'Volta ' + fmtDia(x.st.proxima) })),
        el('button', { class: 'iconbtn fc-pausa', title: x.st.susp ? 'Voltar às revisões' : 'Pausar este cartão', 'aria-label': x.st.susp ? 'Voltar às revisões' : 'Pausar este cartão', onclick: () => pausarCard(x, !x.st.susp), text: x.st.susp ? '↺' : '❙❙' }))))
        : el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: FC.filtro === 'hoje' ? 'Nada para hoje.' : 'Nenhum cartão neste filtro.' }),
      lista.length > FC.ver ? el('button', { class: 'linkbtn pf-mais', onclick: () => { FC.ver += 30; renderFlash(); }, text: `Mostrar mais (${lista.length - FC.ver} restantes)` }) : null);
    v.replaceChildren(head, cardIni, kpis, cardLista);
  }
  document.addEventListener('keydown', (e) => {
    if (S.view !== 'flashcards' || !FC.sessao || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (!FC.verso && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); FC.verso = true; renderFlash(); return; }
    const m = { '1': 'denovo', '2': 'dificil', '3': 'lembrei', '4': 'facil' }[e.key];
    if (FC.verso && m) { e.preventDefault(); avaliarCard(m); }
  });
