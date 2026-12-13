  // ---------- cronograma: temas de estudo com revisões espaçadas e aviso do próximo tema (v38) ----------
  // config/geral.crono = {intervalos:[dias], cadencia, temas:[{id, nome, dia|null, revs:[dia|null], adia:{k,dia}|null, liga:{b,t}|null, criado}]}
  // dia null = tema planejado (fila). A revisão k vence em (feita da anterior || vencimento da anterior) + (I[k] − I[k−1]).
  ORIGEM.cronograma = { nome: 'Cronograma', treino: 'Questões do tema do cronograma', de: 'cronograma' };
  const CR_PADRAO = [1, 7, 30];
  const CR_PRESETS = [[1, 7, 30], [1, 7, 30, 90], [1, 3, 7, 15, 30], [1, 7, 15, 30, 60]];
  const CRV = { form: false, ajustes: false, ver: 12, armado: null, f: null, lote: '' };
  function crono() {
    const c = S.cfgG.crono || {};
    return { intervalos: Array.isArray(c.intervalos) && c.intervalos.length ? c.intervalos : CR_PADRAO, cadencia: c.cadencia || 2, temas: Array.isArray(c.temas) ? c.temas.map((t) => ({ ...t, revs: [...(t.revs || [])] })) : [] };
  }
  async function salvarCrono(c) { S.cfgG.crono = { intervalos: c.intervalos, cadencia: c.cadencia, temas: c.temas }; await salvarCfg(); renderAll(); }
  const crId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function revsDe(t, I) {
    const out = []; let base = t.dia; let prevI = 0;
    I.forEach((d, k) => {
      const feita = t.revs?.[k] || null;
      let vence = addDias(base, d - prevI);
      if (!feita && t.adia && t.adia.k === k && t.adia.dia > vence) vence = t.adia.dia;
      out.push({ k, d, vence, feita }); base = feita || vence; prevI = d;
    });
    return out;
  }
  const proxRev = (t, I) => (t.dia ? revsDe(t, I).find((r) => !r.feita) || null : null);
  const crEstudados = (c) => c.temas.filter((t) => t.dia);
  const crFila = (c) => c.temas.filter((t) => !t.dia);
  function proximoTema(c) {
    const est = crEstudados(c); if (!est.length) return hoje();
    return addDias(est.map((t) => t.dia).sort().pop(), c.cadencia);
  }
  function cronoHoje(c = crono()) {
    const h = hoje(); const revs = [];
    for (const t of crEstudados(c)) { const r = proxRev(t, c.intervalos); if (r && r.vence <= h) revs.push({ t, r }); }
    revs.sort((a, z) => a.r.vence.localeCompare(z.r.vence) || a.r.k - z.r.k);
    const novo = proximoTema(c); const ativo = c.temas.length > 0;
    return { c, revs, atrasadas: revs.filter((x) => x.r.vence < h).length, novo, novoDevido: ativo && novo <= h, atrasoNovo: Math.max(0, difDias(novo, h)), ativo };
  }
  const revNome = (r, I) => `Revisão ${r.k + 1} de ${I.length} · ${r.d === 1 ? '24 h' : r.d + ' dias'}`;

  // ações
  async function crRevisei(id, k) {
    const c = crono(); const t = c.temas.find((x) => x.id === id); if (!t) return;
    while (t.revs.length < k) t.revs.push(null);
    if (S.revDia?.id === id && S.revDia.k === k) t.tempos = { ...(t.tempos || {}), [k]: Math.round(S.revDia.seg || 0) };
    t.revs[k] = hoje(); if (t.adia?.k === k) t.adia = null; delete t.sess;
    const prox = proxRev(t, c.intervalos);
    await salvarCrono(c);
    toast(prox ? `Revisão feita. A próxima de "${t.nome}" é ${fmtDia(prox.vence)} (${fmtCurto(prox.vence)}).` : `Todas as revisões de "${t.nome}" estão feitas.`);
  }
  async function crDesfazer(id) {
    const c = crono(); const t = c.temas.find((x) => x.id === id); if (!t) return;
    let k = -1; t.revs.forEach((v, i) => { if (v) k = i; }); if (k < 0) return;
    t.revs[k] = null; delete t.sess; while (t.revs.length && !t.revs[t.revs.length - 1]) t.revs.pop();
    await salvarCrono(c); toast('Última revisão desfeita.');
  }
  async function crAdiar(id) {
    const c = crono(); const t = c.temas.find((x) => x.id === id); if (!t) return;
    const r = proxRev(t, c.intervalos); if (!r) return;
    t.adia = { k: r.k, dia: addDias(hoje(), 1) };
    await salvarCrono(c); toast(`"${t.nome}" foi para amanhã.`);
  }
  async function crEstudei(id) {
    const c = crono(); const t = c.temas.find((x) => x.id === id); if (!t) return;
    t.dia = hoje(); t.revs = []; t.adia = null;
    await salvarCrono(c);
    toast(`"${t.nome}" estudado hoje. 1ª revisão ${fmtDia(addDias(hoje(), c.intervalos[0]))}; próximo tema novo em ${c.cadencia} ${c.cadencia === 1 ? 'dia' : 'dias'}.`);
  }
  async function crExcluir(id) { const c = crono(); c.temas = c.temas.filter((x) => x.id !== id); CRV.armado = null; await salvarCrono(c); toast('Tema removido do cronograma.'); }
  async function crMover(id, dir) {
    const c = crono(); const fi = crFila(c); const i = fi.findIndex((x) => x.id === id); const j = i + dir;
    if (i < 0 || j < 0 || j >= fi.length) return;
    const a = c.temas.indexOf(fi[i]); const b = c.temas.indexOf(fi[j]); [c.temas[a], c.temas[b]] = [c.temas[b], c.temas[a]];
    await salvarCrono(c);
  }
  // liga = {b, t: tema do bloco ou '*' (quiz inteiro), s: subtema opcional (v45)}
  const qsLiga = (b, l) => (l.t === '*' ? b.questoes : b.questoes.filter((q) => temaDe(q) === l.t && (!l.s || subDe(q) === l.s)));
  function crQuestoes(t) {
    const b = t.liga && banco(t.liga.b); if (!b) return;
    const qs = qsLiga(b, t.liga);
    const err = qs.filter((q) => { const r = getResp(b.id, q.n); return r && !r.acertou; }).sort((x, z) => errosDe(getResp(b.id, z.n)) - errosDe(getResp(b.id, x.n))).map((q) => q.n);
    const ined = intercalar(b, qs.filter((q) => !getResp(b.id, q.n)).map((q) => q.n));
    const resto = qs.map((q) => q.n).filter((n) => !err.includes(n) && !ined.includes(n));
    const ns = [...err, ...ined, ...resto].slice(0, 15);
    if (!ns.length) { toast('Esse tema não tem questões no banco.'); return; }
    treinarFixa(ns.map((n) => ({ b, n })), 'cronograma');
  }