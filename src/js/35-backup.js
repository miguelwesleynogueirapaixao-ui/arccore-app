  // ---------- v61: backup do progresso (exportar e restaurar um arquivo JSON) ----------
  // Exportar lê todas as coleções do banco do app (as respostas em fatias, como em ouvirRespostas) e baixa um .json.
  // Restaurar lê esse arquivo e grava de volta cada documento (sobrescreve os de mesmo id e não apaga nada).
  const BK = { ocupado: false, LS: 'arccore-ultimo-backup' };
  const COLS_BACKUP = ['respostas', 'dias', 'notas', 'destaques', 'cartoes', 'simulados', 'apostilas', 'gerados', 'gquestoes',
    'resumos', 'clquestoes', 'climports', 'iamquestoes', 'iamimports', 'reportes'];
  const DOCS_BACKUP = ['config/geral'];

  async function lerColecaoToda(nome) {
    const out = {};
    const juntar = (snap) => { for (const d of snap.docs) out[d.id] = d.data(); return snap.size; };
    const fatiar = nome === 'respostas' || nome === 'gquestoes';
    if (!fatiar) {
      const n = juntar(await S.db.collection(nome).limit(TETO).get());
      if (n >= TETO) throw new Error(`"${nome}" passou de ${TETO} documentos`);
      return out;
    }
    const ids = [...new Set([...S.bancos, ...S.gerados].map((b) => b.id))];
    for (const id of ids) { // uma consulta por banco: cada uma fica bem abaixo do teto
      const np = nome === 'respostas' ? partesDe(banco(id)) : 0; // v86: banco grande vai por partes de 500
      if (np) {
        juntar(await S.db.collection(nome).where('banco', '==', id).limit(TETO).get()); // as antigas, sem `parte`
        for (let k = 0; k < np; k++) juntar(await S.db.collection(nome).where('parte', '==', id + '#' + k).limit(TETO).get());
        continue;
      }
      const n = juntar(await S.db.collection(nome).where('banco', '==', id).limit(TETO).get());
      if (n >= TETO) throw new Error(`"${nome}" do banco ${id} passou de ${TETO} documentos`);
    }
    // o que não pertence a nenhum banco conhecido (por segurança)
    const resto = ids.length <= 30 ? S.db.collection(nome).where('banco', 'not-in', ids) : null;
    if (resto && juntar(await resto.limit(TETO).get()) >= TETO) throw new Error(`"${nome}" de outros bancos passou de ${TETO} documentos`);
    return out;
  }

  function backupDaMemoria() {
    const o = (m) => Object.fromEntries(m);
    return { respostas: o(S.resp), dias: o(S.dias), notas: o(S.notas), destaques: o(S.hl), cartoes: o(S.cards), simulados: o(SIM.lista) };
  }

  async function exportarBackup() {
    if (BK.ocupado) return;
    BK.ocupado = true; toast('Preparando o backup…');
    try {
      const colecoes = {}; const docs = {};
      if (S.db) {
        for (const c of COLS_BACKUP) colecoes[c] = await lerColecaoToda(c);
        for (const p of DOCS_BACKUP) { const d = await S.db.doc(p).get(); if (d.exists) docs[p] = d.data(); }
      } else Object.assign(colecoes, backupDaMemoria());
      const total = Object.values(colecoes).reduce((a, c) => a + Object.keys(c).length, 0) + Object.keys(docs).length;
      const pacote = { app: 'ARCCORE R+', formato: 1, versao: 'v61', em: new Date().toISOString(), origem: S.db ? 'nuvem' : 'navegador', total, colecoes, docs };
      const blob = new Blob([JSON.stringify(pacote)], { type: 'application/json' });
      const nome = `arccore-backup-${hoje()}.json`;
      if (AP.cap.downloads) await AP.cap.downloads.save({ filename: nome, data: blob });
      else { const u = URL.createObjectURL(blob); const a = el('a', { href: u, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
      try { localStorage.setItem(BK.LS, new Date().toISOString()); } catch {}
      atualizarRodapeBackup();
      toast(`Backup baixado: ${total} registros (${Object.keys(colecoes.respostas || {}).length} respostas).`);
    } catch (e) {
      console.warn('[ARCCORE] backup falhou:', e);
      toast('Não consegui gerar o backup: ' + (e?.message || e?.code || 'erro desconhecido'));
    } finally { BK.ocupado = false; }
  }

  async function restaurarBackup(arquivo) {
    if (BK.ocupado || !arquivo) return;
    let pacote;
    try { pacote = JSON.parse(await arquivo.text()); } catch { toast('Esse arquivo não é um backup válido do ARCCORE.'); return; }
    if (pacote?.app !== 'ARCCORE R+' || !pacote.colecoes) { toast('Esse arquivo não é um backup válido do ARCCORE.'); return; }
    if (!S.db) { toast('Para restaurar, abra o app conectado (selo "Salvo na nuvem").'); return; }
    const itens = [];
    for (const [c, docs] of Object.entries(pacote.colecoes)) {
      if (!COLS_BACKUP.includes(c) || !docs || typeof docs !== 'object') continue;
      for (const [id, data] of Object.entries(docs)) if (data && typeof data === 'object' && !Array.isArray(data)) itens.push([c + '/' + id, data]);
    }
    for (const [p, data] of Object.entries(pacote.docs || {})) if (DOCS_BACKUP.includes(p) && data && typeof data === 'object') itens.push([p, data]);
    const quando = pacote.em ? new Date(pacote.em).toLocaleString('pt-BR') : 'data desconhecida';
    if (!confirm(`Restaurar o backup de ${quando}?\n\n${itens.length} registros serão gravados. Registros com o mesmo nome serão substituídos pela versão do backup; nada será apagado.`)) return;
    BK.ocupado = true; let ok = 0, falhou = 0;
    try {
      for (let i = 0; i < itens.length; i += 20) {
        await Promise.all(itens.slice(i, i + 20).map(([p, data]) => S.db.doc(p).set(data).then(() => ok++, () => falhou++)));
        toast(`Restaurando… ${ok + falhou} de ${itens.length}`);
      }
      toast(falhou ? `Restaurado com ${falhou} falhas de ${itens.length}. Tente de novo para completar.` : `Backup restaurado: ${ok} registros.`);
    } finally { BK.ocupado = false; }
  }

  function atualizarRodapeBackup() {
    const s = $('#bk-ultimo'); if (!s) return;
    let ult = null; try { ult = localStorage.getItem(BK.LS); } catch {}
    const dias = ult ? Math.floor((Date.now() - new Date(ult)) / 864e5) : null;
    s.textContent = ult ? `Último backup: ${new Date(ult).toLocaleDateString('pt-BR')}${dias >= 7 ? ' (faça um novo)' : ''}` : 'Nenhum backup feito ainda.';
  }

  (() => {
    const foot = $('.home-foot'); if (!foot) return;
    const inp = el('input', { type: 'file', accept: 'application/json,.json', hidden: true, id: 'bk-file', onchange: (e) => { restaurarBackup(e.target.files?.[0]); e.target.value = ''; } });
    foot.append(el('span', { class: 'bk-linha' },
      el('button', { class: 'linkbtn', type: 'button', id: 'bk-exportar', onclick: exportarBackup, text: 'Baixar backup' }),
      ' · ',
      el('button', { class: 'linkbtn', type: 'button', id: 'bk-restaurar', onclick: () => inp.click(), text: 'Restaurar backup' }),
      ' · ', el('span', { id: 'bk-ultimo' }), inp));
    atualizarRodapeBackup();
  })();
