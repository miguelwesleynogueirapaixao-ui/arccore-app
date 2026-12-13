  // ---------- v65: reportar erro numa questão ----------
  // Documento reportes/<banco>__<n> = {banco, n, tema, motivo, texto, em, status: 'aberto' | 'resolvido', resolvidoEm, nota}
  // O Miguel reporta pelo botão abaixo do comentário; o Claude lê a coleção, corrige o banco e marca como resolvido.
  const RP = { lista: new Map(), aberto: null, LS: 'arccore-reportes' };
  const MOTIVOS = [['gabarito', 'Gabarito errado'], ['comentario', 'Comentário errado ou desatualizado'], ['enunciado', 'Enunciado confuso ou com erro'], ['alternativas', 'Alternativas com problema'], ['outro', 'Outro']];
  const motivoNome = (m) => (MOTIVOS.find((x) => x[0] === m) || [null, 'Outro'])[1];
  function loadReportesLocal() { try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(RP.LS) || '{}'))) RP.lista.set(k, v); } catch {} }
  function ouvirReportes(db) {
    db.collection('reportes').limit(TETO).onSnapshot((snap) => {
      vigiarTeto('reportes', snap);
      for (const ch of snap.docChanges()) { if (ch.type === 'removed') RP.lista.delete(ch.doc.id); else RP.lista.set(ch.doc.id, ch.doc.data()); }
      safeRender();
    }, falhaOuvir('reportes'));
  }
  async function salvarReporte(k, reg) {
    if (reg) RP.lista.set(k, reg); else RP.lista.delete(k);
    if (S.db) {
      try { if (reg) await S.db.doc('reportes/' + k).set(reg); else await S.db.doc('reportes/' + k).delete(); }
      catch (e) { registrarErro(reg ? 'salvar reporte' : 'apagar reporte', e, true); return false; }
    } else { try { localStorage.setItem(RP.LS, JSON.stringify(Object.fromEntries(RP.lista))); } catch {} }
    return true;
  }
  const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');
  function blocoReportar(bId, q) {
    const k = key(bId, q.n); const r = RP.lista.get(k);
    const box = el('div', { class: 'block reportar' });
    if (r && r.status !== 'resolvido') {
      box.append(el('p', { class: 'rp-feito' }, `Você reportou esta questão em ${dataBR(r.em)}: ${motivoNome(r.motivo)}${r.texto ? ` ("${r.texto}")` : ''}. `,
        el('button', { class: 'linkbtn', type: 'button', text: 'Desfazer', onclick: async () => { if (await salvarReporte(k, null)) toast('Reporte removido.'); renderAll(); } })));
      return box;
    }
    if (r && r.status === 'resolvido') box.append(el('p', { class: 'rp-feito ok' }, `Revisada em ${dataBR(r.resolvidoEm)} depois do seu reporte${r.nota ? `: ${r.nota}` : ''}.`));
    if (RP.aberto !== k) {
      box.append(el('button', { class: 'linkbtn rp-abrir', type: 'button', text: r ? 'Reportar outro erro' : 'Reportar erro nesta questão', onclick: () => { RP.aberto = k; renderAll(); } }));
      return box;
    }
    const sel = el('select', { class: 'rp-motivo', 'aria-label': 'Motivo' }, MOTIVOS.map(([v, t]) => el('option', { value: v, text: t })));
    const txt = el('textarea', { class: 'rp-texto nota-in', rows: 3, maxlength: 2000, placeholder: 'O que está errado? Ex.: o gabarito deveria ser C, pela diretriz X de 2024.' });
    const enviar = el('button', { class: 'btn sm primary', type: 'button', text: 'Enviar reporte', onclick: async () => {
      const reg = { banco: bId, n: q.n, tema: temaDe(q), motivo: sel.value, texto: txt.value.trim().slice(0, 2000), em: new Date().toISOString(), status: 'aberto' };
      if (await salvarReporte(k, reg)) { RP.aberto = null; toast('Erro registrado. Peça ao Claude para revisar as questões reportadas.'); }
      renderAll();
    } });
    const cancelar = el('button', { class: 'btn sm', type: 'button', text: 'Cancelar', onclick: () => { RP.aberto = null; renderAll(); } });
    box.append(el('h3', { text: 'Reportar erro' }), el('label', { class: 'rp-linha' }, 'Motivo ', sel), txt, el('div', { class: 'rp-acoes' }, enviar, cancelar));
    setTimeout(() => sel.focus({ preventScroll: true }), 30);
    return box;
  }
  // lista no topo do Caderno
  function secaoReportes() {
    const abertos = [...RP.lista.values()].filter((r) => r.status !== 'resolvido' && banco(r.banco)?.porN?.get(r.n)).sort((a, z) => (z.em || '').localeCompare(a.em || ''));
    if (!abertos.length) return null;
    return el('div', { class: 'card rp-lista' },
      el('span', { class: 'eyebrow', text: `Questões que você reportou · ${abertos.length}` }),
      el('p', { class: 'muted', text: 'Quando quiser, peça ao Claude: "revise as questões reportadas". Ele lê esta lista, corrige o banco e marca cada uma como revisada.' }),
      el('ul', {}, abertos.map((r) => el('li', {},
        el('button', { class: 'linkbtn', type: 'button', text: `${banco(r.banco).titulo} · Q${String(r.n).padStart(3, '0')}`, onclick: () => abrirQuestao(r.banco, r.n) }),
        ` · ${motivoNome(r.motivo)}${r.texto ? `: ${r.texto}` : ''}`))));
  }
