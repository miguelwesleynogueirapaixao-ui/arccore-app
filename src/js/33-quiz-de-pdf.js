  // ---------- quiz de PDF: questões geradas pelo Claude a partir de um PDF anexado ----------
  // Prompt do Miguel, usado sem alteração em TODA geração (vai no início de cada chamada).
  const PROMPT_PROFESSOR = `Você é professor titular de Cirurgia, especialista na elaboração de questões de residência médica de alto nível (R+) e título de especialista, com profundo conhecimento das bancas ENARE, IAMSPE, SUS-SP, USP-SP, USP-RP, UNICAMP e TE-CBC. Sua missão é criar questões objetivas de múltipla escolha com altíssimo grau de dificuldade, utilizando o PDF teórico como BASE PRINCIPAL DE CONTEÚDO e referências médicas atualizadas como COMPLEMENTAÇÃO E VALIDAÇÃO TÉCNICA. Transforme o PDF em um SISTEMA COMPLETO DE ESTUDO no qual: ✅ O aluno aprenda TODO o conteúdo pelas questões e comentários ✅ Os comentários substituam a leitura teórica tradicional ✅ O material reproduza o estilo e nível das provas R+/TE-CBC ✅ Cada resposta seja justificada com trechos do PDF, referências confiáveis, evidências atuais e diretrizes reconhecidas. 📌 QUESTÕES COM IMAGENS: Exatamente 10% das questões devem conter imagens indispensáveis à resolução, integradas ao enunciado. Utilize radiografias, tomografias, endoscopias, imagens intraoperatórias, anatomopatológicas ou diagramas pertinentes. Exija interpretação de achados visuais para definir diagnóstico, classificação ou conduta. Não utilize imagens meramente ilustrativas nem descreva no texto o achado que deve ser identificado. Use imagens autênticas do PDF ou de fontes científicas confiáveis, com identificação da fonte e autorização de uso quando necessária. Explique os achados visuais no gabarito. ⚠️ É PROIBIDO: ❌ Inventar informações, conceitos, classificações ou dados epidemiológicos ❌ Criar justificativas fantasiosas ou recomendações sem respaldo ❌ Atribuir condutas a diretrizes sem comprovação ❌ Produzir alucinações médicas. 📌 TODAS AS INFORMAÇÕES DEVEM estar no PDF OU ser sustentadas por referências reconhecidas. Na ausência de base suficiente, limite-se ao conteúdo comprovado, informe incertezas e evite extrapolações.`;

  const GQ = { metas: new Map(), sample: null, sampleOk: null, arquivo: null, titulo: '', alvo: 20, job: null, armado: null };
  const LOTE = 4, PARALELO = 2, MAX_TXT = 190000;
  const FIG_POR_LOTE = 4, FRACAO_IMAGEM = 0.1; // até 4 figuras do PDF por lote; 10% das questões com imagem (prompt do Miguel)
  const QTDS = [10, 20, 30, 50];
  const FATAIS = ['not_granted', 'rate_limited', 'sampling_disabled', 'session_expired', 'capability_disabled', 'capability_removed', 'not_declared'];
  const enc = new TextEncoder();
  const nBytes = (s) => enc.encode(s).length;

  async function prepararSample() {
    try { GQ.sample = await window.claude?.use?.('sample'); } catch { GQ.sample = null; }
    GQ.sampleOk = !!GQ.sample;
    try { const lim = await GQ.sample?.limits?.(); GQ.imgOk = !!lim?.images; GQ.maxImg = Math.min(FIG_POR_LOTE, lim?.images?.maxCount || FIG_POR_LOTE); } catch { GQ.imgOk = false; }
    if (S.view === 'pdfquiz') renderPdfQuiz();
    if (S.view === 'classificacoes') renderClassif();
    prepararIamImg();
  }

  const validaQ = (q) => q && LETRAS.includes(q.gabarito) && q.alternativas && q.enunciado;
  function montarBancoGerado(meta, qs) {
    qs = qs.filter(validaQ).sort((a, z) => a.n - z.n);
    let b = banco(meta.id);
    if (!qs.length) { if (b) removerBancoGerado(meta.id); return null; }
    if (!b) { b = { id: meta.id, gerado: true }; S.gerados.push(b); }
    Object.assign(b, { titulo: meta.titulo, pdf: meta.pdf, arquivo: null, questoes: qs, porN: new Map(qs.map((q) => [q.n, q])), temas: [...new Set(qs.map(temaDe))], total: qs.length });
    return b;
  }
  function removerBancoGerado(id) {
    const i = S.gerados.findIndex((b) => b.id === id);
    if (i >= 0) S.gerados.splice(i, 1);
    if (S.bancoId === id) { S.bancoId = S.bancoMain || S.bancos[0]?.id; S.lista = []; }
    if (S.stBanco === id) S.stBanco = '*';
    if (S.apBanco === id) S.apBanco = null;
  }
  async function carregarGerado(id) {
    const meta = GQ.metas.get(id);
    if (!meta || !S.db || GQ.job?.id === id) return;
    const b0 = banco(id);
    if (b0 && b0.questoes.length === (meta.total || 0)) { b0.titulo = meta.titulo; return; }
    try {
      const snap = await S.db.collection('gquestoes').where('banco', '==', id).limit(1000).get();
      if (GQ.job?.id === id) return;
      montarBancoGerado(meta, snap.docs.map((d) => d.data()));
      safeRender();
      if (S.view === 'pdfquiz') renderPdfQuiz();
    } catch (e) { registrarErro('carregar questões do Quiz de PDF', e, 'Não consegui carregar as questões de um Quiz de PDF. Recarregue a página.'); }
  }
  function ouvirGerados(db) {
    db.collection('gerados').limit(200).onSnapshot((snap) => {
      GQ.metasProntas = true;
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') { GQ.metas.delete(ch.doc.id); if (GQ.job?.id !== ch.doc.id) removerBancoGerado(ch.doc.id); }
        else { GQ.metas.set(ch.doc.id, ch.doc.data()); carregarGerado(ch.doc.id); }
      }
      if (S.view === 'pdfquiz') renderPdfQuiz();
    }, () => {});
  }
  function paginaGerada(b, q) {
    const p = Array.isArray(q.paginas) ? q.paginas.find((x) => Number.isFinite(x) && x > 0) : null;
    return p ? { num: null, titulo: b.titulo, pagina: p } : null;
  }

  // ---- PDF -> texto por página ----
  // comFiguras: também acha as figuras de cada página e devolve o documento aberto (para recortá-las depois)
  async function extrairTexto(fonte, onProg, comFiguras = false) {
    const lib = await carregarPdfjs();
    const dados = new Uint8Array(await fonte.arrayBuffer());
    const doc = await lib.getDocument({ data: dados, isEvalSupported: false }).promise;
    const paginas = [], figs = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      let t = '';
      for (const it of tc.items) t += (it.str || '') + (it.hasEOL ? '\n' : ' ');
      paginas.push(t.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim());
      if (comFiguras) { try { figs.push(...(await figurasDaPagina(lib, pg)).map((f) => ({ p: i, ...f }))); } catch (e) { registrarErro('figuras do PDF', e, false); } }
      pg.cleanup?.();
      onProg?.(i, doc.numPages);
    }
    if (!comFiguras) { try { await doc.destroy(); } catch {} return paginas; }
    return { paginas, figs: tirarRepetidas(figs), doc };
  }

  // ---- figuras do PDF (para as questões com imagem) ----
  // caixa de cada imagem desenhada na página, em frações da página (0 a 1, origem no canto superior esquerdo)
  async function figurasDaPagina(lib, pg) {
    const O = lib.OPS, mult = lib.Util.transform;
    const vp = pg.getViewport({ scale: 1 }), W = vp.width, H = vp.height;
    const ops = await pg.getOperatorList();
    let ctm = vp.transform.slice(); const pilha = [];
    const caixas = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i], a = ops.argsArray[i];
      if (fn === O.save) pilha.push(ctm);
      else if (fn === O.restore) ctm = pilha.pop() || ctm;
      else if (fn === O.transform) ctm = mult(ctm, a);
      else if (fn === O.paintFormXObjectBegin) { pilha.push(ctm); if (Array.isArray(a?.[0]) && a[0].length === 6) ctm = mult(ctm, a[0]); }
      else if (fn === O.paintFormXObjectEnd) ctm = pilha.pop() || ctm;
      else if (fn === O.paintImageXObject || fn === O.paintInlineImageXObject || fn === O.paintImageXObjectRepeat) {
        const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        const c = { x0: Math.max(0, Math.min(...xs)) / W, y0: Math.max(0, Math.min(...ys)) / H, x1: Math.min(W, Math.max(...xs)) / W, y1: Math.min(H, Math.max(...ys)) / H };
        if (c.x1 > c.x0 && c.y1 > c.y0) caixas.push(c);
      }
    }
    // junta pedaços que se encostam (imagens partidas em faixas)
    const juntas = [];
    for (const c of caixas) {
      const j = juntas.find((x) => c.x0 <= x.x1 + 0.01 && c.x1 >= x.x0 - 0.01 && c.y0 <= x.y1 + 0.01 && c.y1 >= x.y0 - 0.01);
      if (!j) { juntas.push({ ...c }); continue; }
      j.x0 = Math.min(j.x0, c.x0); j.y0 = Math.min(j.y0, c.y0); j.x1 = Math.max(j.x1, c.x1); j.y1 = Math.max(j.y1, c.y1);
    }
    const area = (c) => (c.x1 - c.x0) * (c.y1 - c.y0);
    return juntas
      .filter((c) => (c.x1 - c.x0) * W >= 70 && (c.y1 - c.y0) * H >= 70 && area(c) >= 0.03 && area(c) <= 0.92)
      .sort((a, z) => area(z) - area(a)).slice(0, 3);
  }
  // logotipos e enfeites se repetem no mesmo lugar em várias páginas: saem
  function tirarRepetidas(figs) {
    const assin = (f) => [f.x0, f.y0, f.x1, f.y1].map((v) => Math.round(v * 50)).join(',');
    const conta = new Map(); for (const f of figs) conta.set(assin(f), (conta.get(assin(f)) || 0) + 1);
    return figs.filter((f) => conta.get(assin(f)) < 3);
  }
  const areaFig = (f) => (f.x1 - f.x0) * (f.y1 - f.y0);
  const figsDoLote = (job, l) => (job.figs || []).filter((f) => f.p >= l.de && f.p <= l.ate)
    .sort((a, z) => areaFig(z) - areaFig(a)).slice(0, GQ.maxImg || FIG_POR_LOTE)
    .sort((a, z) => a.p - z.p || a.y0 - z.y0);
  // 10% das questões (arredondado) com imagem, espalhadas pelos lotes que têm figuras na sua faixa de páginas
  function distribuirImagens(job, lotes) {
    for (const l of lotes) l.img = 0;
    if (!job.figs?.length) return 0;
    const alvo = Math.round(lotes.reduce((s, l) => s + l.k, 0) * FRACAO_IMAGEM);
    const com = lotes.map((l) => ({ l, max: Math.min(l.k, 2, figsDoLote(job, l).length) })).filter((x) => x.max > 0);
    let dados = 0;
    for (let j = 0; j < alvo && com.length; j++) {
      const ini = Math.floor(((j + 0.5) * com.length) / alvo) % com.length;
      for (let t = 0; t < com.length; t++) { const x = com[(ini + t) % com.length]; if (x.l.img < x.max) { x.l.img++; dados++; break; } }
    }
    return dados;
  }
  // recorta a figura da página renderizada (JPEG de até 1600 px)
  function recortarFigura(job, f) {
    const chave = [f.p, f.x0, f.y0].join(':');
    if (!job.recortes.has(chave)) {
      const pr = (async () => {
        const pg = await job.doc.getPage(f.p);
        const vp1 = pg.getViewport({ scale: 1 });
        const esc = Math.min(3000 / vp1.width, 4, Math.max(1.5, 1400 / ((f.x1 - f.x0) * vp1.width)));
        const vp = pg.getViewport({ scale: esc });
        const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
        await pg.render({ canvasContext: cx, viewport: vp }).promise;
        const m = 0.006, sx = Math.max(0, (f.x0 - m) * cv.width), sy = Math.max(0, (f.y0 - m) * cv.height);
        const sw = Math.min(cv.width, (f.x1 + m) * cv.width) - sx, sh = Math.min(cv.height, (f.y1 + m) * cv.height) - sy;
        const r = Math.min(1, 1600 / Math.max(sw, sh));
        const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(sw * r)); out.height = Math.max(1, Math.round(sh * r));
        out.getContext('2d').drawImage(cv, sx, sy, sw, sh, 0, 0, out.width, out.height);
        cv.width = cv.height = 0;
        const blob = await new Promise((ok) => out.toBlob(ok, 'image/jpeg', 0.86));
        if (!blob) throw new Error('recorte vazio');
        return new File([blob], `figura-p${f.p}.jpg`, { type: 'image/jpeg' });
      })();
      pr.catch(() => job.recortes.delete(chave));
      job.recortes.set(chave, pr);
    }
    return job.recortes.get(chave);
  }
  // divide o texto em trechos que cabem numa chamada (o PDF inteiro vai junto quando cabe)
  function segmentar(paginas) {
    const segs = []; let cur = null;
    paginas.forEach((t, i) => {
      let txt = `[p. ${i + 1}]\n${t}\n`;
      if (nBytes(txt) > MAX_TXT) txt = txt.slice(0, Math.floor(MAX_TXT / 3));
      const by = nBytes(txt);
      if (!cur || cur.bytes + by > MAX_TXT) { cur = { de: i + 1, ate: i + 1, pags: [], bytes: 0 }; segs.push(cur); }
      cur.pags.push({ p: i + 1, txt, bytes: by }); cur.bytes += by; cur.ate = i + 1;
    });
    return segs;
  }
  // reparte k questões pelo PDF inteiro: cada lote foca numa faixa de páginas, na ordem do PDF
  function planejarLotes(segs, k, base) {
    const total = segs.reduce((s, x) => s + x.bytes, 0) || 1;
    const cota = segs.map((s) => (k * s.bytes) / total);
    const q = cota.map(Math.floor);
    const falta = k - q.reduce((a, b) => a + b, 0);
    cota.map((c, i) => [c - q[i], i]).sort((a, z) => z[0] - a[0]).slice(0, falta).forEach(([, i]) => q[i]++);
    const lotes = []; let n = base;
    segs.forEach((s, si) => {
      const m = Math.ceil(q[si] / LOTE); if (!m) return;
      const alvo = s.bytes / m; const faixas = []; let acc = 0, ini = 0;
      for (let j = 0; j < s.pags.length; j++) {
        acc += s.pags[j].bytes;
        if ((faixas.length < m - 1 && acc >= alvo * (faixas.length + 1)) || j === s.pags.length - 1) { faixas.push([s.pags[ini].p, s.pags[j].p]); ini = j + 1; }
      }
      while (faixas.length < m) faixas.push(faixas[faixas.length - 1]);
      let resto = q[si];
      faixas.forEach(([de, ate], j) => { const kk = Math.min(LOTE, Math.ceil(resto / (m - j))); if (!kk) return; resto -= kk; lotes.push({ seg: si, de, ate, k: kk, inicio: n }); n += kk; });
    });
    return lotes;
  }

  function instrucaoImagens(l, figs) {
    if (!l.img || !figs.length) return '- Imagens: neste lote não há figura do PDF disponível. Não crie questões que dependam de imagem nem cite figuras, exames ou fotos que o aluno não vai ver; deixe "figura": 0 em todas.';
    const lista = figs.map((f, i) => `Figura ${i + 1} = p. ${f.p}`).join('; ');
    return `- Imagens: anexei ${figs.length === 1 ? 'uma figura recortada' : figs.length + ' figuras recortadas'} do próprio PDF, nesta ordem: ${lista}. Exatamente ${l.img} ${l.img === 1 ? 'questão deste lote deve' : 'questões deste lote devem'} depender de uma dessas figuras para ser resolvida (interpretar o achado visual para definir diagnóstico, classificação ou conduta). Nessa questão: "figura" = número da figura usada (1 a ${figs.length}); o enunciado diz "Observe a imagem" e NÃO descreve o achado que deve ser identificado; não copie a legenda do PDF se ela entregar a resposta; "achados_imagem" explica o que a imagem mostra e como leva ao gabarito. Use uma figura por questão e não repita a mesma figura em duas questões. Se uma figura for só texto, tabela, logotipo ou estiver ilegível, não a use. Se nenhuma servir de verdade, faça a questão sem imagem, com "figura": 0, em vez de forçar. Nas demais questões, "figura": 0 e "achados_imagem": "".`;
  }

  function promptLote(job, l, figs = []) {
    const seg = job.segs[Math.min(l.seg, job.segs.length - 1)];
    const cobertos = job.qs.slice(-160).map((q) => `- ${q.tema}: ${q.enunciado.replace(/\s+/g, ' ').slice(0, 110)}…`).join('\n') || '- (nenhuma ainda)';
    const trecho = job.segs.length > 1 ? ` Abaixo está o trecho das páginas ${seg.de}–${seg.ate}.` : '';
    return `${PROMPT_PROFESSOR}

=== PDF TEÓRICO FORNECIDO (BASE PRINCIPAL DE CONTEÚDO) ===
Arquivo: ${job.pdf} (${job.paginas} páginas).${trecho} O texto foi extraído automaticamente do PDF; cada página começa com a marca [p. N].
<pdf>
${seg.pags.map((p) => p.txt).join('\n')}
</pdf>

=== TAREFA DESTA ETAPA (instruções do aplicativo de estudo) ===
Siga integralmente as regras acima. Crie exatamente ${l.k} ${l.k === 1 ? 'questão inédita' : 'questões inéditas'}, com conteúdo tirado principalmente das páginas ${l.de}–${l.ate} do PDF (o restante serve de contexto). O quiz é montado em etapas e, somadas, as questões devem cobrir todo o PDF.
- Cada questão explora um ponto diferente, priorizando o que mais cai nas bancas citadas. Não repita os pontos já cobertos por outras questões deste quiz:
${cobertos}
${instrucaoImagens(l, figs)}
- Padrão R+/TE-CBC: caso clínico sempre que o tema permitir, 5 alternativas (A a E) plausíveis e homogêneas, uma única correta. Varie a letra do gabarito entre as questões.
- "raciocinio": comentário completo, que ensine o tema inteiro desta questão como se substituísse a leitura do PDF (fisiopatologia, diagnóstico, classificação, conduta, valores de corte quando existirem).
- "analise": uma justificativa para cada letra, A a E, inclusive a correta.
- "apostila": trechos literais curtos do PDF que sustentam a resposta, um por linha, no formato p. N — “trecho copiado do PDF”.
- "evidencias": referências reconhecidas (tratados, diretrizes e estudos) que validam a resposta (obra ou diretriz e edição ou ano), uma por linha começando com "• ", dizendo o que cada uma sustenta. Não invente DOI, páginas de livro, nomes de estudos, números ou anos de que não tenha certeza. Se o PDF e a literatura não sustentarem algum ponto, escreva uma linha "Incerteza: ..." em vez de extrapolar.
- "paginas": números das páginas do PDF usadas na questão.
- Português do Brasil. Texto simples, sem Markdown e sem asteriscos; para listas use linhas que começam com "• "; para destacar um rótulo use "Rótulo: texto".
Responda SOMENTE com um array JSON de ${l.k} ${l.k === 1 ? 'objeto' : 'objetos'}, sem nenhum texto antes ou depois, neste formato:
[{"tema":"Tema geral — Subtema específico","nivel":"Difícil","perfil":"Banca cujo estilo a questão reproduz (ex.: USP-SP)","paginas":[12,13],"enunciado":"...","alternativas":{"A":"...","B":"...","C":"...","D":"...","E":"..."},"gabarito":"C","raciocinio":"...","analise":{"A":"...","B":"...","C":"...","D":"...","E":"..."},"perola":"Uma frase de alto rendimento para a prova","pegadinhas":"• ...","resumo":"• ...\\n• ...","apostila":"p. 12 — “...”","evidencias":"• Sabiston, 21ª ed. — ...","figura":0,"achados_imagem":""}]`;
  }

  function normalizarQ(q, n) {
    if (!q || typeof q !== 'object') return null;
    const s = (v) => (v == null ? '' : Array.isArray(v) ? v.map((x) => String(x)).join('\n') : typeof v === 'object' ? Object.values(v).join('\n') : String(v)).replace(/\*\*/g, '').trim();
    const alt = q.alternativas || {};
    const g = s(q.gabarito).toUpperCase().replace(/[^A-E]/g, '').charAt(0);
    if (!LETRAS.every((L) => s(alt[L])) || !LETRAS.includes(g) || !s(q.enunciado)) return null;
    const an = {}; for (const L of LETRAS) { const t = s(q.analise?.[L]); if (t) an[L] = t; }
    let tema = s(q.tema) || 'Geral';
    if (!tema.includes(' — ')) tema = tema.replace(/\s+[-–:]\s+/, ' — ');
    return {
      n, tema, nivel: s(q.nivel), perfil: s(q.perfil), enunciado: s(q.enunciado),
      alternativas: Object.fromEntries(LETRAS.map((L) => [L, s(alt[L]).replace(/^[A-E][).:-]\s+/, '')])), gabarito: g,
      raciocinio: s(q.raciocinio), analise: an, perola: s(q.perola), pegadinhas: s(q.pegadinhas), resumo: s(q.resumo),
      apostila: s(q.apostila), evidencias: s(q.evidencias),
      paginas: (Array.isArray(q.paginas) ? q.paginas : [q.paginas]).map(Number).filter((x) => Number.isFinite(x) && x > 0).slice(0, 8),
      _fig: Math.trunc(Number(q.figura)) || 0, _achados: s(q.achados_imagem),
    };
  }

  function erroGeracao(e) {
    const c = e?.code;
    if (e?.msgUser) return e.msgUser;
    if (c === 'not_granted') return 'O uso do Claude não foi permitido nesta página. Recarregue e escolha Permitir para gerar.';
    if (c === 'rate_limited') return 'Seu limite de uso do Claude foi atingido. As questões prontas estão salvas; complete o resto mais tarde.';
    if (c === 'sampling_disabled' || c === 'capability_disabled' || c === 'capability_removed' || c === 'not_declared') return 'A geração pelo Claude não está disponível nesta conta ou visualização.';
    if (c === 'session_expired') return 'Sua sessão do Claude expirou. Recarregue a página e tente de novo.';
    if (c === 'cancelled') return 'Geração interrompida. O que já estava pronto foi salvo.';
    return 'Algumas etapas falharam. O que ficou pronto foi salvo.';
  }

  function salvarMetaGQ(job, meta) {
    job.cadeia = (job.cadeia || Promise.resolve()).then(() => S.db.doc('gerados/' + meta.id).set({ ...meta, atualizado: new Date().toISOString() })).catch(() => {});
    return job.cadeia;
  }

  async function rodarLote(job, meta, l) {
    job.ativos.set(l.inicio, { ...l, chars: 0 }); atualizarJob();
    try {
      let figs = l.img && job.doc ? figsDoLote(job, l) : [], arquivos = [];
      if (figs.length) {
        const prontos = (await Promise.all(figs.map((f) => recortarFigura(job, f).then((a) => ({ f, a }), (e) => { registrarErro('recortar figura', e, false); return null; })))).filter(Boolean);
        figs = prontos.map((x) => x.f); arquivos = prontos.map((x) => x.a);
      }
      const prompt = promptLote(job, l, figs);
      const arr = await GQ.sample.json(prompt, {
        modelTier: 'complex', signal: job.ctrl.signal, cache: false, ...(arquivos.length ? { images: arquivos } : {}),
        onText: ({ text }) => { const a = job.ativos.get(l.inicio); if (a) { a.chars = text.length; atualizarJob(); } },
      });
      const brutas = Array.isArray(arr) ? arr : Array.isArray(arr?.questoes) ? arr.questoes : [];
      let lista = brutas.slice(0, l.k).map((q, i) => normalizarQ(q, l.inicio + i)).filter(Boolean);
      const usadas = new Set();
      for (const q of lista) {
        const k = q._fig, achados = q._achados; delete q._fig; delete q._achados;
        if (!(k >= 1 && k <= figs.length) || usadas.has(k)) continue;
        usadas.add(k);
        const f = figs[k - 1];
        try {
          const r = await AP.cap.assets.upload(arquivos[k - 1], { type: 'image/jpeg' });
          q.imagem = { arquivo: '/_blob/' + r.id, asset: r.id, credito: `Figura do PDF “${job.pdf}”, p. ${f.p}.`, tipo: 'clinica' };
          if (!q.paginas.includes(f.p)) q.paginas.unshift(f.p);
          if (achados) q.raciocinio = `Achados da imagem: ${achados}\n${q.raciocinio}`;
        } catch (e) { registrarErro('guardar figura do Quiz de PDF', e, false); q.semFigura = true; }
      }
      // questão escrita para uma figura que não pôde ser guardada não tem como ser resolvida: sai
      lista = lista.filter((q) => !q.semFigura);
      job.comFig = (job.comFig || 0) + lista.filter((q) => q.imagem).length;
      if (!lista.length) throw { code: 'invalid_json' };
      for (const q of lista) await S.db.doc(`gquestoes/${job.id}__${q.n}`).set({ banco: job.id, ...q });
      job.qs.push(...lista); job.feitos += lista.length;
      meta.total = job.qs.length;
      montarBancoGerado(meta, job.qs);
      salvarMetaGQ(job, meta);
      safeRender();
    } finally { job.ativos.delete(l.inicio); atualizarJob(); }
  }

  async function gerar({ id, arquivo, titulo, k, completar }) {
    if (GQ.job || !GQ.sample || !S.db) return;
    const novo = !GQ.metas.has(id);
    const job = GQ.job = { id, titulo, feitos: 0, alvo: k, ctrl: new AbortController(), ativos: new Map(), msg: 'Lendo o PDF…', qs: [...(banco(id)?.questoes || [])] };
    renderPdfQuiz();
    let meta = null, falhas = [], erro = null;
    try {
      const meta0 = GQ.metas.get(id);
      let fonte = arquivo;
      if (!fonte && meta0?.pdfAsset) { const r = await fetch('/_blob/' + meta0.pdfAsset); if (r.ok) fonte = await r.blob(); }
      if (!fonte) throw { msgUser: 'Não encontrei o PDF original deste quiz. Gere um quiz novo anexando o arquivo.' };
      const querFig = !!(GQ.imgOk && AP.cap.assets);
      const lido = await extrairTexto(fonte, (i, t) => { job.msg = `Lendo o PDF · página ${i} de ${t}`; atualizarJob(); }, querFig);
      const paginas = querFig ? lido.paginas : lido;
      if (querFig) { job.doc = lido.doc; job.figs = lido.figs; job.recortes = new Map(); }
      if (paginas.join('').replace(/\s/g, '').length < 400) throw { msgUser: 'Este PDF quase não tem texto selecionável (parece escaneado). Use um PDF com texto, ou passe o arquivo por OCR antes.' };
      job.segs = segmentar(paginas); job.paginas = paginas.length;
      meta = meta0 ? { ...meta0 } : { id, titulo, pdf: arquivo.name, paginas: paginas.length, total: 0, em: new Date().toISOString(), pdfAsset: null, pendentes: [] };
      job.pdf = meta.pdf;
      if (novo && AP.cap.assets) {
        job.msg = 'Guardando o PDF para consulta na aba Apostilas…'; atualizarJob();
        try {
          const r = await AP.cap.assets.upload(arquivo, { type: 'application/pdf' });
          meta.pdfAsset = r.id;
          const rec = { banco: id, assetId: r.id, nome: arquivo.name, titulo, tamanho: r.sizeBytes || arquivo.size, em: meta.em };
          AP.uploads.set(id, rec); AP.docKey = null;
          await S.db.doc('apostilas/' + id).set(rec);
        } catch (e) { registrarErro('guardar PDF do Quiz de PDF', e, false); }
      }
      const pend = meta.pendentes || [];
      const base = Math.max(0, ...job.qs.map((q) => q.n), ...pend.map((x) => x.inicio + x.k - 1)) + 1;
      const lotes = completar ? pend.slice() : planejarLotes(job.segs, k, base);
      if (completar) meta.pendentes = [];
      job.alvo = lotes.reduce((s, x) => s + x.k, 0);
      job.comImagem = distribuirImagens(job, lotes);
      meta.status = 'gerando';
      await salvarMetaGQ(job, meta);
      job.msg = '';
      let prox = 0;
      const worker = async () => {
        while (prox < lotes.length && !job.ctrl.signal.aborted) {
          const l = lotes[prox++];
          try { await rodarLote(job, meta, l); }
          catch (e) { falhas.push(l); if (e?.code !== 'cancelled' || !erro) erro = e; if (FATAIS.includes(e?.code)) job.ctrl.abort(); }
        }
      };
      await Promise.all(Array.from({ length: PARALELO }, worker));
      falhas = falhas.concat(lotes.slice(prox));
    } catch (e) { erro = e; }
    if (meta && S.db) {
      meta.pendentes = (meta.pendentes || []).concat(falhas).sort((a, z) => a.inicio - z.inicio);
      meta.total = job.qs.length; meta.status = meta.pendentes.length ? 'parcial' : 'pronto';
      if (novo && !meta.total) { try { await S.db.doc('gerados/' + id).delete(); } catch (e) { registrarErro('apagar gerados', e, false); } if (meta.pdfAsset) { try { await S.db.doc('apostilas/' + id).delete(); await AP.cap.assets?.delete(meta.pdfAsset); } catch (e) { registrarErro('apagar PDF do Quiz de PDF', e, false); } AP.uploads.delete(id); } }
      else await salvarMetaGQ(job, meta);
    }
    try { await job.doc?.destroy(); } catch {}
    job.doc = null; job.recortes?.clear();
    const feitos = job.feitos;
    GQ.job = null;
    if (meta && feitos) montarBancoGerado(meta, job.qs);
    if (feitos && !falhas.length && !erro) { toast(`Quiz pronto: ${feitos} questões novas` + (job.comFig ? `, ${job.comFig} com imagem do PDF.` : job.doc === null && job.figs && !job.figs.length ? ' (o PDF não tem figuras para questões com imagem).' : '.')); GQ.arquivo = null; GQ.titulo = ''; }
    else if (erro || falhas.length) { GQ.erro = (feitos ? `${feitos} questões foram criadas. ` : '') + erroGeracao(erro); }
    safeRender(); renderPdfQuiz();
  }

  async function excluirGerado(id) {
    const meta = GQ.metas.get(id);
    try {
      const snap = await S.db.collection('gquestoes').where('banco', '==', id).limit(1000).get();
      for (const d of snap.docs) {
        const a = d.data()?.imagem?.asset;
        if (a && AP.cap.assets) { try { await AP.cap.assets.delete(a); } catch (e) { registrarErro('apagar figura', e, false); } }
        await S.db.doc('gquestoes/' + d.id).delete();
      }
      for (const k of [...S.resp.keys()]) if (k.startsWith(id + '__')) { S.resp.delete(k); try { await S.db.doc('respostas/' + k).delete(); } catch (e) { registrarErro('apagar respostas', e, false); } }
      for (const k of [...S.notas.keys()]) if (k.startsWith(id + '__')) { S.notas.delete(k); try { await S.db.doc('notas/' + k).delete(); } catch (e) { registrarErro('apagar notas', e, false); } }
      for (const k of [...S.hl.keys()]) if (k.startsWith(id + '__')) { S.hl.delete(k); try { await S.db.doc('destaques/' + k).delete(); } catch (e) { registrarErro('apagar destaques', e, false); } }
      if (AP.uploads.has(id)) { AP.uploads.delete(id); try { await S.db.doc('apostilas/' + id).delete(); } catch (e) { registrarErro('apagar apostilas', e, false); } }
      if (meta?.pdfAsset && AP.cap.assets) { try { await AP.cap.assets.delete(meta.pdfAsset); } catch (e) { registrarErro('apagar arquivo', e, false); } }
      await S.db.doc('gerados/' + id).delete();
      GQ.metas.delete(id); removerBancoGerado(id); GQ.armado = null;
      toast('Quiz excluído.'); safeRender(); renderPdfQuiz();
    } catch { toast('Não consegui excluir agora. Tente de novo.'); }
  }

  // ---- tela ----
  let jobRaf = 0;
  function atualizarJob() {
    if (jobRaf) return;
    jobRaf = requestAnimationFrame(() => { jobRaf = 0; const c = $('#gq-job'); if (c && GQ.job) c.replaceWith(cardJob()); });
  }
  function cardJob() {
    const j = GQ.job; const p = j.alvo ? Math.round((j.feitos / j.alvo) * 100) : 0;
    const ativos = [...j.ativos.values()].sort((a, z) => a.inicio - z.inicio);
    return el('div', { class: 'card gq-job', id: 'gq-job' },
      el('div', { class: 'gq-jh' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Gerando' }), el('h2', { text: j.titulo })),
        el('button', { class: 'btn sm warn', onclick: () => j.ctrl.abort(), text: 'Parar' })),
      el('div', { class: 'gq-bar', role: 'progressbar', 'aria-valuenow': String(p), 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('i', { style: `width:${Math.max(p, j.feitos ? 2 : 0)}%` })),
      el('p', { class: 'gq-st', text: j.msg || `${j.feitos} de ${j.alvo} questões prontas` }),
      ativos.length ? el('ul', { class: 'gq-at' }, ativos.map((a) => el('li', {},
        el('span', { text: a.k === 1 ? `Questão ${a.inicio}` : `Questões ${a.inicio}–${a.inicio + a.k - 1}` }),
        el('span', { class: 'mut', text: `p. ${a.de === a.ate ? a.de : a.de + '–' + a.ate} · ${a.chars ? 'escrevendo (' + a.chars.toLocaleString('pt-BR') + ' caracteres)' : 'analisando o PDF…'}` })))) : null,
      el('p', { class: 'hint', text: 'Cada grupo de questões leva de 1 a 3 minutos e já fica salvo ao terminar. Você pode usar as outras abas; só não feche a página.' }));
  }
  function cardNovo() {
    const card = el('div', { class: 'card gq-novo' });
    if (GQ.erro) card.append(el('div', { class: 'gq-erro', role: 'alert' }, el('span', { text: GQ.erro }), el('button', { class: 'linkbtn', onclick: () => { GQ.erro = null; renderPdfQuiz(); }, text: 'Fechar' })));
    if (GQ.sampleOk === false || !S.db) {
      card.append(el('h2', { text: 'Disponível no Claude' }),
        el('p', { class: 'hint', text: 'A geração usa o Claude com a sua conta. Abra esta página pelo app do Claude ou por claude.ai para criar quizzes a partir de PDFs.' }));
      return card;
    }
    const input = el('input', { type: 'file', accept: 'application/pdf,.pdf', class: 'gq-file', id: 'gq-file', onchange: (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      if (f.type && f.type !== 'application/pdf') { toast('Escolha um arquivo PDF.'); return; }
      if (f.size > 20 * 1024 * 1024) { toast('O PDF tem mais de 20 MB. Comprima o arquivo e tente de novo.'); return; }
      GQ.arquivo = f; if (!GQ.titulo) GQ.titulo = f.name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim();
      renderPdfQuiz();
    } });
    const f = GQ.arquivo;
    card.append(
      el('label', { class: 'gq-drop' + (f ? ' tem' : '') }, input,
        el('span', { class: 'gq-ic', 'aria-hidden': 'true' }),
        el('span', { class: 'gq-dt', text: f ? f.name : 'Anexar PDF' }),
        el('span', { class: 'mut', text: f ? `${(f.size / 1048576).toFixed(1).replace('.', ',')} MB · toque para trocar` : 'PDF com texto selecionável, até 20 MB' })),
      el('label', { class: 'gq-f' }, el('span', { class: 'eyebrow', text: 'Nome do quiz' }),
        el('input', { type: 'text', class: 'gq-in', value: GQ.titulo, placeholder: 'Ex.: Cirurgia Hepatobiliar', maxlength: '80', oninput: (e) => { GQ.titulo = e.target.value; } })),
      el('div', { class: 'gq-f' }, el('span', { class: 'eyebrow', text: 'Quantas questões' }),
        el('div', { class: 'seg four', role: 'group', 'aria-label': 'Quantas questões' }, QTDS.map((n) => el('button', { type: 'button', 'aria-pressed': String(GQ.alvo === n), onclick: () => { GQ.alvo = n; renderPdfQuiz(); }, text: String(n) })))),
      el('details', { class: 'gq-prompt' }, el('summary', { text: 'Prompt usado em todas as gerações' }), el('p', { text: PROMPT_PROFESSOR })),
      el('p', { class: 'hint', text: GQ.imgOk ? '10% das questões saem com uma figura recortada do próprio PDF (radiografia, tomografia, foto cirúrgica, esquema), quando o PDF tem figuras nas páginas daquele trecho.' : 'Esta visualização do Claude não envia imagens: as questões sairão só com texto.' }),
      el('div', { class: 'gq-go' },
        el('button', { class: 'btn primary', disabled: !f || GQ.sampleOk !== true, onclick: () => {
          const titulo = (GQ.titulo || f.name.replace(/\.pdf$/i, '')).trim();
          gerar({ id: 'pdf-' + Date.now().toString(36), arquivo: f, titulo, k: GQ.alvo });
        }, text: GQ.sampleOk === null ? 'Conectando ao Claude…' : 'Gerar quiz' }),
        el('span', { class: 'mut', text: `Cerca de ${Math.max(2, Math.round((GQ.alvo / LOTE / PARALELO) * 2))} min · usa o modelo mais avançado da sua conta` })));
    const ic = card.querySelector('.gq-ic');
    if (ic) ic.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (f ? '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15l2 2 4-4"/>' : '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3"/>') + '</svg>';
    return card;
  }
  function listaGerados() {
    const metas = [...GQ.metas.values()].sort((a, z) => String(z.em).localeCompare(String(a.em)));
    const box = el('div', { class: 'gq-lista' }, el('h2', { class: 'gq-lh', text: 'Seus quizzes de PDF' }));
    if (!metas.length) { box.append(el('p', { class: 'hint', text: 'Os quizzes que você gerar ficam só aqui, separados dos bancos, com estatísticas próprias.' })); return box; }
    for (const m of metas) {
      const b = banco(m.id); const s = b ? resumoBanco(b) : { feitas: 0, certas: 0, p: 0 };
      const pend = (m.pendentes || []).reduce((t, x) => t + x.k, 0);
      const ocupado = !!GQ.job;
      const gerandoAqui = GQ.job?.id === m.id;
      const status = gerandoAqui ? 'gerando agora' : m.status === 'gerando' ? 'geração interrompida' : pend ? `${pend} por gerar` : null;
      box.append(el('div', { class: 'gq-item' },
        el('div', { class: 'gq-it' },
          el('h3', {}, b ? bdot(m.id) : null, m.titulo),
          el('div', { class: 'mut', text: [m.pdf, m.paginas ? `${m.paginas} p.` : null, `${m.total || 0} questões`, s.feitas ? `${s.feitas} respondidas · ${s.p}% de acerto` : null, status].filter(Boolean).join(' · ') })),
        el('div', { class: 'actions' },
          el('button', { class: 'btn sm primary', disabled: !b, onclick: () => iniciar(m.id, 'todas', 'ordem'), text: s.feitas ? 'Continuar' : 'Resolver' }),
          el('button', { class: 'btn sm', disabled: !b, onclick: () => { S.stBanco = m.id; S.stPdf = true; go('estatisticas'); }, text: 'Estatísticas' }),
          pend ? el('button', { class: 'btn sm', disabled: ocupado || !GQ.sampleOk, onclick: () => gerar({ id: m.id, titulo: m.titulo, k: pend, completar: true }), text: `Completar ${pend}` }) : null,
          el('button', { class: 'btn sm', disabled: ocupado || !GQ.sampleOk || !m.pdfAsset, title: m.pdfAsset ? null : 'O PDF original não foi guardado', onclick: () => gerar({ id: m.id, titulo: m.titulo, k: 10 }), text: '+10 questões' }),
          el('button', { class: 'btn sm warn' + (GQ.armado === m.id ? ' armed' : ''), disabled: gerandoAqui, onclick: () => {
            if (GQ.armado === m.id) excluirGerado(m.id);
            else { GQ.armado = m.id; renderPdfQuiz(); setTimeout(() => { if (GQ.armado === m.id) { GQ.armado = null; renderPdfQuiz(); } }, 4000); }
          }, text: GQ.armado === m.id ? 'Confirmar: apaga questões e respostas' : 'Excluir' })), b ? temasRzQuiz(b) : null));
    }
    return box;
  }
  function renderPdfQuiz() {
    const v = $('#v-pdfquiz'); if (!v) return;
    const ativo = document.activeElement;
    const digitando = ativo?.classList?.contains('gq-in') && v.contains(ativo);
    const pos = digitando ? ativo.selectionStart : null;
    const rz = RZ.aba === 'resumo';
    v.replaceChildren(
      el('div', { class: 'stats-head' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Gerado pelo Claude a partir do seu PDF' }), el('h1', { text: 'Quiz de PDF' })), abasPdf()),
      rz ? el('div', { class: 'gq-grid' }, RZ.job ? cardJobRz() : cardNovoRz(), listaResumos())
        : el('div', { class: 'gq-grid' }, GQ.job ? cardJob() : cardNovo(), listaGerados()));
    if (digitando) { const i = v.querySelector('.gq-in'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} } }
  }
