  // ---------- dados ----------
  async function loadBancos() {
    const r = await fetch('bancos/index.json');
    const j = await r.json();
    // v62: cada banco carrega por conta própria; um arquivo com erro fica de fora e avisa, em vez de derrubar o app inteiro
    const falhos = [];
    await Promise.all(j.bancos.map(async (b) => {
      try {
        // v64: se existir a versão "leve" (sem comentários), ela abre primeiro; os comentários chegam logo depois
        let qs = null;
        if (b.leve && b.detalhes) {
          try { const lr = await fetch(b.leve); if (lr.ok) qs = await lr.json(); } catch (e) { registrarErro('carregar banco leve ' + b.id, e, false); }
        }
        if (qs) b.semDetalhes = true;
        else {
          const qr = await fetch(b.arquivo);
          if (!qr.ok) throw new Error('HTTP ' + qr.status);
          qs = await qr.json();
        }
        if (!Array.isArray(qs) || !qs.length) throw new Error('arquivo sem questões');
        b.questoes = qs.filter((q) => q && q.n != null && q.alternativas && q.gabarito);
        b.porN = new Map(b.questoes.map((q) => [q.n, q]));
        b.temas = [...new Set(b.questoes.map(temaDe))];
        b.total = b.questoes.length;
      } catch (e) { b.falhou = true; falhos.push(b.titulo || b.id); registrarErro('carregar banco ' + b.id, e, false); }
    }));
    S.bancos = j.bancos.filter((b) => !b.falhou);
    // bancos em preparo (ainda sem questões, ex.: Banco R1): só aparecem como cartão na tela inicial, fora de S.bancos
    S.preparo = Array.isArray(j.preparo) ? j.preparo.filter((b) => b && b.id && b.titulo) : [];
    if (!S.bancos.length) throw new Error('nenhum banco carregou');
    if (falhos.length) setTimeout(() => toast(`Não consegui abrir: ${falhos.join(', ')}. Os outros bancos estão normais.`), 1500);
    if (!S.bancos.find((b) => b.id === S.bancoId)) S.bancoId = S.bancos[0]?.id;
    S.stBanco = S.bancoId;
  }
  // v64: comentários (raciocínio, análise, pérola, resumo, fontes, pegadinhas) chegam depois da primeira tela.
  // São copiados para dentro das mesmas questões; a tela aberta se redesenha sozinha quando chegam.
  const detalhesProntos = (b) => !b || !b.semDetalhes;
  async function carregarDetalhes() {
    await Promise.all(S.bancos.filter((b) => b.semDetalhes).map(async (b) => {
      for (let tentativa = 0; tentativa < 3 && b.semDetalhes; tentativa++) {
        try {
          const r = await fetch(tentativa ? b.arquivo : b.detalhes);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const lista = await r.json();
          for (const d of lista) { const q = b.porN.get(d.n); if (q) Object.assign(q, d); }
          b.semDetalhes = false;
        } catch (e) { registrarErro('carregar comentários ' + b.id, e, false); await new Promise((ok) => setTimeout(ok, 1500)); }
      }
    }));
    const faltam = S.bancos.filter((b) => b.semDetalhes).map((b) => b.titulo);
    if (faltam.length) toast(`Os comentários de ${faltam.join(', ')} não carregaram. Recarregue a página.`);
    safeRender();
  }
  const banco = (id = S.bancoId) => S.bancos.find((b) => b.id === id) || S.gerados.find((b) => b.id === id);
  // bancos da aba Bancos, do total do topo, da Prova e do padrão dos Simulados. O banco Engenharia Reversa (id 'iamspe')
  // fica na aba dele, com o mesmo cartão de banco, e aparece como opção desmarcada nos Simulados (pedidos do Miguel, 2026-12-13)
  const bancosLista = () => S.bancos.filter((b) => b.id !== 'iamspe');
  // v98: Banco R1, Cirurgia ilustrada e Prova IAMSPE 2026 ("aparte": true no index.json) saem da tela inicial e ficam
  // na aba Outros bancos (Estudar). Continuam em Simulados, Estatísticas, Prova e busca como antes (pedido do Miguel, 2026-12-23)
  const bancosInicio = () => bancosLista().filter((b) => !b.aparte);
  const bancosAparte = () => bancosLista().filter((b) => b.aparte);
  const listaCtx = (id) => (banco(id)?.gerado ? S.gerados : S.bancos);

  // ---------- v61: leitura sem teto de 1.000 ----------
  // O banco do app entrega no máximo 1.000 documentos por consulta. As respostas são lidas em fatias
  // (uma por banco principal + uma para o resto: Quiz de PDF, IAMSPE, Classificações anexadas), cada fatia
  // bem abaixo do teto. Qualquer leitura que chegue a 90% do teto avisa na tela, em vez de cortar em silêncio.
  const TETO = 1000;
  const avisadosTeto = new Set();
  function vigiarTeto(nome, snap) {
    if (snap.size < TETO * 0.9 || avisadosTeto.has(nome)) return;
    avisadosTeto.add(nome);
    console.warn(`[ARCCORE] ${nome}: ${snap.size} de ${TETO} documentos lidos`);
    toast(`Atenção: "${nome}" chegou a ${snap.size} de ${TETO} registros lidos. Avise o Claude para ampliar.`);
  }
  // v86: banco sem limite de tamanho (pedido do Miguel, 2026-12-21). Toda resposta grava `parte` = "<banco>#<k>",
  // com k = (n - 1) / 500 arredondado para baixo. Banco com questão acima de n 500 (ex.: Banco R1, 989 questões)
  // é lido em várias consultas, uma por parte de 500, cada uma bem abaixo do teto de 1.000.
  const PARTE = 500;
  const parteDe = (bId, n) => bId + '#' + Math.floor((Number(n) - 1) / PARTE);
  const partesDe = (b) => { const maxN = Math.max(0, ...(b?.questoes || []).map((q) => Number(q.n) || 0)); return maxN > PARTE ? Math.ceil(maxN / PARTE) : 0; };
  // respostas antigas desse banco (ou gravadas por uma versão velha do app aberta em outro aparelho), sem `parte`,
  // ganham o campo ao abrir o app e passam a entrar nas consultas por parte
  async function completarPartes(db, b) {
    try {
      const snap = await db.collection('respostas').where('banco', '==', b.id).limit(TETO).get();
      for (const d of snap.docs) {
        const r = d.data(); if (r.parte) continue;
        const reg = { ...r, parte: parteDe(b.id, r.n) };
        S.resp.set(d.id, reg);
        await db.doc('respostas/' + d.id).set(reg);
      }
      safeRender();
    } catch (e) { registrarErro('completar partes ' + b.id, e, false); }
  }
  function falhaOuvir(nome) {
    return (e) => { console.warn(`[ARCCORE] leitura de ${nome} parou:`, e?.code || e); setSync(false, 'Sem conexão'); };
  }
  function ouvirRespostas(db) {
    const ids = S.bancos.map((b) => b.id).slice(0, 29); // "not-in" aceita até 30 valores
    const fatias = [];
    for (const id of ids) {
      const np = partesDe(banco(id));
      if (!np) { fatias.push({ nome: 'respostas de ' + id, q: db.collection('respostas').where('banco', '==', id) }); continue; }
      for (let k = 0; k < np; k++) fatias.push({ nome: `respostas de ${id} (parte ${k + 1})`, q: db.collection('respostas').where('parte', '==', id + '#' + k) });
      completarPartes(db, banco(id));
    }
    fatias.push({ nome: 'respostas (outros bancos)', q: ids.length ? db.collection('respostas').where('banco', 'not-in', ids) : db.collection('respostas') });
    let faltam = fatias.length;
    const chegou = (f) => { if (f.ok) return; f.ok = true; faltam--; };
    for (const f of fatias) {
      f.q.limit(TETO).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) {
          if (ch.type === 'removed') S.resp.delete(ch.doc.id);
          else S.resp.set(ch.doc.id, ch.doc.data());
        }
        vigiarTeto(f.nome, snap);
        chegou(f);
        if (faltam > 0) return; // só desenha quando todas as fatias chegaram, para não mostrar números parciais
        S.respPronta = true;
        safeRender();
      }, (e) => { falhaOuvir(f.nome)(e); chegou(f); if (faltam <= 0) { S.respPronta = true; safeRender(); } });
    }
  }

  async function connectDb() {
    try {
      const db = await window.claude?.use?.('db');
      if (!db) throw 0;
      S.db = db;
      setSync(true, 'Salvo na nuvem');
      ouvirRespostas(db);
      db.collection('dias').limit(TETO).onSnapshot((snap) => {
        vigiarTeto('dias', snap);
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.dias.delete(ch.doc.id); else S.dias.set(ch.doc.id, ch.doc.data()); }
        safeRender();
      }, falhaOuvir('dias'));
      db.collection('destaques').limit(TETO).onSnapshot((snap) => {
        vigiarTeto('destaques', snap);
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.hl.delete(ch.doc.id); else S.hl.set(ch.doc.id, ch.doc.data()); }
        HL.repintar();
      }, falhaOuvir('destaques'));
      db.collection('notas').limit(TETO).onSnapshot((snap) => {
        vigiarTeto('notas', snap);
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.notas.delete(ch.doc.id); else S.notas.set(ch.doc.id, ch.doc.data()); }
        safeRender();
      }, falhaOuvir('notas'));
      db.collection('apostilas').limit(100).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') AP.uploads.delete(ch.doc.id); else AP.uploads.set(ch.doc.id, ch.doc.data()); }
        AP.docKey = null;
        if (S.view === 'apostilas') renderApostilas(); else if (S.view === 'inicio') safeRender(); // v74: o texto do ícone do banco depende da apostila anexada
      }, falhaOuvir('apostilas'));
      db.collection('cartoes').limit(TETO).onSnapshot((snap) => {
        vigiarTeto('cartoes', snap);
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.cards.delete(ch.doc.id); else S.cards.set(ch.doc.id, ch.doc.data()); }
        if (!(S.view === 'flashcards' && FC.sessao)) safeRender();
      }, falhaOuvir('cartoes'));
      ouvirGerados(db);
      ouvirResumos(db);
      ouvirClx(db);
      ouvirIam(db);
      ouvirReportes(db);
      db.doc('config/geral').onSnapshot((d) => { if (d.exists) Object.assign(S.cfgG, d.data()); S.cfgPronta = true; safeRender(); }, falhaOuvir('config'));
      db.collection('simulados').limit(TETO).onSnapshot((snap) => {
        vigiarTeto('simulados', snap);
        for (const ch of snap.docChanges()) {
          if (ch.type === 'removed') SIM.lista.delete(ch.doc.id);
          else SIM.lista.set(ch.doc.id, ch.doc.data());
        }
        if (S.view === 'simulados' && SIM.modo !== 'prova') renderSim();
        else if (S.view === 'inicio') safeRender(); // v69: faixa do simulado do dia
      }, falhaOuvir('simulados'));
    } catch {
      S.db = null;
      loadLocal(); loadSimLocal(); loadEstudoLocal(); loadCardsLocal(); loadReportesLocal();
      setSync(false, 'Salvo neste navegador');
      renderAll(false);
    }
  }

  async function gravar(q, marcada, b = S.bancoId, conf = null) {
    const k = key(b, q.n);
    const ant = S.resp.get(k);
    const acertou = marcada === q.gabarito;
    const agora = new Date().toISOString();
    // refazer no mesmo dia não apaga o erro: o acerto fica registrado à parte e a questão continua na revisão
    const mesmoDia = !!ant?.em && diaLocal(ant.em) === hoje();
    if (mesmoDia && acertou) {
      const reg = { ...ant, parte: parteDe(b, q.n), tentativas: (ant.tentativas || 1) + 1, acertos: (ant.acertos || 0) + 1, refeita: { marcada, acertou, conf: conf || null, em: agora } };
      S.resp.set(k, reg);
      if (S.db) {
        try { await S.db.doc('respostas/' + k).set(reg); }
        catch (e) { toast(e?.code === 'quota_exceeded' ? 'Limite de armazenamento atingido.' : 'Não consegui salvar esta resposta. Tente de novo.'); }
      } else saveLocal();
      return;
    }
    const agenda = proximoSrs(ant, acertou, conf);
    const reg = {
      banco: b, n: q.n, parte: parteDe(b, q.n), tema: temaDe(q), subtema: subDe(q),
      marcada, gabarito: q.gabarito, acertou,
      primeira: ant ? ant.primeira : acertou,
      tentativas: (ant?.tentativas || 0) + 1,
      acertos: (ant?.acertos || 0) + (acertou ? 1 : 0),
      em: agora,
      conf: conf || null, srs: agenda.srs, dominada: agenda.dominada, refeita: null,
    };
    S.resp.set(k, reg);
    if (!mesmoDia) { try { gmResposta(q, b, acertou, ant); } catch (e) { registrarErro('recompensas', e, false); } contarDia(b, acertou, conf); }
    if (S.db) {
      try { await S.db.doc('respostas/' + k).set(reg); }
      catch (e) { toast(e?.code === 'quota_exceeded' ? 'Limite de armazenamento atingido.' : 'Não consegui salvar esta resposta. Tente de novo.'); }
    } else saveLocal();
  }
