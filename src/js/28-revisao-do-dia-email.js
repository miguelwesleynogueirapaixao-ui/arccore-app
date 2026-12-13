  // ---------- revisão do dia pelo e-mail (v42): 10 questões por tema; ao terminar, a revisão fica marcada no Cronograma ----------
  // link do e-mail: #revisao (todos os temas do dia, um depois do outro) ou #revisao=<id do tema>
  // questões: bloco ligado ao tema + quizzes do Quiz de PDF e blocos dos bancos cujo nome bate com o nome do tema
  ORIGEM.revdia = { nome: 'Cronograma', treino: 'Revisão do cronograma', de: 'revisão' };
  S.revDia = null;
  const semAc = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const CR_PARADAS = new Set(['bloco', 'blocos', 'medcof', 'parte', 'revisao', 'cirurgia', 'sobre', 'geral', 'resumo', 'ficha', 'questoes', 'aula', 'modulo', 'capitulo']);
  const palavrasTema = (x) => [...new Set(semAc(x).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length >= 5 && !CR_PARADAS.has(w) && !/^\d+$/.test(w)))];
  const casaPal = (a, b) => a === b || (a.length >= 6 && b.includes(a)) || (b.length >= 6 && a.includes(b)) || (a.length >= 7 && b.length >= 7 && a.slice(0, 7) === b.slice(0, 7));
  function fontesDoTema(t) {
    const out = [];
    if (t.liga) { const b = banco(t.liga.b); if (b?.questoes) out.push({ b, qs: qsLiga(b, t.liga) }); }
    const ws = palavrasTema(t.nome); if (!ws.length) return out;
    const precisa = Math.max(1, Math.ceil(ws.length / 2));
    const bate = (txt, estrito) => { const xs = palavrasTema(txt); return ws.filter((w) => xs.some((y) => (estrito ? w === y || (w.length >= 7 && y.length >= 7 && w.slice(0, 7) === y.slice(0, 7)) : casaPal(w, y)))).length >= precisa; };
    // v44: sem mistura de temas. Tema ligado usa só o bloco ligado; senão só os quizzes de PDF do tema; só sem eles, os bancos.
    if (out.length) return out;
    for (const b of S.gerados) if (b.questoes?.length && bate(`${b.titulo} ${b.pdf || ''}`)) out.push({ b, qs: b.questoes });
    if (out.length) return out;
    // nos bancos a comparação é estrita (palavra igual ou mesma raiz), para "nefrolitíase" não puxar "litíase biliar"
    for (const b of S.bancos) { const qs = b.questoes.filter((q) => bate(q.tema || '', true)); if (qs.length) out.push({ b, qs }); }
    return out;
  }
  // erradas primeiro (mais erros antes), depois inéditas, depois as acertadas há mais tempo
  function questoesDoTema(t, max = 10) {
    const cs = [];
    for (const { b, qs } of fontesDoTema(t)) for (const q of qs) { const r = getResp(b.id, q.n); cs.push({ b, n: q.n, cat: !r ? 1 : !r.acertou ? 0 : 2, e: errosDe(r), em: String(r?.em || ''), rnd: Math.random() }); }
    cs.sort((x, z) => x.cat - z.cat || (x.cat === 0 ? z.e - x.e || x.rnd - z.rnd : x.cat === 2 ? x.em.localeCompare(z.em) : x.rnd - z.rnd));
    return cs.slice(0, max);
  }
  const nomeTema = (id) => crono().temas.find((x) => x.id === id)?.nome || 'próximo tema';
  function proxRevDia() {
    const x = cronoHoje(); const f = (S.revDia?.fila || []).filter((id) => id !== S.revDia?.id && x.revs.some((y) => y.t.id === id && questoesDoTema(y.t).length));
    return f.length ? f : null;
  }
  // v44: o bloco de 10 de cada revisão fica salvo no tema (crono.temas[].sess = {k, em, itens:[[banco, n]]});
  // ao sair e voltar, as mesmas questões reabrem com as já resolvidas marcadas e o app segue da primeira que falta.
  const feitaDesde = (r, em) => !!r && (String(r.em || '') >= em || String(r.refeita?.em || '') >= em);
  function sessRev(t, k) {
    const s = t.sess;
    if (!s || s.k !== k || !Array.isArray(s.itens) || !s.itens.length) return null;
    if (!s.itens.every(([b, n]) => banco(b)?.porN?.has(n))) return null;
    return s;
  }
  function progRev(t, k) { const s = sessRev(t, k); if (!s) return null; return { feitas: s.itens.filter(([b, n]) => feitaDesde(getResp(b, n), s.em)).length, total: s.itens.length }; }
  function iniciarRevTema(id, fila = []) {
    const x = cronoHoje(); const it = x.revs.find((y) => y.t.id === id);
    if (!it) { toast('Essa revisão não está para hoje: ela já foi feita ou ainda não venceu.'); go('cronograma'); return; }
    let s = sessRev(it.t, it.r.k); const nova = !s;
    if (nova) {
      const itens = questoesDoTema(it.t);
      if (!itens.length) { toast(`Escolha o tema de "${it.t.nome}" na busca para abrir as questões.`); go('cronograma'); escolherRev(id); return; }
      // agrupa por quiz/banco, para o bloco não ficar alternando entre fontes
      const ord = []; for (const y of itens) if (!ord.includes(y.b.id)) ord.push(y.b.id);
      s = { k: it.r.k, em: new Date().toISOString(), itens: ord.flatMap((b) => itens.filter((y) => y.b.id === b).map((y) => [b, y.n])) };
      s.seg = 0;
      const c = S.cfgG.crono; const tt = c?.temas?.find((z) => z.id === id);
      if (tt) { tt.sess = s; salvarCfg(); }
      for (const [b, n] of s.itens) { S.cortes.delete(key(b, n)); S.perms.delete(key(b, n)); }
    }
    const its = s.itens.map(([b, n]) => ({ b: banco(b), n }));
    const feito = (y) => feitaDesde(getResp(y.b.id, y.n), s.em);
    const faltam = its.filter((y) => !feito(y)).length;
    // começa pelo quiz/banco que ainda tem questão pendente
    const grupos = []; for (const y of its) { let g = grupos.find((z) => z.b === y.b); if (!g) grupos.push(g = { b: y.b, ys: [] }); g.ys.push(y); }
    const gi = Math.max(0, grupos.findIndex((g) => g.ys.some((y) => !feito(y))));
    ORIGEM.revdia.treino = `Revisão ${it.r.k + 1} do cronograma · ${it.t.nome}`;
    treinarFixa(grupos.slice(gi).flatMap((g) => g.ys), 'revdia');
    S.revDia = { id, k: it.r.k, nome: it.t.nome, em: s.em, itens: s.itens, fila, marcada: false, falta: faltam, seg: s.seg || 0, pausa: false };
    // marca as já resolvidas desta revisão e pula para a primeira que falta
    const b = banco();
    for (const n of S.lista) if (feitaDesde(getResp(b.id, n), s.em)) S.sessao.add(key(b.id, n));
    const i = S.lista.findIndex((n) => !S.sessao.has(key(b.id, n)));
    S.idx = i < 0 ? 0 : i; S.marcada = null; S.refazer = S.lista.length ? precisaRefazer(key(b.id, S.lista[S.idx])) : false;
    renderQuiz(); renderMapa();
    if (!nova && faltam < its.length) toast(`Revisão de "${it.t.nome}" retomada: ${its.length - faltam} de ${its.length} já resolvidas.`);
    else if (nova && its.length < 10) toast(`"${it.t.nome}" tem ${its.length} ${its.length === 1 ? 'questão' : 'questões'} no app. Dá para gerar mais no Quiz de PDF.`);
    if (!faltam) revDiaTerminou();
  }
  function iniciarRevDia() {
    const ids = cronoHoje().revs.filter((y) => questoesDoTema(y.t).length).map((y) => y.t.id);
    if (!ids.length) { toast(cronoHoje().revs.length ? 'Os temas de hoje ainda não têm questões no app. Marque com "Revisei" no Cronograma.' : 'Nenhuma revisão do cronograma para hoje.'); go('cronograma'); return; }
    iniciarRevTema(ids[0], ids.slice(1));
  }
  const feitaHoje = (r) => !!r?.em && diaLocal(r.em) === hoje();
  function revDiaTerminou() {
    const R = S.revDia; if (!R || R.marcada) return;
    R.falta = R.itens.filter(([b, n]) => !(R.em ? feitaDesde(getResp(b, n), R.em) : feitaHoje(getResp(b, n)))).length;
    if (R.falta) return;
    const t = cronoHoje().revs.find((y) => y.t.id === R.id);
    R.marcada = true;
    if (t && t.r.k === R.k) crRevisei(R.id, R.k);
  }
  function revDiaResumo() {
    const R = S.revDia;
    return el('p', { class: 'cmeta cr-ok' + (R.marcada ? '' : ' falta'), text: (R.marcada ? `✓ Revisão ${R.k + 1} de "${R.nome}" marcada como concluída no Cronograma.` : `Faltam ${R.falta} ${R.falta === 1 ? 'questão' : 'questões'} de "${R.nome}" para a revisão contar como concluída. Volte no mapa e responda.`) + ` Tempo da revisão: ${fmtT(R.seg || 0)}.` });
  }