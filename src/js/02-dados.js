  // ---------- dados ----------
  async function loadBancos() {
    const r = await fetch('bancos/index.json');
    const j = await r.json();
    S.bancos = j.bancos;
    await Promise.all(S.bancos.map(async (b) => {
      const qr = await fetch(b.arquivo);
      b.questoes = await qr.json();
      b.porN = new Map(b.questoes.map((q) => [q.n, q]));
      b.temas = [...new Set(b.questoes.map(temaDe))];
      b.total = b.questoes.length;
    }));
    if (!S.bancos.find((b) => b.id === S.bancoId)) S.bancoId = S.bancos[0]?.id;
    S.stBanco = S.bancoId;
  }
  const banco = (id = S.bancoId) => S.bancos.find((b) => b.id === id) || S.gerados.find((b) => b.id === id);
  // bancos listados na aba Bancos, Simulados e Prova (o banco IAMSPE fica só na aba IAMSPE, pedido do Miguel em 2026-12-13)
  const bancosLista = () => S.bancos.filter((b) => b.id !== 'iamspe');
  const listaCtx = (id) => (banco(id)?.gerado ? S.gerados : S.bancos);

  async function connectDb() {
    try {
      const db = await window.claude?.use?.('db');
      if (!db) throw 0;
      S.db = db;
      setSync(true, 'Salvo na nuvem');
      db.collection('respostas').limit(1000).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) {
          if (ch.type === 'removed') S.resp.delete(ch.doc.id);
          else S.resp.set(ch.doc.id, ch.doc.data());
        }
        S.respPronta = true;
        safeRender();
      }, () => setSync(false, 'Sem conexão'));
      db.collection('dias').limit(1000).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.dias.delete(ch.doc.id); else S.dias.set(ch.doc.id, ch.doc.data()); }
        safeRender();
      }, () => {});
      db.collection('destaques').limit(1000).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.hl.delete(ch.doc.id); else S.hl.set(ch.doc.id, ch.doc.data()); }
        HL.repintar();
      }, () => {});
      db.collection('notas').limit(1000).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.notas.delete(ch.doc.id); else S.notas.set(ch.doc.id, ch.doc.data()); }
        safeRender();
      }, () => {});
      db.collection('apostilas').limit(100).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') AP.uploads.delete(ch.doc.id); else AP.uploads.set(ch.doc.id, ch.doc.data()); }
        AP.docKey = null;
        if (S.view === 'apostilas') renderApostilas();
      }, () => {});
      db.collection('cartoes').limit(2000).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.cards.delete(ch.doc.id); else S.cards.set(ch.doc.id, ch.doc.data()); }
        if (!(S.view === 'flashcards' && FC.sessao)) safeRender();
      }, () => {});
      ouvirGerados(db);
      ouvirResumos(db);
      ouvirClx(db);
      ouvirIam(db);
      db.doc('config/geral').onSnapshot((d) => { if (d.exists) Object.assign(S.cfgG, d.data()); S.cfgPronta = true; safeRender(); }, () => {});
      db.collection('simulados').limit(200).onSnapshot((snap) => {
        for (const ch of snap.docChanges()) {
          if (ch.type === 'removed') SIM.lista.delete(ch.doc.id);
          else SIM.lista.set(ch.doc.id, ch.doc.data());
        }
        if (S.view === 'simulados' && SIM.modo !== 'prova') renderSim();
      }, () => {});
    } catch {
      S.db = null;
      loadLocal(); loadSimLocal(); loadEstudoLocal(); loadCardsLocal();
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
      const reg = { ...ant, tentativas: (ant.tentativas || 1) + 1, acertos: (ant.acertos || 0) + 1, refeita: { marcada, acertou, conf: conf || null, em: agora } };
      S.resp.set(k, reg);
      if (S.db) {
        try { await S.db.doc('respostas/' + k).set(reg); }
        catch (e) { toast(e?.code === 'quota_exceeded' ? 'Limite de armazenamento atingido.' : 'Não consegui salvar esta resposta. Tente de novo.'); }
      } else saveLocal();
      return;
    }
    const agenda = proximoSrs(ant, acertou, conf);
    const reg = {
      banco: b, n: q.n, tema: temaDe(q), subtema: subDe(q),
      marcada, gabarito: q.gabarito, acertou,
      primeira: ant ? ant.primeira : acertou,
      tentativas: (ant?.tentativas || 0) + 1,
      acertos: (ant?.acertos || 0) + (acertou ? 1 : 0),
      em: agora,
      conf: conf || null, srs: agenda.srs, dominada: agenda.dominada, refeita: null,
    };
    S.resp.set(k, reg);
    if (!mesmoDia) { try { gmResposta(q, b, acertou, ant); } catch {} contarDia(b, acertou, conf); }
    if (S.db) {
      try { await S.db.doc('respostas/' + k).set(reg); }
      catch (e) { toast(e?.code === 'quota_exceeded' ? 'Limite de armazenamento atingido.' : 'Não consegui salvar esta resposta. Tente de novo.'); }
    } else saveLocal();
  }
