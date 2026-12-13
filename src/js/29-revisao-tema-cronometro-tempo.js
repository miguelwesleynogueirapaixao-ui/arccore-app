  // ---------- v45: escolher o tema da revisão numa busca, cronômetro da revisão e tempo de uso ----------
  // Ao tocar na revisão (Agenda), abre uma busca com o nome do tema; o tema escolhido vira a fonte única das 10 questões.
  function opcoesRev(q) {
    const ws = semAc(q).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length >= 2);
    const ops = [];
    const add = (b, t, sub, rot, extra, qs) => { if (qs.length) ops.push({ b, liga: { b: b.id, t, ...(sub ? { s: sub } : {}) }, rot, extra, n: qs.length, err: qs.filter((x) => { const r = getResp(b.id, x.n); return r && !r.acertou; }).length, pdf: !!b.gerado }); };
    for (const b of S.gerados) {
      if (!b.questoes?.length) continue;
      add(b, '*', '', b.titulo, 'Quiz de PDF · quiz inteiro', b.questoes);
      for (const t of [...new Set(b.questoes.map(temaDe))]) add(b, t, '', t, `Quiz de PDF · ${b.titulo}`, b.questoes.filter((x) => temaDe(x) === t));
    }
    for (const b of S.bancos) {
      const ts = new Map();
      for (const x of b.questoes) { const t = temaDe(x); const sb = subDe(x); if (!ts.has(t)) ts.set(t, new Map()); if (sb) ts.get(t).set(sb, (ts.get(t).get(sb) || 0) + 1); }
      for (const [t, subs] of ts) {
        add(b, t, '', t, curto(b.titulo) + ' · bloco inteiro', b.questoes.filter((x) => temaDe(x) === t));
        for (const sb of subs.keys()) add(b, t, sb, sb, `${curto(b.titulo)} · ${t}`, b.questoes.filter((x) => temaDe(x) === t && subDe(x) === sb));
      }
    }
    if (!ws.length) return ops.filter((o) => o.pdf).slice(0, 40);
    for (const o of ops) { const txt = semAc(`${o.rot} ${o.extra}`); const nr = semAc(o.rot); o.sc = ws.filter((w) => txt.includes(w)).length + ws.filter((w) => nr.includes(w)).length * 0.5 + (o.pdf ? 0.3 : 0); o.todas = ws.every((w) => txt.includes(w)); }
    const boas = ops.filter((o) => o.todas);
    return (boas.length ? boas : ops.filter((o) => o.sc >= 1)).sort((a, z) => z.sc - a.sc || z.n - a.n).slice(0, 40);
  }
  function escolherRev(id) {
    const x = cronoHoje(); const it = x.revs.find((y) => y.t.id === id);
    if (!it) { toast('Essa revisão não está para hoje: ela já foi feita ou ainda não venceu.'); return; }
    const t = it.t; const pg = progRev(t, it.r.k);
    document.querySelector('.tour-bg.rvp')?.remove();
    const fechar = () => bg.remove();
    const inp = el('input', { type: 'search', class: 'cr-in', id: 'rvp-q', value: t.nome, placeholder: 'Buscar tema: quiz de PDF, bloco ou subtema…', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Buscar o tema da revisão' });
    const lista = el('div', { class: 'rvp-lista', role: 'listbox', 'aria-label': 'Temas encontrados' });
    const desenhar = () => {
      const ops = opcoesRev(inp.value);
      lista.replaceChildren(...(ops.length ? ops.map((o) => el('button', { class: 'rvp-op' + (t.liga && t.liga.b === o.liga.b && t.liga.t === o.liga.t && (t.liga.s || '') === (o.liga.s || '') ? ' atual' : ''), type: 'button', role: 'option', onclick: () => usar(o) },
        el('span', { class: 'rvp-t' }, el('b', { text: o.rot }), el('small', {}, bdot(o.b.id), o.extra)),
        el('span', { class: 'rvp-n num', text: `${Math.min(10, o.n)} de ${o.n}` }))) : [el('p', { class: 'hint', text: 'Nada encontrado. Tente uma palavra só, por exemplo "parótida".' })]));
    };
    const usar = async (o) => {
      const c = S.cfgG.crono; const tt = c?.temas?.find((z) => z.id === id); if (!tt) return;
      tt.liga = o.liga; delete tt.sess; // bloco novo e limpo
      await salvarCfg(); fechar();
      iniciarRevTema(id, x.revs.map((y) => y.t.id).filter((z) => z !== id));
    };
    let tmr = null; inp.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(desenhar, 120); });
    const caixa = el('div', { class: 'tour rvp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rvp-h' },
      el('span', { class: 'eyebrow', text: `Revisão ${it.r.k + 1} de ${x.c.intervalos.length}` }),
      el('h2', { id: 'rvp-h', text: t.nome }),
      pg && pg.feitas < pg.total ? el('div', { class: 'rvp-cont' }, el('span', { text: `Revisão em andamento: ${pg.feitas} de ${pg.total} resolvidas · ${fmtT(t.sess?.seg || 0)}` }), el('button', { class: 'btn sm primary', onclick: () => { fechar(); iniciarRevTema(id); }, text: 'Continuar' })) : null,
      resumosDoTema(t).length ? el('div', { class: 'rvp-cont rz-rvp' }, el('span', { text: `Revisão rápida em PDF: ${resumosDoTema(t)[0].titulo}` }), el('button', { class: 'btn sm', onclick: () => { fechar(); abrirResumo(resumosDoTema(t)[0].id); }, text: 'Ler resumo' })) : null,
      el('p', { class: 'hint', text: 'Escolha o tema da revisão. Abrem 10 questões dele, sem as marcações de antes, e o cronômetro conta o tempo.' }),
      inp, lista,
      el('div', { class: 'tnav' }, el('span', { style: 'flex:1' }), el('button', { class: 'btn', onclick: fechar, text: 'Fechar' })));
    const bg = el('div', { class: 'tour-bg rvp', onclick: (e) => { if (e.target === bg) fechar(); } }, caixa);
    bg.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
    document.body.append(bg); desenhar();
    setTimeout(() => { try { inp.focus({ preventScroll: true }); inp.select(); } catch {} }, 30);
  }
  function escolherRevDia() {
    const x = cronoHoje(); if (!x.revs.length) { toast('Nenhuma revisão do cronograma para hoje.'); return; }
    const ids = x.revs.map((y) => y.t.id);
    abrirRevDireto(ids[0], ids.slice(1));
  }
  // v59: no dia da revisão, um toque abre direto as 10 questões do tema (sem passar pela busca).
  // A busca só aparece se o tema ainda não tem questões no app, ou pelo botão "Trocar tema".
  function temFonteRev(id) {
    const it = cronoHoje().revs.find((y) => y.t.id === id); if (!it) return false;
    return !!sessRev(it.t, it.r.k) || questoesDoTema(it.t).length > 0;
  }
  function abrirRevDireto(id, fila) {
    const x = cronoHoje();
    if (!fila) fila = x.revs.map((y) => y.t.id).filter((z) => z !== id);
    if (temFonteRev(id)) iniciarRevTema(id, fila.filter(temFonteRev));
    else { go('cronograma'); escolherRev(id); }
  }
  // cronômetro da revisão: conta enquanto a questão está na tela; toque para pausar
  function relogioRev() {
    const R = S.revDia;
    return el('button', { class: 'rv-relogio num' + (R.pausa ? ' pausado' : ''), id: 'rv-relogio', type: 'button', title: R.pausa ? 'Retomar o cronômetro' : 'Pausar o cronômetro', 'aria-label': 'Cronômetro da revisão', onclick: () => { R.pausa = !R.pausa; salvarTempoRev(); renderQuiz(); }, text: `${R.pausa ? '▶' : '⏱'} ${fmtT(R.seg || 0)}` });
  }
  function salvarTempoRev() {
    const R = S.revDia; if (!R) return;
    const tt = S.cfgG.crono?.temas?.find((z) => z.id === R.id);
    if (tt?.sess && tt.sess.em === R.em) { tt.sess.seg = Math.round(R.seg || 0); salvarCfg(); }
  }
  // tempo de uso: conta segundos com o app visível e algum toque/tecla nos últimos 2 min; grava em dias/<dia>.uso (e .usoRev na revisão)
  const USO = { ult: Date.now(), pend: 0, pendRev: 0, tick: 0 };
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((ev) => addEventListener(ev, () => (USO.ult = Date.now()), { passive: true, capture: true }));
  async function gravarUso() {
    if (!USO.pend && !USO.pendRev) return;
    const d = hoje();
    const x = JSON.parse(JSON.stringify(S.dias.get(d) || { dia: d, feitas: 0, certas: 0, conf: {}, porBanco: {} }));
    x.uso = (x.uso || 0) + USO.pend; x.usoRev = (x.usoRev || 0) + USO.pendRev; USO.pend = 0; USO.pendRev = 0;
    S.dias.set(d, x);
    if (S.db) { try { await S.db.doc('dias/' + d).set(x); } catch (e) { registrarErro('salvar dias', e, true); } } else saveLocalMap(LD, S.dias);
  }
  setInterval(() => {
    if (document.hidden) return;
    const R = S.revDia; const naRev = revAtiva() && S.view === 'quiz' && !S.concluida && R && !R.pausa;
    if (naRev) { R.seg = (R.seg || 0) + 1; USO.pendRev++; const r = document.getElementById('rv-relogio'); if (r) r.textContent = `⏱ ${fmtT(R.seg)}`; if (R.seg % 20 === 0) salvarTempoRev(); }
    if (naRev || Date.now() - USO.ult < 120000) USO.pend++;
    if (++USO.tick % 30 === 0) gravarUso();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { gravarUso(); salvarTempoRev(); } });
  addEventListener('pagehide', () => { gravarUso(); salvarTempoRev(); });
  // estatísticas: tempo de uso hoje, nesta semana (seg a dom) e nos últimos 14 dias
  function cardUso() {
    const h = hoje(); const dow = (new Date(h + 'T12:00').getDay() + 6) % 7; const seg0 = addDias(h, -dow);
    const u = (d) => (S.dias.get(d)?.uso || 0) + (d === h ? USO.pend : 0);
    const ur = (d) => (S.dias.get(d)?.usoRev || 0) + (d === h ? USO.pendRev : 0);
    let sem = 0, semRev = 0, ant = 0; for (let i = 0; i <= dow; i++) { sem += u(addDias(seg0, i)); semRev += ur(addDias(seg0, i)); }
    for (let i = 0; i < 7; i++) ant += u(addDias(seg0, i - 7));
    const dias = Array.from({ length: 14 }, (_, i) => addDias(h, i - 13)); const mx = Math.max(60, ...dias.map(u));
    const fm = (s) => (s < 60 ? (s ? '< 1 min' : '0 min') : fmtMin(s));
    const kp = (v, label, sub) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: v }), el('span', { class: 'sub', text: sub }));
    return el('div', { class: 'card uso-card', style: 'margin-bottom:16px' },
      el('h2', { text: 'Tempo de uso' }),
      el('div', { class: 'kpis uso-kpis' },
        kp(fm(u(h)), 'Hoje', ur(h) ? `${fm(ur(h))} em revisões do cronograma` : 'Com o app aberto e em uso'),
        kp(fm(sem), 'Esta semana', `seg a dom · semana passada ${fm(ant)}`),
        kp(fm(Math.round(sem / (dow + 1))), 'Média por dia', 'nesta semana'),
        kp(fm(semRev), 'Revisões na semana', 'tempo do cronômetro')),
      el('div', { class: 'uso-bars', role: 'img', 'aria-label': 'Minutos de uso nos últimos 14 dias' }, dias.map((d) => el('div', { class: 'uso-d' + (d === h ? ' hj' : ''), title: `${fmtCurto(d)}: ${fm(u(d))}` },
        el('span', { class: 'uso-v num', text: u(d) >= 60 ? String(Math.round(u(d) / 60)) : '' }),
        el('i', { style: `height:${Math.round((u(d) / mx) * 100)}%` }),
        el('small', { text: d === h ? 'hoje' : fmtCurto(d).slice(0, 5) })))),
      el('p', { class: 'hint', style: 'margin:8px 0 0', text: 'Conta o tempo com o app aberto e em uso (sem toque por 2 minutos, para de contar). Números das barras em minutos.' }));
  }
  // abre a revisão vinda do link do e-mail, esperando os dados da nuvem (até ~15 s)
  function abrirRevisaoLink(h) {
    const id = decodeURIComponent((h.split('=')[1] || '').trim());
    try { history.replaceState(null, '', '#cronograma'); } catch {}
    let n = 0;
    const tenta = () => {
      const ger = [...GQ.metas.values()].every((m) => !m.total || banco(m.id)?.questoes?.length);
      const pronto = S.cfgPronta && S.respPronta && GQ.metasProntas && ger;
      if (!pronto && n++ < 30) { setTimeout(tenta, 500); return; }
      if (!S.db) { toast('Abra o app pelo Claude para fazer a revisão do e-mail.'); return; }
      try { localStorage.setItem(LCR, hoje()); } catch {}
      if (id) { const x = cronoHoje(); iniciarRevTema(id, x.revs.map((y) => y.t.id).filter((z) => z !== id)); } else iniciarRevDia();
    };
    setTimeout(tenta, 300);
  }
  // v43: inclui os quizzes do Quiz de PDF (quiz inteiro ou um tema dele) e aceita filtro por texto
  function opcoesLiga(sel, filtro = '') {
    const ws = semAc(filtro).split(/\s+/).filter(Boolean);
    const passa = (...xs) => { const t = semAc(xs.join(' ')); return ws.every((w) => t.includes(w)); };
    const o = [el('option', { value: '', text: 'Nenhuma (só o tema)' })];
    const grupo = (b, rot, extra) => {
      const ts = []; for (const q of b.questoes || []) { const t = temaDe(q); if (!ts.includes(t)) ts.push(t); }
      const ops = [];
      if (extra && (passa(b.titulo, b.pdf || '') || ('*' === sel.split('|').slice(1).join('|') && sel.startsWith(b.id + '|')))) { const v = b.id + '|*'; ops.push(el('option', { value: v, selected: v === sel, text: `Quiz inteiro (${b.questoes.length} questões)` })); }
      for (const t of ts) { const v = b.id + '|' + t; if (v === sel || passa(rot, t)) ops.push(el('option', { value: v, selected: v === sel, text: t })); }
      if (ops.length) o.push(el('optgroup', { label: rot }, ops));
    };
    for (const b of S.bancos) grupo(b, curto(b.titulo), false);
    for (const b of S.gerados) if (b.questoes?.length) grupo(b, `Quiz de PDF · ${b.titulo}`, true);
    return o;
  }
  const nomeLiga = (v) => { const [id, ...r] = v.split('|'); const t = r.join('|'); return t === '*' ? (banco(id)?.titulo || '') : t; };

  // tela
  function crForm() {
    const c = crono();
    const f = CRV.f || (CRV.f = { nome: '', liga: '', busca: '', dia: hoje(), fila: false });
    const iNome = el('input', { type: 'text', id: 'cr-nome', class: 'cr-in', value: f.nome, placeholder: 'Ex.: Hérnias da parede abdominal', maxlength: '120', autocomplete: 'off' });
    iNome.addEventListener('input', () => (f.nome = iNome.value));
    const iLiga = el('select', { id: 'cr-liga', class: 'cr-in' }, opcoesLiga(f.liga, f.busca || ''));
    iLiga.addEventListener('change', () => { f.liga = iLiga.value; if (f.liga && !iNome.value.trim()) { iNome.value = f.nome = nomeLiga(f.liga); } });
    const iBusca = el('input', { type: 'search', id: 'cr-busca', class: 'cr-in cr-busca', value: f.busca || '', placeholder: 'Buscar tema dos bancos ou do Quiz de PDF…', autocomplete: 'off', 'aria-label': 'Buscar tema para ligar' });
    iBusca.addEventListener('input', () => {
      f.busca = iBusca.value; iLiga.replaceChildren(...opcoesLiga(f.liga, f.busca));
      const ops = [...iLiga.options].filter((x) => x.value);
      if (f.busca.trim() && ops.length && !ops.some((x) => x.value === f.liga)) { iLiga.value = ops[0].value; iLiga.dispatchEvent(new Event('change')); }
      if (!ops.length) iLiga.value = '';
    });
    const iDia = el('input', { type: 'date', id: 'cr-dia', class: 'cr-in', value: f.dia, max: hoje(), disabled: f.fila });
    iDia.addEventListener('change', () => (f.dia = iDia.value));
    const iFila = el('input', { type: 'checkbox', checked: f.fila });
    iFila.addEventListener('change', () => { f.fila = iFila.checked; iDia.disabled = f.fila; });
    const salvar = async () => {
      const nome = iNome.value.trim(); if (!nome) { toast('Escreva o nome do tema.'); iNome.focus(); return; }
      const dia = f.fila ? null : (iDia.value || hoje());
      if (dia && dia > hoje()) { toast('A data de estudo não pode ser no futuro. Para planejar, marque "Ainda não estudei".'); return; }
      const [lb, ...lt] = (iLiga.value || '').split('|');
      const c2 = crono();
      c2.temas.push({ id: crId(), nome, dia, revs: [], adia: null, liga: iLiga.value ? { b: lb, t: lt.join('|') } : null, criado: new Date().toISOString() });
      CRV.f = null; CRV.form = false;
      await salvarCrono(c2);
      toast(dia ? `Tema cadastrado. 1ª revisão ${fmtDia(addDias(dia, c2.intervalos[0]))}, depois ${c2.intervalos.slice(1).map((d) => d + ' dias').join(' e ')}.` : 'Tema posto na fila do cronograma.');
    };
    return el('div', { class: 'card cr-form' },
      el('h2', { text: 'Cadastrar tema' }),
      el('p', { class: 'hint', text: `Cadastre o tema que você estudou. O app agenda as revisões em ${c.intervalos.join(', ')} dias e avisa quando chegar o dia do próximo tema.` }),
      el('div', { class: 'cr-campos' },
        el('label', { class: 'sel cr-nome', for: 'cr-nome' }, 'Tema', iNome),
        el('label', { class: 'sel', for: 'cr-liga' }, 'Ligar às questões do app (opcional)', iBusca, iLiga),
        el('label', { class: 'sel', for: 'cr-dia' }, 'Estudei em', iDia)),
      el('label', { class: 'cr-chk' }, iFila, el('span', { text: 'Ainda não estudei: só pôr na fila do cronograma' })),
      el('div', { class: 'actions' },
        el('button', { class: 'btn primary', onclick: salvar, text: 'Salvar tema' }),
        el('button', { class: 'btn', onclick: () => { CRV.form = false; CRV.f = null; renderCrono(); }, text: 'Cancelar' })));
  }
  function crItemHoje({ t, r }, I) {
    const atraso = difDias(r.vence, hoje()); const pg = progRev(t, r.k); const nq = pg ? pg.total : questoesDoTema(t).length;
    return el('div', { class: 'cr-item' },
      el('span', { class: 'cr-k num' + (atraso > 0 ? ' atr' : ''), text: `R${r.k + 1}` }),
      el('button', { class: 'cr-txt cr-txt-btn', type: 'button', onclick: () => abrirRevDireto(t.id), title: 'Abrir 10 questões do tema, sem as marcações de antes' }, el('b', { text: t.nome }), el('small', { text: `${revNome(r, I)} · estudado em ${fmtCurto(t.dia)}${atraso > 0 ? ` · atrasada ${atraso} ${atraso === 1 ? 'dia' : 'dias'}` : ''}` })),
      el('div', { class: 'cr-acts' },
        el('button', { class: 'btn sm primary', onclick: () => abrirRevDireto(t.id), title: 'Abre direto as questões do tema, limpas (sem marcações nem respostas anteriores); ao terminar, a revisão fica marcada como feita', text: pg && pg.feitas && pg.feitas < pg.total ? `Continuar (${pg.feitas}/${pg.total})` : nq ? `Abrir ${Math.min(10, nq)} ${Math.min(10, nq) === 1 ? 'questão' : 'questões'}` : 'Escolher questões' }),
        nq ? el('button', { class: 'linkbtn', onclick: () => escolherRev(t.id), title: 'Escolher outro quiz, bloco ou subtema para as questões desta revisão', text: 'Trocar tema' }) : null,
        resumosDoTema(t).length ? el('button', { class: 'btn sm rz-crbtn', onclick: () => abrirResumo(resumosDoTema(t)[0].id), title: 'Ler a revisão rápida em PDF deste tema', text: 'Ler resumo' }) : null,
        el('button', { class: 'linkbtn', onclick: () => crAdiar(t.id), text: 'Amanhã' }),
        el('button', { class: 'btn sm', onclick: () => crRevisei(t.id, r.k), text: 'Revisei' })));
  }
  function crSemana(c) {
    const h = hoje(); const dias = [];
    const fi = crFila(c); const novo = proximoTema(c);
    for (let i = 1; i <= 14; i++) {
      const dd = addDias(h, i); const itens = [];
      const d0 = novo < h ? h : novo; const j = difDias(d0, dd); // dias de tema novo previstos: d0, d0+cad, d0+2cad…
      if (c.temas.length && j >= 0 && j % c.cadencia === 0) { const ft = fi[j / c.cadencia] || null; itens.push(el('span', { class: 'cr-tag novo', text: ft ? `Tema novo: ${ft.nome}` : 'Tema novo' })); }
      for (const t of crEstudados(c)) for (const r of revsDe(t, c.intervalos)) if (!r.feita && r.vence === dd) itens.push(el('span', { class: 'cr-tag', text: `R${r.k + 1} ${t.nome}` }));
      if (itens.length) dias.push(el('div', { class: 'cr-dia' }, el('span', { class: 'cr-dd num' }, el('b', { text: fmtCurto(dd) }), el('small', { text: i === 1 ? 'amanhã' : ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(dd + 'T12:00').getDay()] })), el('div', { class: 'cr-tags' }, itens)));
    }
    return dias;
  }
  function crLinhaTema(t, I) {
    const rs = revsDe(t, I); const h = hoje(); const prox = rs.find((r) => !r.feita);
    const dots = el('span', { class: 'cr-dots', 'aria-label': rs.map((r) => `R${r.k + 1} ${r.feita ? 'feita em ' + fmtCurto(r.feita) : r.vence < h ? 'atrasada' : r.vence === h ? 'hoje' : fmtCurto(r.vence)}`).join(', ') },
      rs.map((r) => el('i', { class: r.feita ? 'ok' : r.vence < h ? 'atr' : r.vence === h ? 'hj' : '', title: `R${r.k + 1} (${r.d} d): ${r.feita ? 'feita em ' + fmtCurto(r.feita) : 'vence ' + fmtCurto(r.vence)}` })));
    const st = prox ? (prox.vence < h ? `R${prox.k + 1} atrasada desde ${fmtCurto(prox.vence)}` : `R${prox.k + 1} ${fmtDia(prox.vence)} (${fmtCurto(prox.vence)})`) : 'Revisões concluídas';
    const temRev = t.revs.some(Boolean);
    return el('div', { class: 'cr-tema' + (prox ? '' : ' fim') },
      el('div', { class: 'cr-txt' }, el('b', { text: t.nome }), el('small', {}, `Estudado em ${fmtCurto(t.dia)} · ${st}`, t.liga && banco(t.liga.b) ? ` · ${curto(banco(t.liga.b).titulo)}` : '')),
      dots,
      el('div', { class: 'cr-acts' },
        t.liga && banco(t.liga.b) ? el('button', { class: 'linkbtn', onclick: () => crQuestoes(t), text: 'Questões' }) : null,
        resumosDoTema(t).length ? el('button', { class: 'linkbtn', onclick: () => abrirResumo(resumosDoTema(t)[0].id), text: 'Resumo' }) : null,
        temRev ? el('button', { class: 'linkbtn', onclick: () => crDesfazer(t.id), text: 'Desfazer revisão' }) : null,
        el('button', { class: 'linkbtn cr-del', onclick: () => { if (CRV.armado === t.id) crExcluir(t.id); else { CRV.armado = t.id; renderCrono(); setTimeout(() => { if (CRV.armado === t.id) { CRV.armado = null; renderCrono(); } }, 4000); } }, text: CRV.armado === t.id ? 'Confirmar exclusão' : 'Excluir' })));
  }
  function crAjustes(c) {
    const iInt = el('input', { type: 'text', class: 'cr-in', id: 'cr-int', value: c.intervalos.join(', '), inputmode: 'numeric', 'aria-label': 'Intervalos em dias' });
    const salvarInt = async (arr) => {
      const v = arr || iInt.value.split(/[^0-9]+/).map(Number).filter((n) => n > 0 && n <= 365);
      const u = [...new Set(v)].sort((a, z) => a - z);
      if (!u.length) { toast('Informe pelo menos um intervalo, por exemplo 1, 7, 30.'); return; }
      const c2 = crono(); c2.intervalos = u.slice(0, 8); await salvarCrono(c2); toast(`Revisões em ${c2.intervalos.join(', ')} dias.`);
    };
    const iCad = el('select', { id: 'cr-cad', class: 'cr-in' }, [1, 2, 3, 4, 5, 7].map((n) => el('option', { value: String(n), selected: n === c.cadencia, text: n === 1 ? 'Todo dia' : `A cada ${n} dias` })));
    iCad.addEventListener('change', async () => { const c2 = crono(); c2.cadencia = +iCad.value; await salvarCrono(c2); toast(`Tema novo ${c2.cadencia === 1 ? 'todo dia' : `a cada ${c2.cadencia} dias`}.`); });
    const igual = (a) => a.join() === c.intervalos.join();
    return el('div', { class: 'card' },
      el('h2', { text: 'Ajustes do cronograma' }),
      el('div', { class: 'cr-aj' },
        el('div', {}, el('div', { class: 'eyebrow', style: 'margin-bottom:6px', text: 'Revisões depois do estudo' }),
          el('div', { class: 'seg cr-pre', role: 'group', 'aria-label': 'Intervalos prontos' }, CR_PRESETS.map((p) => el('button', { 'aria-pressed': String(igual(p)), onclick: () => salvarInt(p), text: p.join(' · ') }))),
          el('div', { class: 'cr-introw' }, iInt, el('button', { class: 'btn sm', onclick: () => salvarInt(), text: 'Usar' })),
          el('p', { class: 'hint', text: 'Em dias, contados a partir do estudo. Se uma revisão atrasa, as seguintes andam junto, contadas do dia em que você revisou.' })),
        el('label', { class: 'sel', for: 'cr-cad' }, 'Tema novo', iCad)));
  }
  function renderCrono() {
    const v = $('#v-cronograma'); if (!v) return;
    const a = document.activeElement;
    if (a && v.contains(a) && ['INPUT', 'TEXTAREA'].includes(a.tagName) && a.type !== 'checkbox') return; // não apagar o que está sendo digitado
    const x = cronoHoje(); const c = x.c; const I = c.intervalos; const fi = crFila(c);
    const head = el('div', { class: 'stats-head' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Cronograma' }), el('h1', { text: 'Temas e revisões' })),
      el('div', { class: 'cr-hbtns' },
        el('button', { class: 'btn sm', 'aria-pressed': String(CRV.ajustes), onclick: () => { CRV.ajustes = !CRV.ajustes; renderCrono(); }, text: 'Ajustes' }),
        !CRV.form ? el('button', { class: 'btn sm primary', onclick: () => { CRV.form = true; renderCrono(); setTimeout(() => $('#cr-nome')?.focus(), 30); }, text: '+ Cadastrar tema' }) : null));
    if (!c.temas.length && !CRV.form) {
      v.replaceChildren(...[head, CRV.ajustes ? crAjustes(c) : null, vazio('alvo', 'Monte seu cronograma', `Cadastre o tema que estudou hoje. O app agenda as revisões em ${I.join(', ')} dias e avisa quando chegar o dia do próximo tema (${c.cadencia === 1 ? 'todo dia' : `a cada ${c.cadencia} dias`}).`,
        el('button', { class: 'btn primary', onclick: () => { CRV.form = true; renderCrono(); setTimeout(() => $('#cr-nome')?.focus(), 30); }, text: 'Cadastrar o primeiro tema' }))].filter(Boolean));
      return;
    }
    // faixa de status
    const novoTxt = x.novoDevido ? (x.atrasoNovo ? `atrasado ${x.atrasoNovo} ${x.atrasoNovo === 1 ? 'dia' : 'dias'}` : 'hoje') : `${fmtDia(x.novo)} · ${fmtCurto(x.novo)}`;
    const prox = fi[0];
    const cNovo = el('div', { class: 'cr-cel' + (x.novoDevido ? ' alerta' : '') },
      el('span', { class: 'eyebrow', text: 'Tema novo' }), el('b', { class: 'num', text: novoTxt }),
      el('small', { text: prox ? `Próximo da fila: ${prox.nome}` : x.novoDevido ? 'Estude um tema e cadastre aqui.' : `Um tema ${c.cadencia === 1 ? 'por dia' : `a cada ${c.cadencia} dias`}.` }),
      x.novoDevido ? (prox ? el('button', { class: 'btn sm primary', onclick: () => crEstudei(prox.id), text: `Estudei: ${prox.nome}` }) : el('button', { class: 'btn sm primary', onclick: () => { CRV.form = true; renderCrono(); setTimeout(() => $('#cr-nome')?.focus(), 30); }, text: 'Cadastrar o tema de hoje' })) : null);
    const cRev = el('div', { class: 'cr-cel' + (x.atrasadas ? ' alerta' : '') },
      el('span', { class: 'eyebrow', text: 'Revisões de hoje' }), el('b', { class: 'num', text: String(x.revs.length) }),
      el('small', { text: x.revs.length ? (x.atrasadas ? `${x.atrasadas} de dias anteriores` : 'Todas vencem hoje') : 'Nenhuma revisão de tema hoje.' }));
    const nEst = crEstudados(c).length; const nFim = crEstudados(c).filter((t) => !proxRev(t, I)).length;
    const cTot = el('div', { class: 'cr-cel' }, el('span', { class: 'eyebrow', text: 'Temas' }), el('b', { class: 'num', text: String(nEst) }), el('small', { text: `${nFim} com revisões concluídas${fi.length ? ` · ${fi.length} na fila` : ''}` }));
    const faixa = el('div', { class: 'cr-faixa' }, cNovo, cRev, cTot);
    // hoje
    const cardHoje = el('div', { class: 'card' }, el('h2', { text: 'Revisar hoje' }),
      x.revs.length ? el('p', { class: 'hint', text: 'Releia o resumo ou faça as questões do tema e toque em Revisei. As atrasadas vêm primeiro.' }) : el('p', { class: 'hint', text: 'Nada para revisar hoje. As próximas aparecem ao lado.' }),
      el('div', { class: 'cr-lista' }, x.revs.map((it) => crItemHoje(it, I))));
    const sem = crSemana(c);
    const cardSem = el('div', { class: 'card' }, el('h2', { text: 'Próximos 14 dias' }), sem.length ? el('div', { class: 'cr-sem' }, sem) : el('p', { class: 'hint', text: 'Nada agendado nos próximos 14 dias.' }));
    // fila
    const iLote = el('textarea', { class: 'cr-in cr-lote', rows: '3', placeholder: 'Um tema por linha', 'aria-label': 'Temas para a fila, um por linha' }, CRV.lote);
    iLote.addEventListener('input', () => (CRV.lote = iLote.value));
    const porFila = async () => {
      const ns = iLote.value.split('\n').map((s) => s.trim()).filter(Boolean); if (!ns.length) { toast('Escreva um tema por linha.'); return; }
      const c2 = crono(); for (const nome of ns) c2.temas.push({ id: crId(), nome: nome.slice(0, 120), dia: null, revs: [], adia: null, liga: null, criado: new Date().toISOString() });
      CRV.lote = ''; iLote.blur(); await salvarCrono(c2); toast(`${ns.length} ${ns.length === 1 ? 'tema posto' : 'temas postos'} na fila.`);
    };
    const datasFila = []; { let d = x.novo < hoje() ? hoje() : x.novo; for (let i = 0; i < fi.length; i++) { datasFila.push(d); d = addDias(d, c.cadencia); } }
    const cardFila = el('div', { class: 'card' }, el('h2', { text: 'Fila do cronograma' }),
      el('p', { class: 'hint', text: 'Temas que você ainda vai estudar, na ordem. No dia do tema novo o app mostra o primeiro da fila.' }),
      fi.length ? el('div', { class: 'cr-lista' }, fi.map((t, i) => el('div', { class: 'cr-fila' },
        el('span', { class: 'cr-dd num' }, el('b', { text: fmtCurto(datasFila[i]) }), el('small', { text: datasFila[i] === hoje() ? 'hoje' : 'previsto' })),
        el('div', { class: 'cr-txt' }, el('b', { text: t.nome })),
        el('div', { class: 'cr-acts' },
          el('button', { class: 'iconbtn cr-mv', disabled: i === 0, onclick: () => crMover(t.id, -1), 'aria-label': 'Subir', text: '↑' }),
          el('button', { class: 'iconbtn cr-mv', disabled: i === fi.length - 1, onclick: () => crMover(t.id, 1), 'aria-label': 'Descer', text: '↓' }),
          el('button', { class: 'linkbtn', onclick: () => crEstudei(t.id), text: 'Estudei hoje' }),
          el('button', { class: 'linkbtn cr-del', onclick: () => { if (CRV.armado === t.id) crExcluir(t.id); else { CRV.armado = t.id; renderCrono(); setTimeout(() => { if (CRV.armado === t.id) { CRV.armado = null; renderCrono(); } }, 4000); } }, text: CRV.armado === t.id ? 'Confirmar' : 'Tirar' }))))) : null,
      el('div', { class: 'cr-loterow' }, iLote, el('button', { class: 'btn sm', onclick: porFila, text: 'Pôr na fila' })));
    // todos os temas
    const est = crEstudados(c).sort((a, z) => z.dia.localeCompare(a.dia));
    const cardTemas = el('div', { class: 'card' }, el('h2', { text: 'Temas estudados' }),
      el('div', { class: 'legend cr-leg' }, el('span', {}, el('i', { class: 'l-ok' }), 'Revisão feita'), el('span', {}, el('i', { class: 'cr-l-hj' }), 'Hoje'), el('span', {}, el('i', { class: 'l-bad' }), 'Atrasada'), el('span', {}, el('i', {}), 'Agendada')),
      est.length ? el('div', { class: 'cr-lista' }, est.slice(0, CRV.ver).map((t) => crLinhaTema(t, I))) : el('p', { class: 'hint', text: 'Nenhum tema estudado ainda.' }),
      est.length > CRV.ver ? el('button', { class: 'linkbtn pf-mais', onclick: () => { CRV.ver += 20; renderCrono(); }, text: `Mostrar mais (${est.length - CRV.ver} restantes)` }) : null);
    v.replaceChildren(...[head, CRV.form ? crForm() : null, CRV.ajustes ? crAjustes(c) : null, faixa,
      el('div', { class: 'cols' }, cardHoje, cardSem), el('div', { class: 'cols', style: 'margin-top:16px' }, cardTemas, cardFila)].filter(Boolean));
  }
  // faixa curta na tela inicial
  function faixaCrono() {
    const x = cronoHoje();
    if (!x.ativo) return el('div', { class: 'pv-faixa-ini vazio' }, el('span', { text: `Monte seu cronograma: cadastre o tema do dia e o app lembra as revisões em ${x.c.intervalos.join(', ')} dias.` }), el('button', { class: 'linkbtn', onclick: () => go('cronograma'), text: 'Abrir cronograma' }));
    const partes = [];
    if (x.revs.length) partes.push(`${x.revs.length} ${x.revs.length === 1 ? 'revisão de tema' : 'revisões de tema'} hoje${x.atrasadas ? ` (${x.atrasadas} atrasadas)` : ''}`);
    if (x.novoDevido) { const p = crFila(x.c)[0]; partes.push(x.atrasoNovo ? `tema novo atrasado ${x.atrasoNovo} ${x.atrasoNovo === 1 ? 'dia' : 'dias'}` : `hoje é dia de tema novo${p ? `: ${p.nome}` : ''}`); }
    const pend = partes.length > 0;
    return el('div', { class: 'pv-faixa-ini cr-ini' + (pend ? ' pend' : '') },
      el('span', {}, el('b', { text: 'Cronograma' }), ' · ', pend ? partes.join(' · ') : `em dia · próximo tema novo ${fmtDia(x.novo)} (${fmtCurto(x.novo)})`),
      x.revs.length ? el('button', { class: 'linkbtn', onclick: () => escolherRevDia(), text: 'Abrir 10 questões' }) : null,
      el('button', { class: 'linkbtn', onclick: () => go('cronograma'), text: pend ? 'Ver o que fazer' : 'Abrir cronograma' }));
  }
  // contador na aba e lembrete uma vez por dia ao abrir o app
  function atualizarCronoBadge() {
    const t = $('#tab-cronograma'); if (!t) return;
    const x = cronoHoje(); const n = x.revs.length + (x.novoDevido ? 1 : 0);
    let b = t.querySelector('.tab-n'); if (!b) { b = el('span', { class: 'tab-n num' }); t.append(b); }
    b.textContent = n > 99 ? '99+' : String(n); b.hidden = !n;
    t.title = n ? `Cronograma: ${x.revs.length} revisões${x.novoDevido ? ' e tema novo' : ''} hoje` : 'Cronograma';
    const g = $('#grp-revisar'); // v63: o número também aparece no grupo Revisar da barra principal
    if (g) { let gb = g.querySelector('.tab-n'); if (!gb) { gb = el('span', { class: 'tab-n num' }); g.append(gb); } gb.textContent = b.textContent; gb.hidden = !n; g.title = t.title; }
    avisoCrono(x);
  }
  const LCR = 'questr-crono-aviso';
  function avisoCrono(x) {
    if (!x.ativo || S.view === 'cronograma' || S.foco || document.querySelector('.tour-bg, .cr-av')) return;
    if (!x.revs.length && !x.novoDevido) return;
    let visto = ''; try { visto = localStorage.getItem(LCR) || ''; } catch {}
    if (visto === hoje()) return;
    if (!avisoCrono.t0) { avisoCrono.t0 = Date.now(); setTimeout(() => atualizarCronoBadge(), 2600); return; } // espera os dados da nuvem chegarem
    if (Date.now() - avisoCrono.t0 < 2500) return;
    try { localStorage.setItem(LCR, hoje()); } catch {}
    const p = crFila(x.c)[0];
    const linhas = [];
    if (x.novoDevido) linhas.push(x.atrasoNovo ? `Tema novo atrasado ${x.atrasoNovo} ${x.atrasoNovo === 1 ? 'dia' : 'dias'}${p ? `: ${p.nome}` : ''}` : `Hoje é dia de tema novo${p ? `: ${p.nome}` : ''}`);
    if (x.revs.length) linhas.push(`${x.revs.length} ${x.revs.length === 1 ? 'revisão de tema' : 'revisões de tema'}: ${x.revs.slice(0, 3).map((y) => y.t.nome).join(', ')}${x.revs.length > 3 ? '…' : ''}`);
    const c = el('div', { class: 'av15 cr-av', role: 'status' },
      el('b', { text: '📅 Seu cronograma de hoje' }), ...linhas.map((l) => el('span', { text: l })),
      x.revs.length ? el('button', { class: 'btn sm primary', onclick: (e) => { e.stopPropagation(); sair(); escolherRevDia(); }, text: 'Começar revisão (10 por tema)' }) : null,
      el('button', { class: 'btn sm' + (x.revs.length ? '' : ' primary'), onclick: (e) => { e.stopPropagation(); sair(); go('cronograma'); }, text: 'Abrir cronograma' }));
    const sair = () => { c.classList.add('sai'); setTimeout(() => c.remove(), 220); };
    c.addEventListener('click', sair);
    document.body.append(c); setTimeout(sair, 12000);
  }
