  // ---------- recompensas: carreira (níveis), chama de dias seguidos, conquistas e surpresa a cada 10 questões ----------
  // tudo sai do progresso real: respostas, revisões firmes, flashcards, dias de estudo e a nota prevista.
  // persistido em config/geral.gm = {conq:{id:dia}, nivel, ult}; o retrato do início do dia fica no localStorage (questr-gm-dia).
  const LGM = 'questr-gm-dia';
  const GM = { log: [], seq: 0, seqB: new Map(), fila: [], recup: 0, ini: null, aberto: null };
  const NIVEIS = [
    { xp: 0, nome: 'Interno', curto: 'Int', txt: 'Primeiros passos no centro cirúrgico.' },
    { xp: 60, nome: 'Residente R1', curto: 'R1', txt: 'Já instrumenta e conhece o básico de cada tema.' },
    { xp: 250, nome: 'Residente R2', curto: 'R2', txt: 'Opera com supervisão: os temas centrais estão firmes.' },
    { xp: 550, nome: 'Residente R3', curto: 'R3', txt: 'Conduz o plantão e resolve as questões clássicas.' },
    { xp: 900, nome: 'R+ em Cirurgia', curto: 'R+', txt: 'Domina os detalhes que separam aprovados.' },
    { xp: 1400, nome: 'Cirurgião assistente', curto: 'Ass', txt: 'Raciocínio seguro mesmo nas pegadinhas.' },
    { xp: 2000, nome: 'Preceptor', curto: 'Prec', txt: 'Conhece o conteúdo a ponto de ensinar.' },
    { xp: 2700, nome: 'Chefe da Cirurgia', curto: 'Chefe', txt: 'O topo da carreira no ARCCORE.' },
  ];
  const CHAMAS = [3, 7, 14, 30, 60, 100];
  const gmCfg = () => (S.cfgG.gm && typeof S.cfgG.gm === 'object' ? S.cfgG.gm : (S.cfgG.gm = { conq: {}, nivel: null, ult: null }));
  // pontos de carreira: 1 por questão respondida, +2 se acertou, +2 se está firme na revisão (etapa 3+), +0,5 por revisão de flashcard (até 5 por cartão)
  function xpTotal() {
    let xp = 0; const bs = new Set(S.bancos.filter((b) => !b.gerado).map((b) => b.id));
    for (const r of S.resp.values()) {
      if (!bs.has(r.banco)) continue;
      xp += 1; if (r.acertou) xp += 2;
      const s = srsDe(r); if (r.acertou && (r.dominada || (s && s.etapa >= 3))) xp += 2;
    }
    for (const c of S.cards.values()) xp += Math.min(5, c.reps || 0) * 0.5;
    return Math.round(xp);
  }
  function nivelDe(xp) {
    let i = 0; while (i < NIVEIS.length - 1 && xp >= NIVEIS[i + 1].xp) i++;
    const a = NIVEIS[i], prox = NIVEIS[i + 1] || null;
    return { i, ...a, prox, falta: prox ? prox.xp - xp : 0, frac: prox ? (xp - a.xp) / (prox.xp - a.xp) : 1 };
  }
  const estudouHoje = () => (S.dias.get(hoje())?.feitas || 0) > 0;
  const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fo" d="M12 2.5c.6 3.2-1.2 4.9-2.9 6.8C7.4 11.2 6 13 6 15.6 6 19 8.7 21.5 12 21.5s6-2.5 6-5.9c0-2.4-1.2-4-2.3-5.3-.3 1.4-1 2.4-2 2.9.4-3.7-.6-7.3-1.7-10.7z"/><path class="fi" d="M12 13.2c-1.4 1.3-2.4 2.4-2.4 3.9a2.4 2.4 0 0 0 4.8 0c0-1.4-.9-2.6-2.4-3.9z"/></svg>';
  function chamaEl(seq, cls = '') {
    const s = document.createElement('span');
    const nivel = seq >= 30 ? 4 : seq >= 14 ? 3 : seq >= 7 ? 2 : seq >= 1 ? 1 : 0;
    s.className = `chama n${nivel}${seq && !estudouHoje() ? ' espera' : ''} ${cls}`.trim(); s.innerHTML = FLAME;
    return s;
  }

  // ---- conquistas ----
  const nomeB = (id) => curto(banco(id)?.titulo || id);
  function conq(id, nome, txt) {
    const g = gmCfg(); if (g.conq[id]) return false;
    g.conq[id] = hoje(); GM.fila.push({ id, nome, txt }); return true;
  }
  const CATALOGO = [
    { id: 'mao-firme', nome: 'Mão firme', txt: '5 acertos seguidos num mesmo banco' },
    { id: 'sangue-frio', nome: 'Sangue-frio', txt: '10 acertos seguidos' },
    { id: 'bisturi-afiado', nome: 'Bisturi afiado', txt: '8 ou mais acertos num bloco de 10' },
    { id: 'campo-limpo', nome: 'Campo limpo', txt: 'Bloco de 10 sem nenhum erro' },
    { id: 'segunda-chance', nome: 'Segunda chance', txt: 'Acertar 5 questões que você tinha errado, no mesmo dia' },
    { id: 'plantao-50', nome: 'Plantão de 12 horas', txt: '50 questões num dia' },
    { id: 'plantao-100', nome: 'Plantão de 24 horas', txt: '100 questões num dia' },
    { id: 'tema', nome: 'Tema dominado', txt: 'Todas as questões de um tema feitas, com 85% ou mais' },
    { id: 'banco50', nome: 'Meio banco', txt: 'Metade de um banco respondida' },
    { id: 'banco100', nome: 'Banco completo', txt: 'Todas as questões de um banco respondidas' },
    { id: 'em-dia', nome: 'Revisões em dia', txt: 'Zerar a fila de revisão espaçada' },
    { id: 'corte', nome: 'Acima do corte', txt: 'Nota prevista acima da nota de corte da sua prova' },
    ...CHAMAS.map((n) => ({ id: 'chama-' + n, nome: `Chama de ${n} dias`, txt: `${n} dias seguidos de estudo` })),
  ];
  const famDe = (id) => id.split(':')[0];

  // chamada a cada resposta nova do dia (fora dos quizzes de PDF), antes de contar o dia
  function gmResposta(q, b, acertou, ant) {
    if (banco(b)?.gerado) return;
    gmRetrato();
    GM.log.push({ b, n: q.n, t: temaDe(q), acertou, antes: ant ? ant.acertou : null });
    if (GM.log.length > 40) GM.log.shift();
    GM.seq = acertou ? GM.seq + 1 : 0;
    const sb = acertou ? (GM.seqB.get(b) || 0) + 1 : 0; GM.seqB.set(b, sb);
    if (sb === 5) conq('mao-firme:' + b, 'Mão firme', `5 acertos seguidos em ${nomeB(b)}.`);
    if (GM.seq === 10) conq('sangue-frio', 'Sangue-frio', '10 acertos seguidos, sem errar nenhuma.');
    if (ant && !ant.acertou && acertou && ++GM.recup === 5) conq('segunda-chance:' + hoje(), 'Segunda chance', '5 questões que você tinha errado, acertadas hoje.');
  }
  // retrato do início do dia: nota prevista e nota por tema, para medir o quanto subiu hoje
  function gmRetrato() {
    if (GM.ini?.dia === hoje()) return;
    try { const x = JSON.parse(localStorage.getItem(LGM) || 'null'); if (x?.dia === hoje()) { GM.ini = x; return; } } catch {}
    const est = estimar(S.cfgG.prova || null);
    GM.ini = { dia: hoje(), nota: est.nota, temas: Object.fromEntries(est.temas.map((o) => [o.b.id + '|' + o.t, Math.round(o.p * 1000) / 1000])) };
    try { localStorage.setItem(LGM, JSON.stringify(GM.ini)); } catch {}
  }
  // conquistas que dependem do estado acumulado: checadas ao fechar cada bloco
  function gmChecar(x) {
    const ult = GM.log.slice(-10); const ac = ult.filter((e) => e.acertou).length;
    if (ult.length === 10 && ac >= 8) conq('bisturi-afiado', 'Bisturi afiado', `${ac} de 10 acertos num bloco.`);
    if (ult.length === 10 && ac === 10) conq('campo-limpo', 'Campo limpo', 'Um bloco inteiro de 10 sem nenhum erro.');
    if (x.feitas >= 50) conq('plantao-50', 'Plantão de 12 horas', '50 questões num só dia.');
    if (x.feitas >= 100) conq('plantao-100', 'Plantão de 24 horas', '100 questões num só dia.');
    const sq = sequencia();
    for (const n of CHAMAS) if (sq >= n) conq('chama-' + n, `Chama de ${n} dias`, `${n} dias seguidos de estudo.`);
    const tocados = new Set(ult.map((e) => e.b + '|' + e.t));
    for (const b of S.bancos) {
      if (b.gerado || !ult.some((e) => e.b === b.id)) continue;
      const rb = resumoBanco(b);
      if (rb.feitas >= b.total / 2) conq('banco50:' + b.id, 'Meio banco', `Metade de ${nomeB(b.id)} respondida.`);
      if (rb.feitas >= b.total) conq('banco100:' + b.id, 'Banco completo', `Todas as ${b.total} questões de ${nomeB(b.id)}.`);
      const porT = new Map();
      for (const q of b.questoes) { const t = temaDe(q); if (!tocados.has(b.id + '|' + t)) continue; const o = porT.get(t) || porT.set(t, { n: 0, f: 0, c: 0 }).get(t); o.n++; const r = getResp(b.id, q.n); if (r) { o.f++; if (r.acertou) o.c++; } }
      for (const [t, o] of porT) if (o.n >= 5 && o.f === o.n && o.c / o.n >= 0.85) conq(`tema:${b.id}:${t}`, 'Tema dominado', `${t} (${nomeB(b.id)}): ${o.c} de ${o.n}.`);
    }
    const due = S.bancos.reduce((a, b) => a + (b.gerado ? 0 : devidas(b).length), 0);
    if (!due && S.resp.size >= 30) conq('em-dia:' + hoje(), 'Revisões em dia', 'Nenhuma revisão pendente na fila.');
    const p = S.cfgG.prova;
    if (p?.data && p.data >= hoje() && estimar(p).nota >= corteDe(p)) conq('corte:' + p.data, 'Acima do corte', `Sua nota prevista passou de ${p.corte || 75}% (${p.banca || 'sua prova'}).`);
  }

  // ---- a surpresa do bloco ----
  function gmBloco(x) {
    gmRetrato(); gmChecar(x);
    const g = gmCfg(); const xp = xpTotal(); const nv = nivelDe(xp);
    const subiu = g.nivel != null && nv.i > g.nivel;
    if (g.nivel == null || nv.i > g.nivel) g.nivel = nv.i;
    const novas = GM.fila.splice(0);
    const ult = GM.log.slice(-10); const ac = ult.filter((e) => e.acertou).length;
    const est = estimar(S.cfgG.prova || null);
    const ganho = GM.ini ? (est.nota - GM.ini.nota) * 100 : 0;
    const opcoes = [];
    if (ganho >= 0.05) opcoes.push('nota');
    const melhor = est.temas.map((o) => ({ o, d: o.p - (GM.ini?.temas?.[o.b.id + '|' + o.t] ?? o.p) })).filter((z) => z.d > 0.004).sort((a, z) => z.d - a.d)[0];
    if (melhor) opcoes.push('tema');
    if (nv.prox) opcoes.push('nivel');
    const errQ = ult.filter((e) => !e.acertou).map((e) => banco(e.b)?.porN.get(e.n)).filter((q) => q?.perola);
    if (errQ.length) opcoes.push('perola');
    if (ult.length >= 10) opcoes.push('bloco');
    if (sequencia() >= 2) opcoes.push('chama');
    let tipo = subiu ? 'subiu' : novas.length ? 'conq' : null;
    if (!tipo) { const pool = opcoes.filter((o) => o !== g.ult); const lista = pool.length ? pool : opcoes; tipo = lista[Math.floor(Math.random() * lista.length)] || 'bloco'; }
    g.ult = tipo;
    clearTimeout(gmBloco.t); gmBloco.t = setTimeout(salvarCfg, 800);
    mostrarRecompensa({ tipo, x, nv, xp, novas, ac, n: ult.length, est, ganho, melhor, errQ });
    atualizarChama();
  }
  function fmtP(v) { return (Math.round(v * 10) / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function barraNivel(nv, xp) {
    return el('div', { class: 'rw-nv' },
      el('div', { class: 'rw-nvl' }, el('b', { text: nv.nome }), el('span', { class: 'mut num', text: nv.prox ? `${xp} pts · faltam ${nv.falta} para ${nv.prox.nome}` : `${xp} pts · topo da carreira` })),
      el('div', { class: 'rw-bar', role: 'img', 'aria-label': `${Math.round(nv.frac * 100)}% do caminho até o próximo nível` }, el('i', { style: `width:${Math.max(3, Math.round(nv.frac * 100))}%` })));
  }
  function mostrarRecompensa(o) {
    const { tipo, x, nv, xp } = o;
    let eyebrow = `Bloco de 10 fechado · ${x.feitas} hoje`, titulo = '', corpo = [];
    const seq = sequencia();
    if (tipo === 'subiu') {
      eyebrow = 'Promoção'; titulo = `Você agora é ${nv.nome}`;
      corpo = [el('p', { text: nv.txt + (nv.prox ? ` Próximo degrau: ${nv.prox.nome}.` : '') }),
        o.novas.length ? el('p', { class: 'rw-mais' }, el('b', { text: o.novas.length > 1 ? `E ${o.novas.length} conquistas: ` : 'E uma conquista: ' }), o.novas.slice(0, 3).map((c) => c.nome).join(', ') + '.') : null];
    } else if (tipo === 'conq') {
      eyebrow = o.novas.length > 1 ? `${o.novas.length} conquistas novas` : 'Conquista cirúrgica';
      titulo = o.novas[0].nome;
      corpo = o.novas.slice(0, 3).map((c, i) => el('p', { class: i ? 'rw-mais' : '' }, i ? el('b', { text: c.nome + ': ' }) : null, c.txt));
    } else if (tipo === 'nota') {
      eyebrow = S.cfgG.prova?.data ? 'Nota prevista para a prova' : 'Nota prevista';
      titulo = `+${fmtP(o.ganho)} ponto${o.ganho >= 1.95 ? 's' : ''} hoje`;
      const a = GM.ini.nota * 100, b = o.est.nota * 100; const corte = S.cfgG.prova?.data ? (S.cfgG.prova.corte || 75) : null;
      corpo = [el('div', { class: 'rw-nota' },
        el('div', {}, el('span', { class: 'mut', text: 'Início do dia' }), el('b', { class: 'num', text: fmtP(a) + '%' })),
        el('span', { class: 'rw-seta', 'aria-hidden': 'true', text: '→' }),
        el('div', {}, el('span', { class: 'mut', text: 'Agora' }), el('b', { class: 'num rw-up', text: fmtP(b) + '%' }))),
        corte ? el('p', { class: 'mut', text: b >= corte ? `Acima do corte de ${corte}%. Agora é manter.` : `Faltam ${fmtP(corte - b)} pontos para o corte de ${corte}%.` }) : null];
    } else if (tipo === 'tema') {
      const m = o.melhor; eyebrow = 'Tema que mais subiu hoje'; titulo = m.o.t;
      corpo = [el('p', { text: `Domínio estimado em ${nomeB(m.o.b.id)}: ${Math.round((GM.ini.temas[m.o.b.id + '|' + m.o.t] ?? m.o.p) * 100)}% → ${Math.round(m.o.p * 100)}%.` })];
    } else if (tipo === 'nivel') {
      eyebrow = 'Sua carreira'; titulo = nv.prox ? `${nv.falta} pontos para ${nv.prox.nome}` : nv.nome;
      corpo = [el('p', { class: 'mut', text: 'Acerto vale 3 pontos e questão firme na revisão vale mais 2. Revisar erros é o caminho mais rápido.' })];
    } else if (tipo === 'perola') {
      const q = o.errQ[Math.floor(Math.random() * o.errQ.length)];
      eyebrow = 'Pérola para fixar'; titulo = subDe(q) || temaDe(q);
      corpo = [el('p', { class: 'rw-perola', text: q.perola }), el('p', { class: 'mut', text: 'Veio de uma questão que você errou neste bloco. Ela já virou flashcard.' })];
    } else if (tipo === 'chama') {
      const prox = CHAMAS.find((n) => n > seq);
      eyebrow = 'Sequência de estudo'; titulo = `${seq} dias seguidos`;
      corpo = [el('p', { text: prox ? `Mais ${prox - seq} ${prox - seq === 1 ? 'dia' : 'dias'} e a chama chega a ${prox}.` : 'Chama no nível máximo. Não deixe apagar.' })];
    } else {
      eyebrow = 'Bloco de 10 fechado'; titulo = `${o.ac} de ${o.n} acertos`;
      const porT = new Map(); for (const e of GM.log.slice(-10)) { const z = porT.get(e.t) || porT.set(e.t, { f: 0, c: 0 }).get(e.t); z.f++; if (e.acertou) z.c++; }
      const top = [...porT].sort((a, z) => z[1].c - a[1].c || a[1].f - z[1].f)[0];
      corpo = [el('div', { class: 'rw-dots', role: 'img', 'aria-label': `${o.ac} acertos em ${o.n}` }, GM.log.slice(-10).map((e) => el('i', { class: e.acertou ? 'ok' : 'bad' }))),
        top && top[1].c ? el('p', { class: 'mut', text: `Melhor tema do bloco: ${top[0]} (${top[1].c}/${top[1].f}).` }) : null];
    }
    const icone = tipo === 'chama' ? chamaEl(seq, 'rw-ic') : (() => { const s = document.createElement('span'); s.className = 'rw-ic rw-' + tipo; s.innerHTML = RW_IC[tipo] || RW_IC.bloco; return s; })();
    document.querySelector('.rw')?.remove();
    const fechar = () => { card.classList.add('sai'); setTimeout(() => card.remove(), 220); clearTimeout(GM.aberto); };
    const card = el('div', { class: 'rw' + (tipo === 'subiu' || tipo === 'conq' ? ' grande' : ''), role: 'status', 'aria-live': 'polite' },
      el('div', { class: 'rw-h' }, icone, el('div', { class: 'rw-tt' }, el('span', { class: 'eyebrow', text: eyebrow }), el('h3', { text: titulo })),
        el('button', { class: 'iconbtn rw-x', 'aria-label': 'Fechar', onclick: fechar, text: '×' })),
      ...corpo.filter(Boolean), barraNivel(nv, xp),
      el('div', { class: 'rw-pe' }, el('button', { class: 'linkbtn', onclick: () => { fechar(); abrirCarreira(); }, text: 'Ver conquistas' }),
        el('span', { class: 'mut', text: seq ? `Chama: ${seq} ${seq === 1 ? 'dia' : 'dias'}` : '' })));
    card.addEventListener('mouseenter', () => clearTimeout(GM.aberto));
    card.addEventListener('mouseleave', () => { GM.aberto = setTimeout(fechar, 4000); });
    document.body.append(card);
    GM.aberto = setTimeout(fechar, tipo === 'subiu' || tipo === 'conq' ? 11000 : 8000);
  }
  const RW_IC = {
    subiu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.3 6.8 19l1-5.8-4.2-4.1 5.8-.8z"/></svg>',
    conq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/><path d="m9.5 9 1.8 1.8L14.8 7.5"/></svg>',
    nota: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
    tema: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    nivel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4v-5h4v-5h4V5h4"/></svg>',
    perola: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><path d="M9.5 9.5a3 3 0 0 1 3-1.5"/></svg>',
    bloco: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 12 3 3 5-6"/></svg>',
  };

  // ---- carreira: nível, chama e todas as conquistas ----
  function abrirCarreira() {
    document.querySelector('.tour-bg')?.remove();
    document.querySelector('.rw')?.remove();
    const g = gmCfg(); const xp = xpTotal(); const nv = nivelDe(xp); const seq = sequencia();
    const tem = Object.keys(g.conq || {});
    const fechar = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') fechar(); };
    const proxChama = CHAMAS.find((n) => n > seq);
    const caixa = el('div', { class: 'tour gm-car', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gm-t' },
      el('div', { class: 'gm-top' }, chamaEl(seq, 'gm-ch'),
        el('div', {}, el('span', { class: 'eyebrow', text: 'Sua carreira' }), el('h2', { id: 'gm-t', text: nv.nome }),
          el('p', { class: 'mut', text: seq ? `${seq} ${seq === 1 ? 'dia seguido' : 'dias seguidos'} de estudo${estudouHoje() ? '' : '. Estude hoje para não apagar a chama'}${proxChama && estudouHoje() ? `. Próxima marca: ${proxChama} dias` : ''}.` : 'Responda uma questão hoje para acender a chama.' }))),
      barraNivel(nv, xp),
      el('ol', { class: 'gm-niveis' }, NIVEIS.map((n, i) => el('li', { class: i < nv.i ? 'feito' : i === nv.i ? 'atual' : '' }, el('b', { text: n.curto }), el('span', { text: n.nome })))),
      el('div', { class: 'gm-cq' }, el('span', { class: 'eyebrow', text: `Conquistas · ${tem.length}` }),
        el('ul', {}, [...CATALOGO].sort((a, z) => Number(tem.some((k) => famDe(k) === z.id)) - Number(tem.some((k) => famDe(k) === a.id))).map((c) => {
          const ganhas = tem.filter((k) => famDe(k) === c.id);
          const det = ganhas.length > 1 ? ` · ${ganhas.length} vezes` : '';
          const sub = ganhas.length && c.id === 'tema' ? ganhas.slice(-2).map((k) => k.split(':').slice(2).join(':')).join(', ') : ganhas.length && /^(mao-firme|banco50|banco100)$/.test(c.id) ? ganhas.map((k) => nomeB(k.split(':')[1])).join(', ') : c.txt;
          return el('li', { class: ganhas.length ? 'ok' : '' }, el('b', { text: c.nome + det }), el('span', { text: sub }));
        }))),
      el('div', { class: 'tnav' }, el('span', { class: 'mut', style: 'flex:1;font-size:12.5px', text: 'Pontos: 1 por questão, +2 se acertou, +2 se firme na revisão, +0,5 por flashcard revisado.' }),
        el('button', { class: 'btn primary', id: 'gm-ok', onclick: fechar, text: 'Fechar' })));
    const bg = el('div', { class: 'tour-bg', onclick: (e) => { if (e.target === bg) fechar(); } }, caixa);
    document.body.append(bg); document.addEventListener('keydown', esc); $('#gm-ok').focus({ preventScroll: true }); caixa.scrollTop = 0;
  }
  function atualizarChama() {
    const bt = $('#gm-btn'); if (!bt || !S.bancos.length) return;
    const seq = sequencia(); const nv = nivelDe(xpTotal());
    bt.replaceChildren(chamaEl(seq), el('b', { class: 'num', text: String(seq) }), el('span', { class: 'gm-nv', text: nv.curto }));
    const t = `${seq} ${seq === 1 ? 'dia seguido' : 'dias seguidos'} de estudo${seq && !estudouHoje() ? ' (estude hoje para manter)' : ''} · ${nv.nome}. Toque para ver conquistas.`;
    bt.title = t; bt.setAttribute('aria-label', t);
  }
  $('#gm-btn')?.addEventListener('click', abrirCarreira);

