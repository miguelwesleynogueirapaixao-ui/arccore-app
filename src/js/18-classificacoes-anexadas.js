  // ---------- classificações anexadas: o Claude transcreve questões de um material enviado e soma ao banco ----------
  const CLX = { id: 'classificacoes-anexadas', titulo: 'Classificações anexadas', qs: new Map(), imps: new Map(), job: null, arquivo: null, texto: '', erro: null, aviso: null, armado: null, aberto: false };
  const CLX_TRECHO = 16000, CLX_SOBRA = 2500, CLX_PARALELO = 2;
  const chaveEnun = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 160);
  function montarClx() {
    const qs = [...CLX.qs.values()].filter(validaQ).sort((a, z) => a.n - z.n);
    let i = S.bancos.findIndex((b) => b.id === CLX.id);
    if (!qs.length) {
      if (i >= 0) { S.bancos.splice(i, 1); if (S.bancoId === CLX.id) { S.bancoId = S.bancos[0]?.id; S.lista = []; } if (S.stBanco === CLX.id) S.stBanco = '*'; }
      return;
    }
    if (i < 0) { S.bancos.push({ id: CLX.id, titulo: CLX.titulo, pdf: 'Questões anexadas na aba Classificações', arquivo: null, anexado: true }); i = S.bancos.length - 1; }
    Object.assign(S.bancos[i], { questoes: qs, porN: new Map(qs.map((q) => [q.n, q])), temas: [...new Set(qs.map(temaDe))], total: qs.length });
  }
  function ouvirClx(db) {
    let t = null;
    const agendar = () => { clearTimeout(t); t = setTimeout(() => { montarClx(); safeRender(); }, 120); };
    db.collection('clquestoes').limit(1000).onSnapshot((snap) => {
      for (const ch of snap.docChanges()) { if (ch.type === 'removed') CLX.qs.delete(ch.doc.id); else CLX.qs.set(ch.doc.id, ch.doc.data()); }
      agendar();
    }, () => {});
    db.collection('climports').limit(200).onSnapshot((snap) => {
      for (const ch of snap.docChanges()) { if (ch.type === 'removed') CLX.imps.delete(ch.doc.id); else CLX.imps.set(ch.doc.id, ch.doc.data()); }
      if (S.view === 'classificacoes') renderClassif();
    }, () => {});
  }
  // texto do material em trechos com sobreposição, para não perder questão partida entre dois trechos
  function trechosClx(txt) {
    const out = []; let ini = 0;
    while (ini < txt.length) {
      let fim = Math.min(txt.length, ini + CLX_TRECHO);
      if (fim < txt.length) { const q = txt.lastIndexOf('\n', fim); if (q > ini + CLX_TRECHO * 0.6) fim = q; }
      out.push(txt.slice(Math.max(0, ini - (ini ? CLX_SOBRA : 0)), fim));
      ini = fim;
    }
    return out;
  }
  function promptClx(trecho, i, n, nome) {
    const grupos = Object.entries(CL_GRUPO).map(([id, [nm]]) => `${id}: ${nm}`).join('\n');
    const novos = [...new Set([...CLX.qs.values()].map((q) => q.clGrupo).filter((g) => g && g.startsWith('x:')))].map((g) => `${g}: ${g.slice(4)}`).join('\n');
    return `Você ajuda a montar o banco de questões de um residente de Cirurgia (R+ / TE-CBC). Esta parte do banco reúne questões sobre CLASSIFICAÇÕES: sistemas de classificação, estadiamento (TNM etc.), escores, graus e critérios.

O aluno anexou o material "${nome}". Abaixo está o trecho ${i} de ${n}, com o texto extraído automaticamente (pode ter quebras de linha, cabeçalhos e números de página no meio).
<material>
${trecho}
</material>

TAREFA: encontre as questões de múltipla escolha COMPLETAS deste trecho e transcreva-as fielmente.
Regras:
- É PROIBIDO inventar questões, alternativas, gabaritos ou dados. Copie o texto do material; corrija só quebras de linha, hifenização e espaços.
- Só inclua questões com enunciado, alternativas e gabarito presentes neste trecho (o gabarito pode estar logo após a questão ou numa lista de gabaritos do trecho). Questão cortada no começo ou no fim do trecho: ignore, ela aparece completa em outro trecho.
- Mantenha o número de alternativas do material (4 ou 5). Tire a letra do início do texto de cada alternativa.
- "raciocinio": o comentário/resolução do material, completo. Se o material não trouxer comentário, escreva uma explicação curta e só com o que é consagrado na literatura (Sabiston, Schwartz, diretrizes oficiais), começando por "Comentário do Claude (o material não trazia comentário): ". Sem certeza, diga que há incerteza em vez de extrapolar.
- "analise": comentário por letra, só se o material trouxer; senão deixe {}.
- "perola" e "resumo": só se o material trouxer algo equivalente; senão "".
- "e_classificacao": true se a questão cobra uma classificação, estadiamento, escore, grau ou critério (ou exige classificar o caso); false se não.
- "grupo": se a questão for de uma destas classificações já existentes no banco, use o id dela; senão "".
${grupos}${novos ? '\n' + novos : ''}
- "classificacao": nome curto e correto da classificação cobrada (ex.: "Child-Pugh", "Bismuth-Corlette", "TNM do esôfago (AJCC 8)").
- "tipo": uma letra. c = clínica ou de gravidade; m = anatômica ou morfológica; h = histológica ou de risco tumoral; t = estadiamento ou ressecabilidade; e = escore ou critério diagnóstico/prognóstico; p = complicação pós-operatória.
- "tema": "Área — Assunto específico" (ex.: "Vias biliares — Bismuth-Corlette").
- Português do Brasil, texto simples, sem Markdown; listas com linhas que começam com "• ".
Responda SOMENTE com um array JSON (pode ser [] se não houver questão completa), sem texto antes ou depois:
[{"numero_no_material":"12","e_classificacao":true,"grupo":"","classificacao":"Child-Pugh","tipo":"e","tema":"Fígado — Child-Pugh","enunciado":"...","alternativas":{"A":"...","B":"...","C":"...","D":"...","E":"..."},"gabarito":"B","raciocinio":"...","analise":{},"perola":"","resumo":""}]`;
  }
  function normalizarClx(q) {
    if (!q || typeof q !== 'object') return null;
    const s = (v) => (v == null ? '' : Array.isArray(v) ? v.map((x) => String(x)).join('\n') : typeof v === 'object' ? Object.values(v).join('\n') : String(v)).replace(/\*\*/g, '').trim();
    const alt = q.alternativas || {};
    const ls = LETRAS.filter((L) => s(alt[L]));
    const g = s(q.gabarito).toUpperCase().replace(/[^A-E]/g, '').charAt(0);
    if (ls.length < 4 || ls.join('') !== LETRAS.slice(0, ls.length).join('') || !ls.includes(g) || !s(q.enunciado)) return null;
    const an = {}; for (const L of ls) { const t = s(q.analise?.[L]); if (t) an[L] = t; }
    let tema = s(q.tema) || 'Classificações';
    if (!tema.includes(' — ')) tema = tema.replace(/\s+[-–:]\s+/, ' — ');
    if (!tema.includes(' — ')) tema = `${tema} — ${s(q.classificacao) || 'Classificação'}`;
    let grupo = s(q.grupo);
    if (!CL_GRUPO[grupo]) {
      const nome = s(q.classificacao).replace(/^classifica[çc][ãa]o (de |da |do )?/i, '').slice(0, 70) || subDe({ tema }) || 'Outras';
      const tipo = CL_TIPO[s(q.tipo).toLowerCase()] && s(q.tipo).toLowerCase() !== 'o' ? s(q.tipo).toLowerCase() : 'o';
      const igual = [...CLX.qs.values()].map((x) => x.clGrupo).find((x) => x && x.startsWith('x:') && x.slice(4).toLowerCase() === nome.toLowerCase());
      grupo = igual || `x:${tipo}:${nome}`;
    }
    return {
      tema, enunciado: s(q.enunciado), alternativas: Object.fromEntries(ls.map((L) => [L, s(alt[L]).replace(/^[A-E][).:-]\s+/, '')])), gabarito: g,
      raciocinio: s(q.raciocinio), analise: an, perola: s(q.perola), resumo: s(q.resumo), clGrupo: grupo, numOrig: s(q.numero_no_material).slice(0, 12),
      eClass: q.e_classificacao !== false,
    };
  }
  async function importarClx() {
    if (CLX.job || !GQ.sample || !S.db) return;
    const fonte = CLX.arquivo; const colado = CLX.texto.trim();
    const nome = fonte ? fonte.name : 'Texto colado';
    const imp = 'imp-' + Date.now().toString(36);
    const job = CLX.job = { imp, nome, msg: 'Lendo o material…', feitos: 0, trechos: 0, prontos: 0, fora: 0, repetidas: 0, ctrl: new AbortController() };
    CLX.erro = null; CLX.aviso = null; renderClassif();
    const atualizar = () => { if (S.view === 'classificacoes') renderClassif(); };
    let erro = null; const ns = [];
    try {
      let txt = colado;
      if (fonte) {
        if (/\.pdf$/i.test(fonte.name) || fonte.type === 'application/pdf') {
          const pags = await extrairTexto(fonte, (i, t) => { job.msg = `Lendo o PDF · página ${i} de ${t}`; atualizar(); });
          txt = pags.map((t, i) => `[p. ${i + 1}]\n${t}`).join('\n');
          if (pags.join('').replace(/\s/g, '').length < 200) throw { msgUser: 'Este PDF quase não tem texto selecionável (parece escaneado). Use um PDF com texto ou cole o texto das questões.' };
        } else txt = await fonte.text();
      }
      txt = txt.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
      if (txt.length < 80) throw { msgUser: 'Não encontrei texto suficiente no material.' };
      const partes = trechosClx(txt); job.trechos = partes.length; job.msg = '';
      await S.db.doc('climports/' + imp).set({ id: imp, nome, em: new Date().toISOString(), total: 0, ns: [], status: 'importando' });
      const vistos = new Set();
      for (const b of S.bancos) for (const q of b.questoes) vistos.add(chaveEnun(q.enunciado));
      let prox = 0;
      const proxN = () => Math.max(0, ...[...CLX.qs.values()].map((q) => q.n), ...ns) + 1;
      const worker = async () => {
        while (prox < partes.length && !job.ctrl.signal.aborted) {
          const i = prox++;
          try {
            const arr = await GQ.sample.json(promptClx(partes[i], i + 1, partes.length, nome), { modelTier: 'complex', signal: job.ctrl.signal, cache: false });
            const brutas = Array.isArray(arr) ? arr : Array.isArray(arr?.questoes) ? arr.questoes : [];
            for (const b of brutas) {
              const q = normalizarClx(b); if (!q) continue;
              if (!q.eClass) { job.fora++; continue; }
              const k = chaveEnun(q.enunciado); if (vistos.has(k)) { job.repetidas++; continue; }
              vistos.add(k); delete q.eClass;
              const n = proxN(); ns.push(n);
              const reg = { banco: CLX.id, imp, n, ...q };
              CLX.qs.set(`${CLX.id}__${n}`, reg);
              await S.db.doc(`clquestoes/${CLX.id}__${n}`).set(reg);
              job.feitos++;
            }
          } catch (e) { if (!erro || e?.code !== 'cancelled') erro = e; if (FATAIS.includes(e?.code)) job.ctrl.abort(); }
          job.prontos++; montarClx(); atualizar();
        }
      };
      await Promise.all(Array.from({ length: CLX_PARALELO }, worker));
    } catch (e) { erro = e; }
    try {
      if (ns.length) await S.db.doc('climports/' + imp).set({ id: imp, nome, em: new Date().toISOString(), total: ns.length, ns, status: erro ? 'parcial' : 'pronto' });
      else await S.db.doc('climports/' + imp).delete();
    } catch (e) { registrarErro('salvar climports', e, true); }
    CLX.job = null; montarClx();
    const extra = [job.fora ? `${job.fora} não tratavam de classificação e ficaram de fora` : '', job.repetidas ? `${job.repetidas} já estavam no banco` : ''].filter(Boolean).join('; ');
    if (job.feitos && !erro) { CLX.aviso = `${job.feitos} ${job.feitos === 1 ? 'questão entrou' : 'questões entraram'} no banco.${extra ? ' ' + extra[0].toUpperCase() + extra.slice(1) + '.' : ''}`; CLX.arquivo = null; CLX.texto = ''; }
    else if (erro) CLX.erro = (job.feitos ? `${job.feitos} questões entraram no banco. ` : '') + erroGeracao(erro);
    else CLX.erro = 'Não encontrei questões completas (com alternativas e gabarito) sobre classificações nesse material.' + (extra ? ' ' + extra[0].toUpperCase() + extra.slice(1) + '.' : '');
    safeRender();
  }
  async function excluirImpClx(imp) {
    const m = CLX.imps.get(imp); if (!m || !S.db) return;
    const ns = new Set(m.ns || []);
    for (const [k, q] of [...CLX.qs]) if (q.imp === imp || ns.has(q.n)) {
      CLX.qs.delete(k);
      try { await S.db.doc('clquestoes/' + k).delete(); } catch (e) { registrarErro('apagar clquestoes', e, false); }
      if (S.resp.has(k)) { S.resp.delete(k); try { await S.db.doc('respostas/' + k).delete(); } catch (e) { registrarErro('apagar respostas', e, false); } }
      if (S.notas.has(k)) { S.notas.delete(k); try { await S.db.doc('notas/' + k).delete(); } catch (e) { registrarErro('apagar notas', e, false); } }
      if (S.hl.has(k)) { S.hl.delete(k); try { await S.db.doc('destaques/' + k).delete(); } catch (e) { registrarErro('apagar destaques', e, false); } }
    }
    try { await S.db.doc('climports/' + imp).delete(); } catch (e) { registrarErro('apagar climports', e, false); }
    CLX.imps.delete(imp); CLX.armado = null; montarClx(); toast('Importação excluída.'); safeRender();
  }
  function cardAnexar() {
    const card = el('div', { class: 'card clx', id: 'clx-card' });
    card.append(el('div', { class: 'gq-jh' }, el('div', {}, el('h2', { text: 'Anexar questões de classificação' }),
      el('p', { class: 'hint', style: 'margin:6px 0 0', text: 'O Claude transcreve as questões do seu material (enunciado, alternativas, gabarito e comentário), identifica a classificação de cada uma e soma ao banco "Classificações anexadas". Nada é inventado: questão sem gabarito fica de fora.' })),
      CLX.job ? null : el('button', { class: 'linkbtn', onclick: () => { CLX.aberto = false; renderClassif(); }, text: 'Fechar' })));
    if (CLX.erro) card.append(el('div', { class: 'gq-erro', role: 'alert' }, el('span', { text: CLX.erro }), el('button', { class: 'linkbtn', onclick: () => { CLX.erro = null; renderClassif(); }, text: 'Fechar' })));
    if (CLX.aviso) card.append(el('div', { class: 'clx-ok', role: 'status' }, el('span', { text: CLX.aviso }), el('button', { class: 'linkbtn', onclick: () => { CLX.aviso = null; renderClassif(); }, text: 'Fechar' })));
    if (CLX.job) {
      const j = CLX.job; const p = j.trechos ? Math.round((j.prontos / j.trechos) * 100) : 0;
      card.append(el('div', { class: 'gq-bar', role: 'progressbar', 'aria-valuenow': String(p), 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('i', { style: `width:${Math.max(3, p)}%` })),
        el('p', { class: 'gq-st', text: j.msg || `${j.nome} · trecho ${Math.min(j.prontos + 1, j.trechos)} de ${j.trechos} · ${j.feitos} ${j.feitos === 1 ? 'questão' : 'questões'} no banco` }),
        el('div', { class: 'gq-go' }, el('button', { class: 'btn', onclick: () => j.ctrl.abort(), text: 'Parar' }),
          el('span', { class: 'mut', text: 'Cada trecho leva cerca de 1 minuto e já fica salvo. Não feche a página.' })));
    } else if (GQ.sampleOk === false || !S.db) {
      card.append(el('p', { class: 'hint', style: 'margin:0', text: 'Disponível só no Claude: abra o ARCCORE pelo app do Claude ou por claude.ai para anexar questões. No app Android as questões já anexadas aparecem quando você atualizar o APK.' }));
    } else {
      const f = CLX.arquivo;
      const input = el('input', { type: 'file', accept: 'application/pdf,.pdf,text/plain,.txt,.md', class: 'gq-file', id: 'clx-file', onchange: (e) => {
        const a = e.target.files?.[0]; if (!a) return;
        if (a.size > 20 * 1024 * 1024) { toast('O arquivo tem mais de 20 MB.'); return; }
        CLX.arquivo = a; renderClassif();
      } });
      const ta = el('textarea', { class: 'gq-in clx-txt', id: 'clx-txt', rows: '5', placeholder: 'Cole aqui as questões com gabarito e comentários', oninput: (e) => { CLX.texto = e.target.value; const b = $('#clx-go'); if (b) b.disabled = !(CLX.arquivo || CLX.texto.trim()) || GQ.sampleOk !== true; } });
      ta.value = CLX.texto;
      card.append(
        el('label', { class: 'gq-drop' + (f ? ' tem' : '') }, input,
          el('span', { class: 'gq-dt', text: f ? f.name : 'Anexar PDF ou arquivo de texto' }),
          el('span', { class: 'mut', text: f ? `${(f.size / 1048576).toFixed(1).replace('.', ',')} MB · toque para trocar` : 'PDF com texto selecionável ou .txt, até 20 MB' })),
        f ? el('button', { class: 'linkbtn', style: 'justify-self:start', onclick: () => { CLX.arquivo = null; renderClassif(); }, text: 'Tirar o arquivo' }) : el('label', { class: 'gq-f' }, el('span', { class: 'eyebrow', text: 'Ou cole o texto' }), ta),
        el('div', { class: 'gq-go' },
          el('button', { class: 'btn primary', id: 'clx-go', disabled: !(f || CLX.texto.trim()) || GQ.sampleOk !== true, onclick: importarClx, text: GQ.sampleOk === null ? 'Conectando ao Claude…' : 'Importar questões' }),
          el('span', { class: 'mut', text: 'Usa o modelo mais avançado da sua conta' })));
    }
    const imps = [...CLX.imps.values()].sort((a, z) => String(z.em).localeCompare(String(a.em)));
    if (imps.length) {
      card.append(el('h3', { class: 'clx-h', text: 'Materiais já anexados' }), el('div', { class: 'clx-imps' }, imps.map((m) => {
        const armado = CLX.armado === m.id;
        return el('div', { class: 'clx-imp' },
          el('div', {}, el('b', { text: m.nome }), el('small', { text: `${m.total || 0} questões · ${new Date(m.em).toLocaleDateString('pt-BR')}${m.status === 'importando' ? ' · importando' : m.status === 'parcial' ? ' · parcial' : ''}` })),
          el('button', { class: 'btn sm warn' + (armado ? ' armed' : ''), disabled: !!CLX.job, onclick: () => { if (armado) excluirImpClx(m.id); else { CLX.armado = m.id; renderClassif(); } }, text: armado ? 'Confirmar exclusão' : 'Excluir' }));
      })));
    }
    return card;
  }

