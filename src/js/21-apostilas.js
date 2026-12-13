  // ---------- apostilas ----------
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  const AP = { uploads: new Map(), doc: null, docKey: null, zoom: 1, outline: null, obs: null, carregando: false, cap: { assets: null, downloads: null }, pendentePagina: null, sumario: !window.matchMedia('(max-width: 760px)').matches };
  let pdfjsPromessa = null;
  function carregarPdfjs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsPromessa) return pdfjsPromessa;
    const script = (src) => new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => erro(new Error('script')); document.head.append(s); });
    // o worker roda na própria página: carregá-lo antes faz o pdf.js usar o modo sem Worker
    pdfjsPromessa = script(PDFJS + 'pdf.worker.min.js').then(() => script(PDFJS + 'pdf.min.js')).then(() => window.pdfjsLib)
      .catch((e) => { pdfjsPromessa = null; throw e; });
    return pdfjsPromessa;
  }
  function apostilaDe(b) {
    const up = AP.uploads.get(b.id);
    if (up && up.assetId) return { fonte: '/_blob/' + up.assetId, titulo: up.titulo || up.nome || b.titulo, nome: up.nome || `${b.id}.pdf`, enviada: true, capitulos: up.capitulos || null, up };
    if (b.apostila) return { fonte: b.apostila.arquivo, titulo: b.apostila.titulo, nome: b.apostila.arquivo.split('/').pop(), enviada: false, capitulos: b.apostila.capitulos || null, sumario: b.apostila.sumario || null };
    return null;
  }
  function capituloDe(b, n) {
    const a = apostilaDe(b); if (!a || !a.capitulos) return null;
    return a.capitulos.find((c) => n >= c.de && n <= c.ate) || null;
  }
  function abrirApostila(bId, pagina) { S.apPdf = !!banco(bId)?.gerado; S.apBanco = bId; AP.pendentePagina = pagina || null; go('apostilas'); }
  function blocoApostila(b, q) {
    const a = apostilaDe(b); if (!a) return null;
    const c = b.gerado ? paginaGerada(b, q) : capituloDe(b, q.n);
    return el('div', { class: 'block apref' },
      el('div', {}, el('h3', { text: 'Material teórico' }), el('span', { text: c ? (c.num ? `Capítulo ${c.num} · ${c.titulo}` : `PDF original · ${a.titulo}`) : a.titulo })),
      el('button', { class: 'btn sm', onclick: () => abrirApostila(b.id, c ? c.pagina : 1), text: c ? `Abrir na apostila · p. ${c.pagina}` : 'Abrir apostila' }));
  }

  async function prepararCaps() {
    try { AP.cap.assets = await window.claude?.use?.('assets'); } catch { AP.cap.assets = null; }
    try { AP.cap.downloads = await window.claude?.use?.('downloads'); } catch { AP.cap.downloads = null; }
    if (S.view === 'apostilas') renderApostilas();
  }

  async function enviarApostila(b, file) {
    const assets = AP.cap.assets; if (!assets || !file) return;
    if (file.type && file.type !== 'application/pdf') { toast('Escolha um arquivo PDF.'); return; }
    if (file.size > 20 * 1024 * 1024) { toast('O PDF tem mais de 20 MB. Comprima o arquivo e tente de novo.'); return; }
    toast('Enviando apostila…');
    try {
      const anterior = AP.uploads.get(b.id);
      const r = await assets.upload(file, { type: 'application/pdf' });
      const rec = { banco: b.id, assetId: r.id, nome: file.name, titulo: file.name.replace(/\.pdf$/i, ''), tamanho: r.sizeBytes || file.size, em: new Date().toISOString() };
      AP.uploads.set(b.id, rec);
      if (S.db) await S.db.doc('apostilas/' + b.id).set(rec);
      if (anterior?.assetId) { try { await assets.delete(anterior.assetId); } catch (e) { registrarErro('apagar arquivo', e, false); } }
      AP.docKey = null; toast('Apostila adicionada.'); renderApostilas();
    } catch (e) {
      toast(e?.code === 'quota_exceeded' ? 'Sem espaço para mais arquivos neste app.' : e?.code === 'unsupported_type' ? 'Este tipo de arquivo não é aceito. Use PDF.' : 'Não consegui enviar a apostila. Tente de novo.');
    }
  }
  async function removerEnvio(b) {
    const up = AP.uploads.get(b.id); if (!up) return;
    AP.uploads.delete(b.id);
    if (S.db) { try { await S.db.doc('apostilas/' + b.id).delete(); } catch (e) { registrarErro('apagar apostilas', e, false); } }
    if (AP.cap.assets && up.assetId) { try { await AP.cap.assets.delete(up.assetId); } catch (e) { registrarErro('apagar arquivo', e, false); } }
    AP.docKey = null; toast(b.apostila ? 'Voltou para a apostila padrão do bloco.' : 'Apostila removida.'); renderApostilas();
  }
  async function baixarApostila(a) {
    const dl = AP.cap.downloads; if (!dl) return;
    try {
      const r = await fetch(a.fonte); const blob = await r.blob();
      await dl.save({ filename: /\.pdf$/i.test(a.nome) ? a.nome : a.nome + '.pdf', data: blob });
    } catch (e) { if (e?.code !== 'declined') toast('Não consegui baixar o arquivo.'); }
  }

  function renderApostilas() {
    const v = $('#v-apostilas');
    const apL = S.apPdf ? S.gerados : S.bancos;
    if (!apL.find((b) => b.id === S.apBanco)) S.apBanco = (apL.find((b) => apostilaDe(b)) || apL[0])?.id;
    const b = banco(S.apBanco);
    const lista = el('div', { class: 'aplist' }, apL.map((x) => {
      const a = apostilaDe(x);
      return el('button', { class: 'apitem', 'aria-current': String(x.id === S.apBanco), onclick: () => { S.apBanco = x.id; AP.pendentePagina = null; renderApostilas(); } },
        el('span', { class: 'aptit' }, bdot(x.id), x.titulo),
        el('small', { text: a ? (a.enviada ? `PDF enviado · ${a.nome}` : a.titulo) : 'Sem apostila ainda' }));
    }));
    const a = b ? apostilaDe(b) : null;
    const leitor = el('div', { class: 'reader' });
    if (!a) {
      leitor.append(vazio('livro', `Nenhuma apostila em ${b?.titulo || 'este bloco'}`,
        ( AP.cap.assets ? 'Anexe o PDF do material teórico deste bloco. Ele fica disponível aqui e nas questões do bloco.' : 'Envie o PDF no chat do projeto e peça para anexá-lo a este bloco.'),
        AP.cap.assets ? botaoEnvio(b, 'Adicionar apostila (PDF)', true) : null));
    } else {
      const ferr = el('div', { class: 'aptools' },
        el('button', { class: 'iconbtn', 'aria-pressed': String(AP.sumario), onclick: () => { AP.sumario = !AP.sumario; renderApostilas(); }, text: 'Sumário' }),
        botaoLeitura(),
        el('span', { class: 'spacer' }),
        el('button', { class: 'iconbtn', 'aria-label': 'Diminuir zoom', onclick: () => zoom(-0.15), text: '−' }),
        el('span', { class: 'num zoomv', id: 'ap-zoom', text: Math.round(AP.zoom * 100) + '%' }),
        el('button', { class: 'iconbtn', 'aria-label': 'Aumentar zoom', onclick: () => zoom(0.15), text: '+' }),
        el('span', { class: 'num pagev', id: 'ap-pag', text: '' }),
        AP.cap.downloads ? el('button', { class: 'iconbtn apx', onclick: () => baixarApostila(a), text: 'Baixar' }) : null,
        AP.cap.assets ? el('span', { class: 'apx' }, botaoEnvio(b, 'Substituir')) : null,
        AP.cap.assets && a.enviada ? el('button', { class: 'iconbtn apx', onclick: () => removerEnvio(b), text: b.apostila ? 'Usar padrão' : 'Remover' }) : null);
      const sumario = el('nav', { class: 'outline', id: 'ap-sum', hidden: !AP.sumario, 'aria-label': 'Sumário da apostila' }, el('div', { class: 'skbank', style: 'padding:6px' }, [1, 2, 3, 4, 5].map((i) => el('div', { class: 'sk', style: `height:14px;width:${92 - i * 9}%` }))));
      const paginas = el('div', { class: 'pages', id: 'ap-pages', 'aria-busy': 'true' }, el('div', { class: 'sk skpage', 'aria-label': 'Abrindo a apostila' }));
      leitor.append(el('div', { class: 'aphead' }, el('div', {}, el('span', { class: 'eyebrow' }, bdot(b.id), b.titulo), el('h2', { text: a.titulo })), ferr),
        el('div', { class: 'apbody' + (AP.sumario ? '' : ' nosum') }, sumario, paginas));
    }
    v.replaceChildren(
      el('div', { class: 'stats-head' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Apostilas' }), el('h1', { text: 'Material teórico de cada bloco' }))),
      el('div', { class: 'apgrid' }, lista, leitor));
    if (a) abrirPdf(b, a);
  }
  function botaoEnvio(b, texto, primario) {
    const inp = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, id: 'ap-file-' + b.id });
    inp.addEventListener('change', () => { const f = inp.files?.[0]; if (f) enviarApostila(b, f); inp.value = ''; });
    return el('span', {}, inp, el('button', { class: primario ? 'btn primary' : 'iconbtn', onclick: () => inp.click(), text: texto }));
  }
  function zoom(d) { AP.zoom = Math.round(Math.min(2.5, Math.max(0.55, AP.zoom + d)) * 100) / 100; const z = $('#ap-zoom'); if (z) z.textContent = Math.round(AP.zoom * 100) + '%'; montarPaginas(); }

  async function abrirPdf(b, a) {
    const box = $('#ap-pages');
    const chave = b.id + '|' + a.fonte;
    try {
      const lib = await carregarPdfjs();
      if (AP.docKey !== chave) {
        AP.doc = null; AP.outline = null;
        const r = await fetch(a.fonte); if (!r.ok) throw new Error('fetch');
        const dados = new Uint8Array(await r.arrayBuffer());
        AP.doc = await lib.getDocument({ data: dados, isEvalSupported: false, disableFontFace: false, useSystemFonts: false }).promise;
        AP.docKey = chave;
        AP.outline = a.sumario || await carregarSumario(AP.doc);
      }
      if (!$('#ap-pages') || S.apBanco !== b.id) return;
      desenharSumario();
      AP.lw = window.innerWidth;
      await montarPaginas();
      if (AP.pendentePagina) { irPagina(AP.pendentePagina); AP.pendentePagina = null; } AP.instante = false;
    } catch {
      if (box && box.isConnected) box.replaceChildren(vazio('alerta', 'Não consegui abrir a apostila', 'Verifique a conexão e tente de novo.', el('button', { class: 'btn primary', onclick: () => { AP.docKey = null; renderApostilas(); }, text: 'Tentar de novo' })));
    }
  }
  async function carregarSumario(doc) {
    let out = [];
    try {
      const ol = await doc.getOutline(); if (!ol) return [];
      const pag = async (dest) => { try { const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest; if (!d) return null; return (await doc.getPageIndex(d[0])) + 1; } catch { return null; } };
      const limpa = (t) => { t = String(t || '').replace(/\s+/g, ' ').trim(); for (let k = 8; k <= t.length / 2; k++) { if (t.slice(k).startsWith(t.slice(0, k))) { t = t.slice(k); break; } } return t.replace(/‐(?=\p{Ll})/gu, '').replace(/^(\d+(?:\.\d+)*)(?=\p{L})/u, '$1 '); };
      for (const it of ol) {
        const sub = [];
        for (const s0 of it.items || []) sub.push({ t: limpa(s0.title), p: await pag(s0.dest) });
        out.push({ t: limpa(it.title), p: await pag(it.dest), sub });
      }
    } catch { out = []; }
    return out;
  }
  function desenharSumario() {
    const nav = $('#ap-sum'); if (!nav) return;
    const ol = AP.outline || [];
    nav.replaceChildren(...(ol.length ? [el('ol', {}, ol.map((it) => el('li', {},
      el('button', { class: 'olk', onclick: () => irPagina(it.p), disabled: !it.p }, el('span', {}, it.t, it.q ? el('small', { class: 'olq', text: it.q }) : null), el('span', { class: 'num', text: it.p ? String(it.p) : '' })),
      it.sub?.length ? el('ol', {}, it.sub.map((s0) => el('li', {}, el('button', { class: 'olk sub2', onclick: () => irPagina(s0.p), disabled: !s0.p }, el('span', { text: s0.t }), el('span', { class: 'num', text: s0.p ? String(s0.p) : '' }))))) : null)))]
      : [el('p', { class: 'sub', text: 'Esta apostila não tem sumário embutido.' })]));
  }
  async function montarPaginas() {
    const box = $('#ap-pages'); const doc = AP.doc; if (!box || !doc) return;
    if (AP.obs) AP.obs.disconnect();
    const p1 = await doc.getPage(1); const vp = p1.getViewport({ scale: 1 });
    const ratio = vp.height / vp.width;
    const largura = Math.min(box.clientWidth - (AP.leitura && window.innerWidth <= 760 ? 0 : 24), AP.leitura ? 1100 : 860) * AP.zoom;
    box.style.setProperty('--pw', largura + 'px');
    const frag = [];
    for (let i = 1; i <= doc.numPages; i++) frag.push(el('div', { class: 'pg', 'data-p': String(i), style: `height:${Math.round(largura * ratio)}px`, 'aria-label': `Página ${i}` }, el('span', { class: 'pgn num', text: String(i) })));
    box.replaceChildren(...frag);
    const total = doc.numPages; const pag = $('#ap-pag'); if (pag) pag.textContent = `${total} páginas`;
    AP.obs = new IntersectionObserver((ents) => {
      for (const e of ents) {
        const d = e.target; const i = +d.dataset.p;
        if (e.isIntersecting && !d.dataset.ok) desenharPagina(d, i, largura);
      }
    }, { root: null, rootMargin: '600px 0px' });
    box.querySelectorAll('.pg').forEach((d) => AP.obs.observe(d));
    paginaAtual();
  }
  async function desenharPagina(div, i, largura) {
    div.dataset.ok = '1';
    try {
      const page = await AP.doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const vp = page.getViewport({ scale: (largura / base.width) * dpr });
      const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      c.style.width = largura + 'px'; c.style.height = Math.round(largura * base.height / base.width) + 'px';
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      if (div.isConnected) div.prepend(c);
    } catch { div.dataset.ok = ''; }
  }
  function linhaTopo() {
    const h = $('.aphead'); const t = $('.top');
    const sticky = h && getComputedStyle(h).position === 'sticky';
    return (sticky ? (parseFloat(getComputedStyle(h).top) || 0) + h.offsetHeight : (t && getComputedStyle(t).position !== 'static' ? t.offsetHeight : 0)) + 8;
  }
  function paginaAtual() {
    const pg = $('#ap-pag'); if (!pg || !AP.doc) return;
    const y = linhaTopo() + 40; let atual = 1;
    for (const d of document.querySelectorAll('#ap-pages .pg')) { if (d.getBoundingClientRect().top <= y) atual = +d.dataset.p; else break; }
    pg.textContent = `p. ${atual} / ${AP.doc.numPages}`;
  }
  window.addEventListener('scroll', () => { if (S.view !== 'apostilas' || AP.raf) return; AP.raf = requestAnimationFrame(() => { AP.raf = 0; paginaAtual(); }); }, { passive: true });
  const ICON_LER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const ICON_SAIR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
  function botaoLeitura() {
    const bt = el('button', { class: 'iconbtn ler', 'aria-pressed': String(!!AP.leitura), title: AP.leitura ? 'Sair do modo leitura (Esc)' : 'Modo leitura: só a apostila, em tela cheia', onclick: () => alternarLeitura() });
    bt.innerHTML = (AP.leitura ? ICON_SAIR : ICON_LER) + `<span>${AP.leitura ? 'Sair' : 'Modo leitura'}</span>`;
    return bt;
  }
  function paginaVisivel() { const t = ($('#ap-pag')?.textContent || '').match(/p\. (\d+)/); return t ? +t[1] : null; }
  function alternarLeitura(on = !AP.leitura, redesenhar = true) {
    if (on === !!AP.leitura) return;
    const pag = paginaVisivel();
    AP.leitura = on;
    document.body.classList.toggle('leitura', on);
    if (on) { AP.sumAntes = AP.sumario; AP.sumario = false; const de = document.documentElement; if (de.requestFullscreen && document.fullscreenEnabled) de.requestFullscreen().catch(() => {}); }
    else { AP.sumario = AP.sumAntes ?? AP.sumario; if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); }
    if (redesenhar && S.view === 'apostilas') { AP.pendentePagina = pag; AP.instante = true; renderApostilas(); }
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && AP.leitura) alternarLeitura(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && AP.leitura && !document.fullscreenElement) alternarLeitura(false); });
  function irPagina(p) {
    if (!p) return;
    const d = document.querySelector(`#ap-pages .pg[data-p="${p}"]`);
    if (!d) return;
    if (window.matchMedia('(max-width: 760px)').matches && AP.sumario && $('#ap-sum')?.contains(document.activeElement)) { AP.sumario = false; $('#ap-sum').hidden = true; $('.apbody')?.classList.add('nosum'); $('.aptools [aria-pressed]')?.setAttribute('aria-pressed', 'false'); }
    const y = d.getBoundingClientRect().top + window.scrollY - linhaTopo() + 4;
    window.scrollTo({ top: y, behavior: AP.instante ? 'instant' : 'smooth' }); AP.instante = false;
  }
  window.addEventListener('resize', () => { clearTimeout(AP.rz); AP.rz = setTimeout(() => { const w = window.innerWidth; if (S.view === 'apostilas' && AP.doc && Math.abs(w - (AP.lw || 0)) > 40) { AP.lw = w; montarPaginas(); } }, 250); });

