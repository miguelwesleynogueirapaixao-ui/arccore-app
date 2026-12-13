  // ---------- v47: Revisão rápida em PDF (sub-aba do Quiz de PDF) ----------
  // O Miguel anexa documentos; o Claude monta uma revisão rápida e precisa; o app desenha o PDF com o visual ARCCORE.
  // Dados: resumos/<rz-xxxx> {id,titulo,fontes:[{nome,paginas}],em,status gerando|pronto|erro,modo,temaId,conteudo,pdfAsset,emailEm}
  // O resumo aparece nas revisões do Cronograma (ligado ao tema por temaId ou pelo nome) e vai anexado no e-mail diário.
  const RZ = { metas: new Map(), prontas: false, aba: 'quiz', arquivos: [], titulo: '', modo: 'enxuto', cron: '', job: null, erro: null, armado: null, subindo: new Set() };
  try { RZ.aba = localStorage.getItem('questr-pdf-aba') === 'resumo' ? 'resumo' : 'quiz'; } catch {}
  const RZ_MODOS = { enxuto: { rot: 'Enxuto', sub: '2 a 4 páginas', ess: '5 a 7', sec: '4 a 8', pts: '3 a 6', auto: '6 a 8' }, completo: { rot: 'Completo', sub: '5 a 8 páginas', ess: '8 a 10', sec: '6 a 14', pts: '4 a 9', auto: '8 a 12' } };
  const RZ_COR = { ink: '#15202b', ink2: '#4a5866', ink3: '#7d8a97', line: '#d6dde4', acc: '#0b6e66', accSoft: '#dcefeb', bad: '#b3261e', badSoft: '#fbe4e2', pearl: '#8a5a00', pearlSoft: '#fdf3dc', zebra: '#f3f5f7' };
  const RZ_LOGO = (w = 30) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}" viewBox="0 0 32 32"><g transform="rotate(-40 16 15)"><rect x="0.5" y="14" width="17" height="3" rx="1.5" fill="${RZ_COR.ink}"/><rect x="16.6" y="14.2" width="1.8" height="2.6" rx=".5" fill="${RZ_COR.ink2}"/><path d="M18.2 14 L31.2 13.7 C30 16.9 25.8 18 18.2 17 Z" fill="${RZ_COR.acc}"/></g><path d="M6 28 Q16 25 26 28" fill="none" stroke="${RZ_COR.bad}" stroke-width="1.8" stroke-linecap="round"/></svg>`;

  function ouvirResumos(db) {
    db.collection('resumos').limit(300).onSnapshot((snap) => {
      RZ.prontas = true;
      for (const ch of snap.docChanges()) { if (ch.type === 'removed') RZ.metas.delete(ch.doc.id); else RZ.metas.set(ch.doc.id, ch.doc.data()); }
      if (S.view === 'pdfquiz') renderPdfQuiz();
      if (S.view === 'cronograma') renderCrono();
    }, () => {});
  }
  const rzProntos = () => [...RZ.metas.values()].filter((r) => r.status === 'pronto' && r.conteudo).sort((a, z) => String(z.em).localeCompare(String(a.em)));
  // resumos de um tema do cronograma: ligados pelo id do tema; sem ligação, pelo nome (mesma regra dos quizzes de PDF)
  function resumosDoTema(t) {
    const todos = rzProntos();
    const lig = todos.filter((r) => r.temaId === t.id || (!r.temaId && t.liga && r.quiz && r.quiz === t.liga.b && (t.liga.t === '*' || r.tema === '*' || r.tema === t.liga.t)));
    if (lig.length) return lig;
    const ws = palavrasTema(t.nome); if (!ws.length) return [];
    const precisa = Math.max(1, Math.ceil(ws.length / 2));
    return todos.filter((r) => !r.temaId && (() => { const xs = palavrasTema(`${r.titulo} ${(r.fontes || []).map((f) => f.nome).join(' ')}`); return ws.filter((w) => xs.some((y) => casaPal(w, y))).length >= precisa; })());
  }

  // ---- leitura dos arquivos ----
  async function textoDeArquivo(f, onProg) {
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') return extrairTexto(f, onProg);
    const t = await f.text();
    // texto simples: quebra em "páginas" de ~3.500 caracteres para as citações
    const out = []; for (let i = 0; i < t.length; i += 3500) out.push(t.slice(i, i + 3500).trim());
    return out.length ? out : [''];
  }
  const rzLimpo = (v) => (v == null ? '' : String(v)).replace(/\*\*/g, '').replace(/^\s*[•\-–]\s+/, '').trim();
  const rzLista = (v, max = 40) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => (typeof x === 'string' ? rzLimpo(x) : x)).filter((x) => x && (typeof x !== 'string' || x.length > 1)).slice(0, max);
  function rzNormal(o) {
    if (!o || typeof o !== 'object') return null;
    const secoes = rzLista(o.secoes, 30).map((s) => {
      if (!s || typeof s !== 'object') return null;
      const tb = s.tabela && Array.isArray(s.tabela.colunas) && Array.isArray(s.tabela.linhas) && s.tabela.colunas.length && s.tabela.linhas.length
        ? { titulo: rzLimpo(s.tabela.titulo), colunas: s.tabela.colunas.map(rzLimpo).slice(0, 6), linhas: s.tabela.linhas.filter(Array.isArray).slice(0, 20).map((l) => s.tabela.colunas.slice(0, 6).map((_, i) => rzLimpo(l[i]))) } : null;
      const x = { titulo: rzLimpo(s.titulo) || 'Tópico', pontos: rzLista(s.pontos, 14).filter((p) => typeof p === 'string'), tabela: tb, atencao: rzLimpo(s.atencao) };
      return x.pontos.length || x.tabela ? x : null;
    }).filter(Boolean);
    return {
      titulo: rzLimpo(o.titulo), subtitulo: rzLimpo(o.subtitulo),
      essencial: rzLista(o.essencial, 12).filter((p) => typeof p === 'string'), secoes,
      numeros: rzLista(o.numeros, 24).filter((n) => n && typeof n === 'object' && (n.valor || n.significado)).map((n) => ({ valor: rzLimpo(n.valor), significado: rzLimpo(n.significado) })),
      perolas: rzLista(o.perolas, 14).filter((p) => typeof p === 'string'), pegadinhas: rzLista(o.pegadinhas, 12).filter((p) => typeof p === 'string'),
      autoteste: rzLista(o.autoteste, 16).filter((q) => q && typeof q === 'object' && q.p && q.r).map((q) => ({ p: rzLimpo(q.p), r: rzLimpo(q.r) })),
      vf: rzVf(o.vf),
      incertezas: rzLista(o.incertezas, 8).filter((p) => typeof p === 'string'),
    };
  }
  // questão-desafio de verdadeiro ou falso: {a: afirmação, v: true|false, e: explicação}
  function rzVf(x) {
    if (Array.isArray(x)) x = x[0];
    if (!x || typeof x !== 'object') return null;
    const a = rzLimpo(x.afirmacao || x.a); const r = String(x.resposta ?? x.v ?? '').trim().toUpperCase();
    const v = r.startsWith('V') || r === 'TRUE' ? true : r.startsWith('F') || r === 'FALSE' ? false : null;
    return a && v != null ? { a, v, e: rzLimpo(x.explicacao || x.e) } : null;
  }
  const RZ_VF_INSTR = `- "vf": UMA questão DIFÍCIL de verdadeiro ou falso sobre o cerne do que MAIS é cobrado em prova neste tema (o ponto que as bancas mais repetem). Uma única afirmação técnica, no estilo da banca, que exija domínio real do assunto; se for falsa, o erro deve ser sutil e clássico (troca de valor de corte, de exame de escolha, de conduta, de classificação ou de exceção), nunca óbvio. Sorteie com honestidade entre verdadeira e falsa. "resposta" é "V" ou "F"; "explicacao" diz em até 2 frases por que, corrigindo o trecho errado quando for falsa, com a página "(p. N)".`;
  const RZ_REGRAS = `Regras fixas do Miguel para todo conteúdo gerado (anti-alucinação): o documento fornecido é a BASE PRINCIPAL; referências médicas confiáveis servem só para COMPLEMENTAR E VALIDAR. É PROIBIDO inventar informações, criar conceitos ou classificações inexistentes, dar recomendações sem embasamento, inferir condutas não sustentadas pela literatura, usar dados epidemiológicos fictícios ou atribuir recomendações a diretrizes sem comprovação. Toda informação deve estar no documento OU ser sustentada por referência reconhecida. Sem base suficiente: não invente, limite-se ao que está comprovado e registre a incerteza. Referências aceitas (padrão ouro): Sabiston, Schwartz, Greenfield, Maingot, ATLS, EAST, WSES, ACS, NCCN, ASCRS, SAGES, UpToDate, Cochrane, guidelines internacionais reconhecidas, diretrizes brasileiras oficiais, estudos clássicos. Nunca use blogs, sites sem revisão técnica ou opinião pessoal.`;
  function promptResumo(job, seg, i) {
    const m = RZ_MODOS[job.modo];
    const parte = job.segs.length > 1 ? ` Esta é a parte ${i + 1} de ${job.segs.length} do material; resuma SÓ esta parte (as outras serão resumidas separadamente e unidas depois).` : '';
    return `Você é professor titular de cirurgia e prepara material de REVISÃO RÁPIDA para provas de residência R+ de Cirurgia e para o TE-CBC (estilo ENARE, IAMSPE, SUS-SP, USP-SP, USP-RP e UNICAMP).

${RZ_REGRAS}

=== MATERIAL FORNECIDO (BASE PRINCIPAL) ===
${job.fontesTxt}.${parte} O texto foi extraído automaticamente; cada página começa com [Arquivo · p. N] ou [p. N].
<material>
${seg.txt}
</material>

=== TAREFA ===
Transforme o material numa revisão rápida e precisa, para o aluno revisar o tema em 10 a 20 minutos antes da prova ou numa revisão espaçada.
- Fidelidade total ao material. Complemento de referência padrão ouro só quando corrigir ou validar algo essencial, indicando a fonte entre parênteses (ex.: "(Sabiston, 21ª ed.)"). Não invente número, ano, nome de estudo ou edição.
- Priorize o que mais cai: definições, epidemiologia relevante, fisiopatologia em uma linha, quadro clínico, critérios diagnósticos, exames de escolha, classificações e escores, valores de corte, indicações cirúrgicas, técnica (passos-chave), condutas por cenário, complicações e seu manejo.
- Estilo telegráfico e preciso: frases curtas, um fato por ponto, "Rótulo: texto" quando ajudar (ex.: "Exame de escolha: TC com contraste"). Indique a página do material no fim do ponto, como "(p. 12)".
- Use tabela sempre que houver comparação (classificações, diagnósticos diferenciais, condutas por estágio).
- Português do Brasil, sem Markdown, sem asteriscos, sem emojis.
- Tamanho (${m.rot.toLowerCase()}): "essencial" com ${m.ess} itens; ${m.sec} seções com ${m.pts} pontos cada; "autoteste" com ${m.auto} perguntas curtas de resposta direta.
${RZ_VF_INSTR}
Responda SOMENTE com um objeto JSON, sem texto antes ou depois, neste formato:
{"titulo":"Tema do material","subtitulo":"Uma linha dizendo o que a revisão cobre","essencial":["Os fatos que não podem faltar na prova, um por item"],"secoes":[{"titulo":"Nome do tópico","pontos":["Rótulo: fato curto (p. 3)"],"tabela":{"titulo":"opcional","colunas":["Coluna 1","Coluna 2"],"linhas":[["...","..."]]},"atencao":"opcional: um erro comum neste tópico"}],"numeros":[{"valor":"> 5 cm","significado":"indica cirurgia em ..."}],"perolas":["Frase de alto rendimento"],"pegadinhas":["O que a banca costuma trocar"],"autoteste":[{"p":"Pergunta direta","r":"Resposta curta"}],"vf":{"afirmacao":"Afirmação difícil sobre o ponto mais cobrado","resposta":"V ou F","explicacao":"Por que, em até 2 frases (p. N)"},"incertezas":["Pontos sem base suficiente no material, se houver"]}
Omita "tabela" e "atencao" quando não houver. Listas vazias são permitidas.`;
  }
  function promptUniao(job, partes) {
    const m = RZ_MODOS[job.modo];
    const curto = partes.map((p, i) => ({ parte: i + 1, titulo: p.titulo, secoes: p.secoes.map((s) => s.titulo), essencial: p.essencial, numeros: p.numeros, perolas: p.perolas, pegadinhas: p.pegadinhas, autoteste: p.autoteste }));
    return `Você é professor titular de cirurgia. Abaixo estão as partes de uma revisão rápida feita a partir de um mesmo material (${job.fontesTxt}), resumido em ${partes.length} partes.

${RZ_REGRAS}

Una as partes numa só visão final, SEM acrescentar fatos novos: só selecione, junte itens repetidos e ordene por importância para a prova.
${RZ_VF_INSTR} Escolha o cerne do material inteiro, usando só fatos presentes nas partes.
<partes>
${JSON.stringify(curto)}
</partes>
Responda SOMENTE com um objeto JSON: {"titulo":"Tema do material inteiro","subtitulo":"Uma linha","essencial":[${m.ess} itens],"numeros":[{"valor":"...","significado":"..."}],"perolas":["até 10"],"pegadinhas":["até 8"],"autoteste":[{"p":"...","r":"..."}],"vf":{"afirmacao":"...","resposta":"V ou F","explicacao":"..."}} com ${m.auto} perguntas no autoteste. Português do Brasil, sem Markdown.`;
  }

  async function gerarResumo() {
    if (RZ.job || !GQ.sample || !S.db || !RZ.arquivos.length) return;
    const id = 'rz-' + Date.now().toString(36);
    const titulo0 = (RZ.titulo || RZ.arquivos[0].name.replace(/\.(pdf|txt|md)$/i, '').replace(/[_]+/g, ' ')).trim().slice(0, 100);
    const job = RZ.job = { id, titulo: titulo0, modo: RZ.modo, msg: 'Lendo os arquivos…', etapas: 0, feitas: 0, chars: 0, ctrl: new AbortController(), quiz: RZ.quiz || null, tema: RZ.temaQ || null };
    RZ.erro = null; renderPdfQuiz();
    let erro = null; let meta = null;
    try {
      // 1) texto de todos os arquivos, com marca de arquivo e página
      const fontes = []; const pags = [];
      const varios = RZ.arquivos.length > 1;
      for (const f of RZ.arquivos) {
        const ps = await textoDeArquivo(f, (i, t) => { job.msg = `Lendo ${f.name} · página ${i} de ${t}`; atualizarRz(); });
        fontes.push({ nome: f.name, paginas: ps.length });
        ps.forEach((t, i) => pags.push({ txt: `[${varios ? f.name.replace(/\.(pdf|txt|md)$/i, '') + ' · ' : ''}p. ${i + 1}]\n${t}\n` }));
      }
      if (pags.map((p) => p.txt).join('').replace(/\s/g, '').length < 600) throw { msgUser: 'Os arquivos quase não têm texto selecionável (parecem escaneados). Use PDF com texto, ou passe por OCR antes.' };
      job.segs = []; let cur = null;
      for (const p of pags) {
        let t = p.txt; if (nBytes(t) > MAX_TXT) t = t.slice(0, Math.floor(MAX_TXT / 3));
        const by = nBytes(t);
        if (!cur || cur.bytes + by > MAX_TXT) { cur = { txt: '', bytes: 0 }; job.segs.push(cur); }
        cur.txt += t + '\n'; cur.bytes += by;
      }
      job.fontesTxt = fontes.map((f) => `${f.nome} (${f.paginas} ${f.paginas === 1 ? 'página' : 'páginas'})`).join(', ');
      job.etapas = job.segs.length + (job.segs.length > 1 ? 1 : 0);
      meta = { id, titulo: titulo0, fontes, em: new Date().toISOString(), status: 'gerando', modo: job.modo, temaId: null, conteudo: null, pdfAsset: null, quiz: job.quiz || null, tema: job.tema || null };
      await S.db.doc('resumos/' + id).set(meta);
      // 2) uma chamada por parte (2 em paralelo)
      const partes = new Array(job.segs.length); let prox = 0;
      job.msg = '';
      const worker = async () => {
        while (prox < job.segs.length && !job.ctrl.signal.aborted) {
          const i = prox++;
          const o = await GQ.sample.json(promptResumo(job, job.segs[i], i), { modelTier: 'complex', signal: job.ctrl.signal, cache: false, onText: ({ text }) => { job.chars = text.length; atualizarRz(); } });
          const n = rzNormal(Array.isArray(o) ? o[0] : o);
          if (!n || (!n.secoes.length && !n.essencial.length)) throw { code: 'invalid_json' };
          partes[i] = n; job.feitas++; atualizarRz();
        }
      };
      await Promise.all(Array.from({ length: Math.min(2, job.segs.length) }, worker));
      if (job.ctrl.signal.aborted) throw { code: 'cancelled' };
      // 3) várias partes: junta e pede a visão final (essencial, pérolas, autoteste)
      let c = partes[0];
      if (partes.length > 1) {
        const uni = (k, max) => [...new Map(partes.flatMap((p) => p[k]).map((x) => [JSON.stringify(x).toLowerCase(), x])).values()].slice(0, max);
        c = { titulo: partes[0].titulo, subtitulo: partes[0].subtitulo, essencial: uni('essencial', 10), secoes: partes.flatMap((p) => p.secoes), numeros: uni('numeros', 24), perolas: uni('perolas', 12), pegadinhas: uni('pegadinhas', 10), autoteste: uni('autoteste', 12), vf: partes.find((p) => p.vf)?.vf || null, incertezas: uni('incertezas', 8) };
        job.msg = 'Juntando as partes numa revisão só…'; atualizarRz();
        try {
          const f = rzNormal(await GQ.sample.json(promptUniao(job, partes), { modelTier: 'complex', signal: job.ctrl.signal, cache: false, onText: ({ text }) => { job.chars = text.length; atualizarRz(); } }));
          if (f) for (const k of ['titulo', 'subtitulo', 'essencial', 'numeros', 'perolas', 'pegadinhas', 'autoteste', 'vf']) if (f[k] && (!Array.isArray(f[k]) || f[k].length)) c[k] = f[k];
        } catch (e) { if (e?.code === 'cancelled' || FATAIS.includes(e?.code)) throw e; }
        job.feitas++;
      }
      meta.conteudo = c; meta.status = 'pronto';
      if (!RZ.titulo.trim() && !job.tema && c.titulo) meta.titulo = c.titulo.slice(0, 100);
      // 4) cronograma: liga ao tema escolhido ou cria o tema
      if (RZ.cron === 'novo-hoje' || RZ.cron === 'novo-fila') {
        const c2 = crono(); const tid = crId();
        c2.temas.push({ id: tid, nome: meta.titulo, dia: RZ.cron === 'novo-hoje' ? hoje() : null, revs: [], adia: null, liga: null, criado: new Date().toISOString() });
        await salvarCrono(c2); meta.temaId = tid;
      } else if (RZ.cron) meta.temaId = RZ.cron;
      job.msg = 'Montando o PDF com o visual ARCCORE…'; atualizarRz();
      await S.db.doc('resumos/' + id).set(meta);
      RZ.metas.set(id, meta);
      await subirPdfResumo(meta);
    } catch (e) { erro = e; }
    RZ.job = null;
    if (erro) {
      if (meta) { try { await S.db.doc('resumos/' + id).delete(); } catch (e) { registrarErro('apagar resumos', e, false); } RZ.metas.delete(id); }
      RZ.erro = erro.code === 'invalid_json' ? 'O Claude não devolveu a revisão no formato esperado. Tente de novo.' : erroGeracao(erro).replace('Algumas etapas falharam. O que ficou pronto foi salvo.', 'A geração falhou. Tente de novo.').replace(' O que já estava pronto foi salvo.', '');
    } else { RZ.arquivos = []; RZ.titulo = ''; RZ.cron = ''; RZ.quiz = null; RZ.temaQ = null; toast('Revisão pronta. Ela já está no Cronograma e vai no e-mail das revisões.'); abrirResumo(id); }
    renderPdfQuiz();
  }
  // guarda o PDF no app (é ele que vai anexado no e-mail)
  async function subirPdfResumo(meta) {
    if (!AP.cap.assets || meta.pdfAsset || RZ.subindo.has(meta.id)) return;
    RZ.subindo.add(meta.id);
    try {
      const blob = await pdfDoResumo(meta);
      const r = await AP.cap.assets.upload(new File([blob], nomePdfRz(meta), { type: 'application/pdf' }), { type: 'application/pdf' });
      meta.pdfAsset = r.id; meta.pdfNome = nomePdfRz(meta); meta.pdfEm = new Date().toISOString();
      await S.db.doc('resumos/' + meta.id).set({ ...meta });
    } catch (e) { registrarErro('guardar PDF da revisão rápida', e, false); } finally { RZ.subindo.delete(meta.id); }
  }
  const nomePdfRz = (m) => `ARCCORE Revisão rápida - ${String(m.titulo || 'tema').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 70).trim()}.pdf`;
  async function excluirResumo(id) {
    const m = RZ.metas.get(id); if (!m) return;
    try {
      await S.db.doc('resumos/' + id).delete();
      if (m.pdfAsset && AP.cap.assets) { try { await AP.cap.assets.delete(m.pdfAsset); } catch (e) { registrarErro('apagar arquivo', e, false); } }
      RZ.metas.delete(id); RZ.armado = null; toast('Revisão excluída.'); renderPdfQuiz();
    } catch { toast('Não consegui excluir agora. Tente de novo.'); }
  }
  async function ligarResumo(id, v) {
    const m = RZ.metas.get(id); if (!m) return;
    let temaId = v || null;
    if (v === 'novo-hoje' || v === 'novo-fila') {
      const c2 = crono(); temaId = crId();
      c2.temas.push({ id: temaId, nome: m.titulo, dia: v === 'novo-hoje' ? hoje() : null, revs: [], adia: null, liga: null, criado: new Date().toISOString() });
      await salvarCrono(c2);
    }
    m.temaId = temaId; await S.db.doc('resumos/' + id).set({ ...m });
    toast(temaId ? `Ligada ao tema "${nomeTema(temaId)}" do cronograma.` : 'A revisão será ligada pelo nome do tema.'); renderPdfQuiz();
  }

  // ---- PDF (pdfmake, desenhado no aparelho) ----
  let pdfmakeP = null;
  function carregarPdfmake() {
    if (window.pdfMake?.vfs) return Promise.resolve(window.pdfMake);
    if (pdfmakeP) return pdfmakeP;
    const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('script')); document.head.append(s); });
    const de = (base) => script(base + 'pdfmake.min.js').then(() => script(base + 'vfs_fonts.js'));
    pdfmakeP = de('https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.10/').catch(() => de('https://cdn.jsdelivr.net/npm/pdfmake@0.2.10/build/'))
      .then(() => window.pdfMake).catch((e) => { pdfmakeP = null; throw e; });
    return pdfmakeP;
  }
  // "Rótulo: texto (p. 3)" -> rótulo em negrito e página em cinza
  function rzRuns(t, cor = RZ_COR.ink) {
    const out = []; let s = String(t || '');
    const m = s.match(/^([^:]{2,48}):\s+(.+)$/s);
    if (m && !/\d$/.test(m[1])) { out.push({ text: m[1] + ': ', bold: true, color: cor }); s = m[2]; }
    const pg = s.match(/^(.*?)\s*(\((?:[^()]*\bp\.\s*\d[^()]*)\))\s*\.?$/s);
    if (pg) { out.push({ text: pg[1] + ' ' }); out.push({ text: pg[2], color: RZ_COR.ink3, fontSize: 8 }); } else out.push({ text: s });
    return out;
  }
  function rzCaixa(titulo, corT, fundo, corpo) {
    return { table: { widths: ['*'], body: [[{ stack: [{ text: titulo, bold: true, fontSize: 8.5, color: corT, characterSpacing: 1.2, margin: [0, 0, 0, 5] }, ...corpo], fillColor: fundo, margin: [10, 9, 10, 9] }]] },
      layout: { hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 3 : 0), vLineColor: () => corT, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 }, margin: [0, 6, 0, 12] };
  }
  // resposta do V ou F desenhada de cabeça para baixo (pdfmake não gira texto): vira PNG
  function rzInvertido(txt, largPt = 515) {
    const K = 3, fs = 8.5 * K, lh = fs * 1.3, W = largPt * K;
    const cv = document.createElement('canvas'); const ctx = cv.getContext('2d');
    const fonte = `${fs}px "IBM Plex Sans", Roboto, Helvetica, Arial, sans-serif`; ctx.font = fonte;
    const linhas = []; let cur = '';
    for (const w of String(txt).split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > W && cur) { linhas.push(cur); cur = w; } else cur = t; }
    if (cur) linhas.push(cur);
    const L = linhas.slice(0, 3); if (linhas.length > 3) L[2] = L[2].replace(/\s*\S*$/, '…');
    cv.width = W; cv.height = Math.ceil(L.length * lh + fs * 0.4);
    ctx.font = fonte; ctx.fillStyle = RZ_COR.ink2; ctx.textBaseline = 'top';
    ctx.translate(cv.width, cv.height); ctx.rotate(Math.PI);
    L.forEach((l, i) => ctx.fillText(l, 0, fs * 0.2 + i * lh));
    return { image: cv.toDataURL('image/png'), width: largPt, height: cv.height / K };
  }
  function docResumo(m) {
    const c = m.conteudo || {}; const C = RZ_COR;
    const dt = new Date(m.em || Date.now()); const data = dt.toLocaleDateString('pt-BR');
    const tema = m.temaId ? (crono().temas.find((x) => x.id === m.temaId)?.nome || '') : '';
    const nPontos = (c.secoes || []).reduce((s, x) => s + x.pontos.length + (x.tabela ? x.tabela.linhas.length : 0), 0) + (c.essencial || []).length + (c.perolas || []).length;
    const min = Math.max(5, Math.round(nPontos * 0.22));
    const bullets = (xs, cor) => ({ ul: xs.map((x) => ({ text: rzRuns(x, cor), margin: [0, 1.5, 0, 1.5] })), markerColor: C.acc, margin: [0, 0, 0, 0] });
    const conteudo = [
      { text: ['REVISÃO RÁPIDA', tema ? `  ·  ${tema.toUpperCase()}` : ''], fontSize: 8.5, bold: true, color: C.acc, characterSpacing: 1.4 },
      { text: m.titulo || c.titulo || 'Revisão', fontSize: 23, bold: true, color: C.ink, margin: [0, 4, 0, 2], lineHeight: 1.05 },
      c.subtitulo ? { text: c.subtitulo, italics: true, fontSize: 11.5, color: C.ink2, margin: [0, 0, 0, 6] } : null,
      { text: `Leitura de ~${min} min  ·  ${(c.secoes || []).length} tópicos  ·  gerado em ${data}  ·  fonte: ${(m.fontes || []).map((f) => f.nome).join(', ')}`, fontSize: 8, color: C.ink3, margin: [0, 0, 0, 10] },
    ];
    if (c.essencial?.length) conteudo.push(rzCaixa('SE SÓ DER TEMPO DE LER ISTO', C.acc, C.accSoft, [{ ol: c.essencial.map((x) => ({ text: rzRuns(x), margin: [0, 1.5, 0, 1.5] })), markerColor: C.acc, bold: false }]));
    (c.secoes || []).forEach((s, i) => {
      const bloco = [
        { table: { widths: [20, '*'], body: [[{ text: String(i + 1).padStart(2, '0'), color: '#ffffff', bold: true, fontSize: 9, alignment: 'center', fillColor: C.acc, margin: [0, 2, 0, 1] }, { text: s.titulo, fontSize: 13, bold: true, color: C.acc, margin: [8, -1, 0, 0] }]] }, layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 }, margin: [0, 12, 0, 4] },
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.6, lineColor: C.line }], margin: [0, 0, 0, 5] },
      ];
      if (s.pontos.length) bloco.push(bullets(s.pontos));
      if (s.tabela) {
        const t = s.tabela;
        bloco.push(t.titulo ? { text: t.titulo, bold: true, fontSize: 9, color: C.ink2, margin: [0, 7, 0, 3] } : { text: '', margin: [0, 4, 0, 0] });
        bloco.push({ table: { headerRows: 1, widths: t.colunas.map((_, k) => (k === 0 && t.colunas.length > 1 ? 'auto' : '*')), body: [t.colunas.map((x) => ({ text: x, bold: true, color: '#ffffff', fillColor: C.acc, fontSize: 9 })), ...t.linhas.map((l, j) => l.map((x, k) => ({ text: x, fontSize: 9, bold: k === 0, fillColor: j % 2 ? C.zebra : null })))] },
          layout: { hLineWidth: (i2) => (i2 === 0 ? 0 : 0.5), vLineWidth: () => 0, hLineColor: () => C.line, paddingTop: () => 4, paddingBottom: () => 4, paddingLeft: () => 6, paddingRight: () => 6 } });
      }
      if (s.atencao) bloco.push({ text: [{ text: 'Atenção: ', bold: true, color: C.bad }, { text: s.atencao, color: C.ink2 }], fontSize: 9.5, margin: [0, 6, 0, 0] });
      conteudo.push({ stack: bloco, unbreakable: s.pontos.length + (s.tabela ? s.tabela.linhas.length : 0) <= 6 });
    });
    if (c.numeros?.length) {
      conteudo.push({ text: 'NÚMEROS E VALORES DE CORTE', bold: true, fontSize: 8.5, color: C.acc, characterSpacing: 1.2, margin: [0, 16, 0, 5] });
      conteudo.push({ table: { widths: [110, '*'], body: c.numeros.map((n, j) => [{ text: n.valor, bold: true, color: C.acc, fontSize: 10, fillColor: j % 2 ? null : C.zebra }, { text: n.significado, fontSize: 9.5, fillColor: j % 2 ? null : C.zebra }]) },
        layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 4, paddingBottom: () => 4, paddingLeft: () => 6, paddingRight: () => 6 } });
    }
    if (c.perolas?.length) conteudo.push({ ...rzCaixa('PÉROLAS DE PROVA', C.pearl, C.pearlSoft, [bullets(c.perolas)]), margin: [0, 16, 0, 8] });
    if (c.pegadinhas?.length) conteudo.push(rzCaixa('PEGADINHAS DA BANCA', C.bad, C.badSoft, [bullets(c.pegadinhas)]));
    if (c.autoteste?.length) {
      conteudo.push({ text: 'AUTOTESTE RELÂMPAGO', bold: true, fontSize: 8.5, color: C.acc, characterSpacing: 1.2, margin: [0, 14, 0, 2], pageBreak: c.autoteste.length > 6 ? undefined : undefined });
      conteudo.push({ text: 'Tape a resposta, responda de cabeça e confira.', fontSize: 8.5, italics: true, color: C.ink3, margin: [0, 0, 0, 6] });
      c.autoteste.forEach((q, j) => conteudo.push({ unbreakable: true, stack: [
        { text: [{ text: `${j + 1}. `, bold: true, color: C.acc }, { text: q.p, bold: true }], fontSize: 10 },
        { text: [{ text: 'Resposta: ', color: C.ink3 }, { text: q.r, color: C.ink2 }], fontSize: 9.5, margin: [12, 2, 0, 7] }] }));
    }
    let vfImg = null; let vfPag = 0;
    if (c.vf) {
      try { vfImg = rzInvertido(`Resposta do V ou F: ${c.vf.v ? 'VERDADEIRO' : 'FALSO'}.${c.vf.e ? ' ' + c.vf.e : ''}`); } catch (e) { registrarErro('desenhar resposta V ou F', e, false); }
      conteudo.push({ ...rzCaixa('DESAFIO · VERDADEIRO OU FALSO', C.acc, C.accSoft, [
        { text: c.vf.a, bold: true, fontSize: 10.5, color: C.ink, margin: [0, 0, 0, 6] },
        { text: [{ text: '(   ) Verdadeiro     (   ) Falso', bold: true, color: C.acc }, { text: vfImg ? '     Resposta de cabeça para baixo no rodapé desta página.' : '', italics: true, color: C.ink3, fontSize: 8.5 }], fontSize: 9.5 }]), id: 'rz-vf', unbreakable: true, margin: [0, 12, 0, 10] });
      if (!vfImg) conteudo.push({ text: [{ text: 'Resposta: ', color: C.ink3 }, { text: `${c.vf.v ? 'Verdadeiro' : 'Falso'}. ${c.vf.e || ''}`, color: C.ink2 }], fontSize: 9.5, margin: [12, 0, 0, 8] });
    }
    if (c.incertezas?.length) conteudo.push({ stack: [{ text: 'Pontos sem base suficiente no material', bold: true, fontSize: 8.5, color: C.ink3, margin: [0, 10, 0, 3] }, { ul: c.incertezas, fontSize: 8.5, color: C.ink3 }] });
    return {
      pageSize: 'A4', pageMargins: [40, 66, 40, vfImg ? 50 + vfImg.height : 46],
      info: { title: `Revisão rápida · ${m.titulo}`, author: 'ARCCORE R+ de Cirurgia', subject: 'Revisão rápida' },
      defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.22, color: C.ink },
      header: (p, total) => ({ margin: [40, 20, 40, 0], stack: [
        { columns: [
          { width: 26, svg: RZ_LOGO(26) },
          { width: 'auto', margin: [6, 3, 0, 0], text: [{ text: 'ARCCORE', bold: true, fontSize: 11, characterSpacing: 2.4, color: C.ink }, { text: '  R+ de Cirurgia', italics: true, fontSize: 10, color: C.acc }] },
          { width: '*', alignment: 'right', margin: [0, 5, 0, 0], text: p > 1 ? (m.titulo || '').slice(0, 60) : 'REVISÃO RÁPIDA', fontSize: 8, color: C.ink3, characterSpacing: p > 1 ? 0 : 1.2 }] },
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1.4, lineColor: C.acc }], margin: [0, 7, 0, 0] }] }),
      footer: (p, total) => ({ margin: [40, 14, 40, 0], stack: [
        vfImg && p === (vfPag || total) ? { stack: [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5, lineColor: C.line, dash: { length: 3 } }], margin: [0, 0, 0, 4] }, { image: vfImg.image, width: vfImg.width, height: vfImg.height, margin: [0, 0, 0, 6] }] } : null,
        { columns: [{ text: `ARCCORE · Revisão rápida · ${data}`, fontSize: 7.5, color: C.ink3 }, { text: `${p} de ${total}`, alignment: 'right', fontSize: 7.5, color: C.ink3 }] }].filter(Boolean) }),
      content: conteudo.filter(Boolean),
      pageBreakBefore: (node) => { if (node.id === 'rz-vf' && node.startPosition) vfPag = node.startPosition.pageNumber; return false; },
    };
  }
  async function pdfDoResumo(m) {
    const pm = await carregarPdfmake();
    return new Promise((ok, no) => { try { pm.createPdf(docResumo(m)).getBlob(ok); } catch (e) { no(e); } });
  }
  async function baixarResumo(id) {
    const m = RZ.metas.get(id); if (!m) return;
    toast('Preparando o PDF…');
    try {
      const blob = await pdfDoResumo(m);
      if (AP.cap.downloads) { await AP.cap.downloads.save({ filename: nomePdfRz(m), data: blob }); }
      else { const u = URL.createObjectURL(blob); const a = el('a', { href: u, download: nomePdfRz(m) }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
    } catch (e) { if (e?.code !== 'declined') toast('Não consegui montar o PDF agora. Verifique a conexão e tente de novo.'); }
  }

  // ---- leitor dentro do app (mesmo conteúdo do PDF) ----
  function rzRich(t) {
    const runs = rzRuns(t); return runs.map((r) => (r.bold ? el('b', { text: r.text }) : r.fontSize ? el('small', { class: 'rz-pg', text: r.text }) : r.text));
  }
  function abrirResumo(id) {
    const m = RZ.metas.get(id);
    if (!m || !m.conteudo) { toast('Essa revisão não foi encontrada.'); return; }
    document.querySelector('.rz-leitor')?.remove();
    const c = m.conteudo;
    const temas = crono().temas; const tema = m.temaId ? temas.find((x) => x.id === m.temaId) : null;
    const fechar = () => { bg.remove(); document.body.classList.remove('rz-aberto'); };
    const sec = (cls, titulo, ...k) => el('section', { class: 'rz-box ' + cls }, el('h3', { text: titulo }), ...k);
    const doc = el('article', { class: 'rz-doc' },
      el('div', { class: 'rz-eb', text: 'Revisão rápida' + (tema ? ' · ' + tema.nome : '') }),
      el('h1', { text: m.titulo || c.titulo }),
      c.subtitulo ? el('p', { class: 'rz-sub', text: c.subtitulo }) : null,
      el('p', { class: 'rz-meta', text: `${(c.secoes || []).length} tópicos · ${(m.fontes || []).map((f) => f.nome).join(', ')}` }),
      c.essencial?.length ? sec('ess', 'Se só der tempo de ler isto', el('ol', {}, c.essencial.map((x) => el('li', {}, rzRich(x))))) : null,
      ...(c.secoes || []).map((s, i) => el('section', { class: 'rz-sec' },
        el('h2', {}, el('span', { class: 'rz-n num', text: String(i + 1).padStart(2, '0') }), s.titulo),
        s.pontos.length ? el('ul', {}, s.pontos.map((x) => el('li', {}, rzRich(x)))) : null,
        s.tabela ? el('div', { class: 'rz-tw' }, s.tabela.titulo ? el('div', { class: 'rz-tt', text: s.tabela.titulo }) : null,
          el('table', { class: 'rz-tab' }, el('thead', {}, el('tr', {}, s.tabela.colunas.map((x) => el('th', { text: x })))), el('tbody', {}, s.tabela.linhas.map((l) => el('tr', {}, l.map((x) => el('td', { text: x }))))))) : null,
        s.atencao ? el('p', { class: 'rz-at' }, el('b', { text: 'Atenção: ' }), s.atencao) : null)),
      c.numeros?.length ? sec('num', 'Números e valores de corte', el('dl', { class: 'rz-dl' }, c.numeros.flatMap((n) => [el('dt', { class: 'num', text: n.valor }), el('dd', { text: n.significado })]))) : null,
      c.perolas?.length ? sec('per', 'Pérolas de prova', el('ul', {}, c.perolas.map((x) => el('li', {}, rzRich(x))))) : null,
      c.pegadinhas?.length ? sec('peg', 'Pegadinhas da banca', el('ul', {}, c.pegadinhas.map((x) => el('li', {}, rzRich(x))))) : null,
      c.autoteste?.length ? sec('aut', 'Autoteste relâmpago', el('p', { class: 'rz-meta', text: 'Responda de cabeça e toque para ver a resposta.' }),
        el('div', { class: 'rz-qs' }, c.autoteste.map((q, j) => el('details', { class: 'rz-q' }, el('summary', {}, el('b', { class: 'num', text: `${j + 1}.` }), ' ', q.p), el('p', { text: q.r }))))) : null,
      c.vf ? sec('vf', 'Desafio · verdadeiro ou falso', el('p', { class: 'rz-vf-a', text: c.vf.a }),
        el('details', { class: 'rz-q rz-vf' }, el('summary', { text: 'Pensou? Toque para ver se é verdadeiro ou falso' }),
          el('p', {}, el('b', { class: c.vf.v ? 'vf-v' : 'vf-f', text: c.vf.v ? 'Verdadeiro. ' : 'Falso. ' }), c.vf.e || ''))) : null,
      c.incertezas?.length ? el('details', { class: 'rz-inc' }, el('summary', { text: 'Pontos sem base suficiente no material' }), el('ul', {}, c.incertezas.map((x) => el('li', { text: x })))) : null);
    const tPend = tema ? cronoHoje().revs.find((y) => y.t.id === tema.id) : null;
    const barra = el('div', { class: 'rz-bar' },
      el('div', { class: 'brand rz-brand', 'aria-hidden': 'true' }),
      el('span', { class: 'rz-bt', text: m.titulo }),
      el('div', { class: 'rz-acts' },
        tPend ? el('button', { class: 'btn sm', onclick: () => { fechar(); abrirRevDireto(tema.id); }, text: 'Fazer as questões' }) : null,
        el('button', { class: 'btn sm primary', onclick: () => baixarResumo(id), text: 'Baixar PDF' }),
        el('button', { class: 'btn sm', onclick: fechar, 'aria-label': 'Fechar a revisão', text: 'Fechar' })));
    barra.querySelector('.rz-brand').innerHTML = document.querySelector('.top .brand svg')?.outerHTML || '';
    const bg = el('div', { class: 'rz-leitor', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Revisão rápida: ' + (m.titulo || '') }, barra, el('div', { class: 'rz-scroll' }, doc));
    bg.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
    document.body.append(bg); document.body.classList.add('rz-aberto');
    setTimeout(() => bg.querySelector('.rz-acts .btn:last-child')?.focus({ preventScroll: true }), 30);
  }
  function abrirResumoLink(h) {
    const id = decodeURIComponent((h.split('=')[1] || '').trim());
    try { history.replaceState(null, '', '#pdfquiz'); } catch {}
    let n = 0;
    const tenta = () => { if (!(RZ.prontas && S.cfgPronta) && n++ < 30) { setTimeout(tenta, 500); return; } if (!S.db) { toast('Abra o app pelo Claude para ler a revisão.'); return; } abrirResumo(id); };
    setTimeout(tenta, 300);
  }

  // ---- tela da sub-aba ----
  let rzRaf = 0;
  function atualizarRz() { if (rzRaf) return; rzRaf = requestAnimationFrame(() => { rzRaf = 0; const c = $('#rz-job'); if (c && RZ.job) c.replaceWith(cardJobRz()); }); }
  function cardJobRz() {
    const j = RZ.job; const p = j.etapas ? Math.round((j.feitas / j.etapas) * 100) : 0;
    return el('div', { class: 'card gq-job', id: 'rz-job' },
      el('div', { class: 'gq-jh' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Montando a revisão' }), el('h2', { text: j.titulo })), el('button', { class: 'btn sm warn', onclick: () => j.ctrl.abort(), text: 'Parar' })),
      el('div', { class: 'gq-bar', role: 'progressbar', 'aria-valuenow': String(p), 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('i', { style: `width:${Math.max(p, 3)}%` })),
      el('p', { class: 'gq-st', text: j.msg || (j.etapas > 1 ? `Parte ${Math.min(j.feitas + 1, j.etapas)} de ${j.etapas}` : 'Lendo o material e escrevendo a revisão') + (j.chars ? ` · ${j.chars.toLocaleString('pt-BR')} caracteres escritos` : '') }),
      el('p', { class: 'hint', text: 'Leva de 1 a 4 minutos por parte. Você pode usar as outras abas; só não feche a página.' }));
  }
  function opcoesCronRz(sel, comNovo = true) {
    const ts = crono().temas.slice().sort((a, z) => String(z.dia || '9').localeCompare(String(a.dia || '9')));
    return [el('option', { value: '', selected: !sel, text: 'Ligar pelo nome do tema (automático)' }),
      comNovo ? el('option', { value: 'novo-hoje', selected: sel === 'novo-hoje', text: '+ Cadastrar como tema estudado hoje' }) : null,
      comNovo ? el('option', { value: 'novo-fila', selected: sel === 'novo-fila', text: '+ Pôr na fila do cronograma' }) : null,
      ts.length ? el('optgroup', { label: 'Temas do cronograma' }, ts.map((t) => el('option', { value: t.id, selected: sel === t.id, text: t.nome + (t.dia ? '' : ' (na fila)') }))) : null].filter(Boolean);
  }
  function cardNovoRz() {
    const card = el('div', { class: 'card gq-novo' });
    if (RZ.erro) card.append(el('div', { class: 'gq-erro', role: 'alert' }, el('span', { text: RZ.erro }), el('button', { class: 'linkbtn', onclick: () => { RZ.erro = null; renderPdfQuiz(); }, text: 'Fechar' })));
    if (GQ.sampleOk === false || !S.db) {
      card.append(el('h2', { text: 'Disponível no Claude' }), el('p', { class: 'hint', text: 'A revisão é escrita pelo Claude com a sua conta. Abra esta página pelo app do Claude ou por claude.ai.' }));
      return card;
    }
    const input = el('input', { type: 'file', multiple: true, accept: 'application/pdf,.pdf,.txt,.md,text/plain', class: 'gq-file', onchange: (e) => {
      const fs = [...(e.target.files || [])].filter((f) => /\.(pdf|txt|md)$/i.test(f.name) || f.type === 'application/pdf' || f.type === 'text/plain');
      if (!fs.length) { toast('Escolha arquivos PDF ou texto (.txt).'); return; }
      const grande = fs.find((f) => f.size > 25 * 1024 * 1024); if (grande) { toast(`"${grande.name}" tem mais de 25 MB.`); return; }
      RZ.arquivos = [...RZ.arquivos, ...fs].slice(0, 6);
      renderPdfQuiz();
    } });
    const fs = RZ.arquivos;
    const sel = el('select', { class: 'gq-in rz-cron', 'aria-label': 'Ligar ao cronograma' }, opcoesCronRz(RZ.cron));
    sel.addEventListener('change', () => (RZ.cron = sel.value));
    card.append(...[
      el('div', {}, el('h2', { text: 'Nova revisão rápida' }), el('p', { class: 'hint', style: 'margin:4px 0 0', text: 'Anexe apostilas, aulas ou resumos. O Claude condensa tudo numa revisão objetiva e o app monta o PDF com o visual ARCCORE.' })),
      el('label', { class: 'gq-drop' + (fs.length ? ' tem' : '') }, input,
        el('span', { class: 'gq-ic', 'aria-hidden': 'true' }),
        el('span', { class: 'gq-dt', text: fs.length ? (fs.length === 1 ? fs[0].name : `${fs.length} arquivos`) : 'Anexar documentos' }),
        el('span', { class: 'mut', text: fs.length ? 'Toque para acrescentar mais' : 'PDF com texto ou .txt · até 6 arquivos' })),
      fs.length ? el('ul', { class: 'rz-arqs' }, fs.map((f, i) => el('li', {}, el('span', { text: f.name }), el('span', { class: 'mut', text: `${(f.size / 1048576).toFixed(1).replace('.', ',')} MB` }), el('button', { class: 'linkbtn', onclick: () => { RZ.arquivos.splice(i, 1); renderPdfQuiz(); }, text: 'Tirar' })))) : null,
      el('label', { class: 'gq-f' }, el('span', { class: 'eyebrow', text: 'Tema da revisão' }),
        el('input', { type: 'text', class: 'gq-in', value: RZ.titulo, placeholder: 'Opcional: o Claude dá o nome pelo conteúdo', maxlength: '100', oninput: (e) => { RZ.titulo = e.target.value; } })),
      el('div', { class: 'gq-f' }, el('span', { class: 'eyebrow', text: 'Tamanho' }),
        el('div', { class: 'seg two', role: 'group', 'aria-label': 'Tamanho da revisão' }, Object.entries(RZ_MODOS).map(([k, v]) => el('button', { type: 'button', 'aria-pressed': String(RZ.modo === k), onclick: () => { RZ.modo = k; renderPdfQuiz(); } }, v.rot, el('small', { class: 'rz-segsub', text: ' · ' + v.sub }))))),
      el('label', { class: 'gq-f' }, el('span', { class: 'eyebrow', text: 'No cronograma' }), sel,
        el('span', { class: 'mut', text: 'A revisão aparece nas revisões programadas desse tema e vai anexada no e-mail diário.' })),
      el('div', { class: 'gq-go' },
        el('button', { class: 'btn primary', disabled: !fs.length || GQ.sampleOk !== true, onclick: gerarResumo, text: GQ.sampleOk === null ? 'Conectando ao Claude…' : 'Gerar revisão em PDF' }),
        el('span', { class: 'mut', text: 'Cerca de 2 a 4 min · usa o modelo mais avançado da sua conta' }))].filter(Boolean));
    const ic = card.querySelector('.gq-ic');
    if (ic) ic.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';
    return card;
  }
  function listaResumos() {
    const ms = [...RZ.metas.values()].filter((m) => m.status === 'pronto' && m.conteudo).sort((a, z) => String(z.em).localeCompare(String(a.em)));
    const box = el('div', { class: 'gq-lista' }, el('h2', { class: 'gq-lh', text: 'Suas revisões em PDF' }));
    if (!ms.length) { box.append(el('p', { class: 'hint', text: 'As revisões que você gerar ficam aqui, aparecem no Cronograma no dia da revisão do tema e vão anexadas no e-mail diário.' })); return box; }
    const x = cronoHoje();
    for (const m of ms) {
      if (!m.pdfAsset) subirPdfResumo(m);
      const tema = m.temaId ? crono().temas.find((t) => t.id === m.temaId) : crono().temas.find((t) => resumosDoTema(t).some((r) => r.id === m.id));
      const hj = tema && x.revs.some((y) => y.t.id === tema.id);
      const sel = el('select', { class: 'gq-in rz-cron sm', 'aria-label': 'Tema do cronograma' }, opcoesCronRz(m.temaId || ''));
      sel.addEventListener('change', () => ligarResumo(m.id, sel.value));
      box.append(el('div', { class: 'gq-item' },
        el('div', { class: 'gq-it' },
          el('h3', {}, el('span', { class: 'rz-ico', 'aria-hidden': 'true', text: 'PDF' }), m.titulo, hj ? el('span', { class: 'pill', text: 'revisão hoje' }) : null),
          el('div', { class: 'mut', text: [(m.fontes || []).map((f) => f.nome).join(', '), `${(m.conteudo.secoes || []).length} tópicos`, m.modo === 'completo' ? 'completo' : 'enxuto', fmtCurto(diaLocal(m.em)), tema ? `cronograma: ${tema.nome}${m.temaId ? '' : ' (pelo nome)'}` : 'sem tema no cronograma', m.emailEm ? 'enviada por e-mail' : m.pdfAsset ? 'vai no próximo e-mail' : null].filter(Boolean).join(' · ') })),
        el('div', { class: 'actions' },
          el('button', { class: 'btn sm primary', onclick: () => abrirResumo(m.id), text: 'Ler' }),
          el('button', { class: 'btn sm', onclick: () => baixarResumo(m.id), text: 'Baixar PDF' }),
          el('button', { class: 'btn sm warn' + (RZ.armado === m.id ? ' armed' : ''), onclick: () => {
            if (RZ.armado === m.id) excluirResumo(m.id);
            else { RZ.armado = m.id; renderPdfQuiz(); setTimeout(() => { if (RZ.armado === m.id) { RZ.armado = null; renderPdfQuiz(); } }, 4000); }
          }, text: RZ.armado === m.id ? 'Confirmar exclusão' : 'Excluir' })),
        el('label', { class: 'rz-lig' }, el('span', { class: 'mut', text: 'Tema do cronograma' }), sel)));
    }
    return box;
  }
  function abasPdf() {
    const b = (k, t) => el('button', { type: 'button', 'aria-pressed': String(RZ.aba === k), onclick: () => { RZ.aba = k; try { localStorage.setItem('questr-pdf-aba', k); } catch {} renderPdfQuiz(); } }, t);
    return el('div', { class: 'seg two rz-abas', role: 'group', 'aria-label': 'Quiz de PDF' }, b('quiz', 'Quiz de questões'), b('resumo', 'Revisão rápida (PDF)'));
  }

  // ---- v48: revisão rápida por tema de cada quiz de PDF (anexar o PDF do tema) ----
  RZ.abertos = new Set();
  const rzDoTemaQuiz = (bid, t) => [...RZ.metas.values()].filter((m) => m.status === 'pronto' && m.conteudo && m.quiz === bid && m.tema === t).sort((a, z) => String(z.em).localeCompare(String(a.em)));
  function rzAnexarTema(b, t, files) {
    if (RZ.job) { toast('Já há uma revisão sendo montada. Espere ela terminar.'); return; }
    if (GQ.sampleOk !== true || !S.db) { toast('A revisão é escrita pelo Claude: abra o app pelo Claude para gerar.'); return; }
    const fs = [...(files || [])].filter((f) => /\.(pdf|txt|md)$/i.test(f.name) || f.type === 'application/pdf' || f.type === 'text/plain').slice(0, 6);
    if (!fs.length) { toast('Escolha arquivos PDF ou texto (.txt).'); return; }
    const grande = fs.find((f) => f.size > 25 * 1024 * 1024); if (grande) { toast(`"${grande.name}" tem mais de 25 MB.`); return; }
    // tema do cronograma ligado a este quiz/tema, se houver; senão liga pelo nome
    const ct = crono().temas.find((x) => x.liga && x.liga.b === b.id && x.liga.t === t) || crono().temas.find((x) => x.liga && x.liga.b === b.id);
    RZ.arquivos = fs; RZ.titulo = t === '*' ? b.titulo : t; RZ.cron = ct ? ct.id : ''; RZ.quiz = b.id; RZ.temaQ = t;
    RZ.aba = 'resumo'; try { localStorage.setItem('questr-pdf-aba', 'resumo'); } catch {}
    gerarResumo();
  }
  // v49: um PDF só por quiz, cobrindo o tema inteiro do quiz (sem dividir por subtemas)
  function temasRzQuiz(b) {
    const r = [...RZ.metas.values()].filter((m) => m.status === 'pronto' && m.conteudo && m.quiz === b.id).sort((a, z) => String(z.em).localeCompare(String(a.em)))[0];
    const inp = el('input', { type: 'file', multiple: true, accept: 'application/pdf,.pdf,.txt,.md,text/plain', class: 'gq-file', onchange: (e) => { rzAnexarTema(b, '*', e.target.files); e.target.value = ''; } });
    const anexar = el('label', { class: 'btn sm' + (r ? '' : ' primary') + (RZ.job ? ' dis' : ''), title: 'Anexe o PDF do tema deste quiz: o Claude monta a revisão rápida com o visual ARCCORE' }, inp, r ? 'Trocar PDF' : 'Anexar PDF do tema');
    return el('div', { class: 'rz-tq rz-tq1' },
      el('div', { class: 'rz-tqr' },
        el('div', { class: 'rz-tqt' }, el('b', {}, el('span', { class: 'rz-ico', 'aria-hidden': 'true', text: 'PDF' }), ' Revisão rápida do tema'),
          el('small', { class: 'mut', text: r ? `${r.titulo} · ${fmtCurto(diaLocal(r.em))}${r.emailEm ? ' · enviada por e-mail' : ' · vai no próximo e-mail'}` : 'Anexe um PDF com o tema inteiro: vira a revisão rápida deste quiz, no Cronograma e no e-mail diário.' })),
        el('div', { class: 'actions' },
          r ? el('button', { class: 'btn sm primary', onclick: () => abrirResumo(r.id), text: 'Ler' }) : null,
          r ? el('button', { class: 'btn sm', onclick: () => baixarResumo(r.id), text: 'Baixar PDF' }) : null,
          anexar)));
  }
