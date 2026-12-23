  // ---------- busca nas questões (v34): tema, enunciado, alternativas e comentários de todos os bancos ----------
  const BX = { q: '', banco: '*', campo: 'tudo', sit: 'todas', ver: 40, pronto: false, t: null };
  const LBX = 'questr-buscas';
  ORIGEM.busca = { nome: 'Busca', treino: 'Questões da busca', de: 'busca' };
  const BX_CAMPOS = [['tudo', 'Tudo'], ['tema', 'Tema'], ['enun', 'Enunciado'], ['alt', 'Alternativas'], ['com', 'Comentários']];
  const BX_NOME = { tema: 'Tema', enun: 'Enunciado', alt: 'Alternativa', com: 'Comentário' };
  const BX_PESO = { tema: 6, enun: 3, alt: 2, com: 1 };
  const BX_SIT = [['todas', 'Todas'], ['ineditas', 'Inéditas'], ['erradas', 'Errei'], ['certas', 'Acertei']];
  // normaliza letra a letra (tamanho igual ao original, para destacar o trecho certo)
  const bxMemo = new Map();
  const bxNorm = (s) => { let o = ''; for (const c of s) { let m = bxMemo.get(c); if (m == null) { m = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); m = m.length === c.length ? m : c.toLowerCase().length === c.length ? c.toLowerCase() : c; bxMemo.set(c, m); } o += m; } return o; };
  const bxTxt = (v) => v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.map(bxTxt).join('\n') : typeof v === 'object' ? Object.values(v).map(bxTxt).join('\n') : String(v);
  const bxIdx = new WeakMap();
  function bxIndice(b) {
    let ix = bxIdx.get(b.questoes); if (ix) return ix;
    ix = b.questoes.map((q) => {
      const alts = LETRAS.filter((L) => q.alternativas?.[L]).map((L) => `${L}) ${q.alternativas[L]}`).join('\n');
      const com = ['raciocinio', 'analise', 'perola', 'resumo', 'pegadinhas', 'ressalva', 'evidencias', 'apostila'].map((k) => bxTxt(q[k])).filter(Boolean).join('\n');
      const raw = { tema: q.tema || '', enun: q.enunciado || '', alt: alts, com };
      const nrm = {}; for (const k in raw) nrm[k] = bxNorm(raw[k]);
      return { q, raw, nrm };
    });
    bxIdx.set(b.questoes, ix); return ix;
  }
  function bxTermos(s) {
    const t = []; const re = /"([^"]+)"|(\S+)/g; let m;
    const n = bxNorm(s);
    while ((m = re.exec(n))) { const x = (m[1] || m[2]).trim().replace(/^[.,;:!?()]+|[.,;:!?()]+$/g, ''); if (x) t.push(x); }
    const longos = t.filter((x) => x.length >= 2);
    return longos.length ? [...new Set(longos)] : t;
  }
  // v43: a busca inclui os quizzes gerados no Quiz de PDF
  const bxListas = () => [...S.bancos, ...S.gerados.filter((b) => b.questoes?.length)];
  function bxBuscar() {
    const termos = bxTermos(BX.q); if (!termos.length) return { termos, res: [] };
    const campos = BX.campo === 'tudo' ? ['tema', 'enun', 'alt', 'com'] : [BX.campo];
    const res = [];
    const todos = bxListas();
    for (const b of todos) {
      if (BX.banco === '*pdf' ? !b.gerado : BX.banco !== '*' && b.id !== BX.banco) continue;
      for (const it of bxIndice(b)) {
        let score = 0; const onde = new Set(); let ok = true;
        for (const t of termos) {
          let achou = false;
          for (const c of campos) if (it.nrm[c].includes(t)) { achou = true; onde.add(c); score += BX_PESO[c]; }
          if (!achou) { ok = false; break; }
        }
        if (!ok) continue;
        if (termos.length > 1) { const frase = termos.join(' '); for (const c of campos) if (it.nrm[c].includes(frase)) score += BX_PESO[c] * 2; }
        const r = getResp(b.id, it.q.n);
        if (BX.sit === 'ineditas' && r) continue;
        if (BX.sit === 'erradas' && !(r && !r.acertou)) continue;
        if (BX.sit === 'certas' && !(r && r.acertou)) continue;
        res.push({ b, n: it.q.n, it, r, score, onde });
      }
    }
    res.sort((x, y) => y.score - x.score || todos.indexOf(x.b) - todos.indexOf(y.b) || (+x.n - +y.n));
    return { termos, res };
  }
  // trecho do campo com o primeiro termo encontrado, com os termos destacados
  function bxTrecho(raw, nrm, termos, max = 240) {
    let pos = -1; for (const t of termos) { const i = nrm.indexOf(t); if (i >= 0 && (pos < 0 || i < pos)) pos = i; }
    let ini = 0, fim = raw.length;
    if (raw.length > max) { ini = Math.max(0, pos - 70); fim = Math.min(raw.length, ini + max); if (ini > 0) { const sp = raw.indexOf(' ', ini); if (sp > 0 && sp < pos) ini = sp + 1; } }
    const sub = raw.slice(ini, fim).replace(/\s+/g, ' '); const sn = nrm.slice(ini, fim).replace(/\s+/g, ' ');
    const marcas = [];
    for (const t of termos) { let i = sn.indexOf(t); while (i >= 0) { marcas.push([i, i + t.length]); i = sn.indexOf(t, i + t.length); } }
    marcas.sort((a, b) => a[0] - b[0]);
    const out = []; let k = 0;
    if (ini > 0) out.push('…');
    for (const [a, b] of marcas) { if (a < k) continue; if (a > k) out.push(sub.slice(k, a)); out.push(el('mark', { class: 'bx', text: sub.slice(a, b) })); k = b; }
    out.push(sub.slice(k)); if (fim < raw.length) out.push('…');
    return out;
  }
  const bxRecentes = () => { try { return JSON.parse(localStorage.getItem(LBX) || '[]').filter((x) => typeof x === 'string').slice(0, 8); } catch { return []; } };
  function bxGuardar(q) { q = q.trim(); if (q.length < 2) return; try { const l = bxRecentes().filter((x) => bxNorm(x) !== bxNorm(q)); l.unshift(q); localStorage.setItem(LBX, JSON.stringify(l.slice(0, 8))); } catch {} }
  function bxAbrir(itens, guardar = true) {
    if (guardar) bxGuardar(BX.q);
    treinarFixa(itens.map((x) => ({ b: x.b, n: x.n })), 'busca');
  }
  function abrirBusca(q) {
    if (typeof q === 'string') { BX.q = q; BX.ver = 40; }
    irAba('busca');
    const i = $('#bx-q'); if (i) { if (typeof q === 'string') i.value = q; try { i.focus({ preventScroll: true }); } catch { i.focus(); } }
  }
  function renderBusca(nav) {
    const v = $('#v-busca');
    if (!BX.pronto || !v.querySelector('#bx-q')) {
      const inp = el('input', { id: 'bx-q', type: 'search', placeholder: 'Digite um tema: Buerger, Whipple, Fontaine, TEV…', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', 'aria-label': 'Pesquisar nas questões' });
      inp.value = BX.q;
      const limpar = el('button', { class: 'bx-limpar', type: 'button', 'aria-label': 'Limpar busca', title: 'Limpar', hidden: !BX.q, onclick: () => { inp.value = ''; BX.q = ''; BX.ver = 40; bxResultados(); inp.focus(); }, text: '×' });
      inp.addEventListener('input', () => { clearTimeout(BX.t); limpar.hidden = !inp.value; BX.t = setTimeout(() => { BX.q = inp.value; BX.ver = 40; bxResultados(); }, 140); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); clearTimeout(BX.t); BX.q = inp.value; bxGuardar(BX.q); bxResultados(); inp.blur(); }
        if (e.key === 'Escape' && inp.value) { e.preventDefault(); limpar.click(); }
      });
      const campo = el('div', { class: 'bx-campo', role: 'search' }); campo.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>'; campo.append(inp, limpar);
      const fil = el('div', { class: 'bx-filtros', id: 'bx-filtros' });
      v.replaceChildren(
        el('div', { class: 'stats-head', style: 'margin-bottom:14px' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Todos os bancos' }), el('h1', { text: 'Pesquisar nas questões' }))),
        campo, fil, el('div', { id: 'bx-res' }));
      BX.pronto = true;
    }
    bxFiltros(); bxResultados();
    if (nav) { const i = $('#bx-q'); try { i.focus({ preventScroll: true }); } catch { i?.focus(); } }
  }
  function bxFiltros() {
    const fil = $('#bx-filtros'); if (!fil) return;
    const ger = S.gerados.filter((b) => b.questoes?.length);
    if (BX.banco !== '*' && BX.banco !== '*pdf' && !bxListas().some((b) => b.id === BX.banco)) BX.banco = '*';
    const sel = el('select', { id: 'bx-banco' }, el('option', { value: '*', text: ger.length ? 'Todos (bancos e Quiz de PDF)' : 'Todos os bancos', selected: BX.banco === '*' }),
      el('optgroup', { label: 'Bancos' }, S.bancos.map((b) => el('option', { value: b.id, text: b.titulo, selected: b.id === BX.banco }))),
      ger.length ? el('optgroup', { label: 'Quiz de PDF' }, el('option', { value: '*pdf', text: 'Todos os quizzes de PDF', selected: BX.banco === '*pdf' }), ger.map((b) => el('option', { value: b.id, text: b.titulo, selected: b.id === BX.banco }))) : null);
    sel.addEventListener('change', () => { BX.banco = sel.value; BX.ver = 40; bxResultados(); });
    const seg = (lista, chave, rot) => el('div', { class: 'grp' }, rot, el('div', { class: 'seg', role: 'group', 'aria-label': rot },
      ...lista.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(BX[chave] === k), onclick: () => { BX[chave] = k; BX.ver = 40; bxFiltros(); bxResultados(); }, text: t }))));
    fil.replaceChildren(el('label', { class: 'sel', for: 'bx-banco' }, 'Banco', sel), seg(BX_CAMPOS, 'campo', 'Procurar em'), seg(BX_SIT, 'sit', 'Situação'));
  }
  function bxSugestoes() {
    const box = []; const rec = bxRecentes();
    const chip = (t) => el('button', { class: 'chip', type: 'button', onclick: () => abrirBusca(t), text: t });
    if (rec.length) box.push(el('div', { class: 'bx-bloco' }, el('h2', { text: 'Buscas recentes' }), el('div', { class: 'bx-sug' }, ...rec.map(chip))));
    const subs = new Map();
    for (const b of bxListas()) for (const q of b.questoes) { const s = subDe(q) || temaDe(q); if (s) subs.set(s, (subs.get(s) || 0) + 1); }
    const top = [...subs.entries()].filter(([s]) => s.length <= 48).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([s]) => s);
    if (top.length) box.push(el('div', { class: 'bx-bloco' }, el('h2', { text: 'Temas com mais questões' }), el('div', { class: 'bx-sug' }, ...top.map(chip))));
    box.push(el('p', { class: 'bx-dica', text: 'A busca ignora acentos e maiúsculas. Várias palavras precisam aparecer todas na questão; use aspas para uma expressão exata, como "síndrome compartimental".' }));
    return box;
  }
  function bxResultados() {
    const box = $('#bx-res'); if (!box) return;
    const lim = $('.bx-limpar'); if (lim) lim.hidden = !BX.q;
    if (!BX.q.trim()) { box.replaceChildren(...bxSugestoes()); return; }
    const { termos, res } = bxBuscar();
    if (!res.length) {
      box.replaceChildren(vazio('filtro', 'Nada encontrado', BX.campo !== 'tudo' || BX.sit !== 'todas' || BX.banco !== '*' ? 'Tente procurar em "Tudo", em todos os bancos e em todas as situações.' : 'Tente uma palavra mais curta ou um sinônimo (ex.: "TVP" ou "trombose").'));
      return;
    }
    const nb = new Set(res.map((x) => x.b.id)).size;
    const ined = res.filter((x) => !x.r).length, err = res.filter((x) => x.r && !x.r.acertou).length;
    const topo = el('div', { class: 'bx-topo' },
      el('span', { class: 'cnt' }, el('b', { text: String(res.length) }), ` ${res.length === 1 ? 'questão' : 'questões'}`, nb > 1 ? ` em ${nb} bancos` : '', ` · ${ined} inéditas · ${err} erradas`),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        err && err < res.length ? el('button', { class: 'btn sm', type: 'button', onclick: () => bxAbrir(res.filter((x) => x.r && !x.r.acertou)), text: `Só as erradas (${err})` }) : null,
        el('button', { class: 'btn primary sm', type: 'button', onclick: () => bxAbrir(res), text: res.length === 1 ? 'Resolver' : `Resolver as ${res.length}` })));
    const ordemCampos = ['enun', 'alt', 'com', 'tema'];
    const lista = el('div', { class: 'bx-lista' }, ...res.slice(0, BX.ver).map((x) => {
      const c = ordemCampos.find((k) => x.onde.has(k) && k !== 'tema') || 'enun';
      const st = !x.r ? el('span', { class: 'bx-st ne', text: 'Inédita' }) : x.r.acertou ? el('span', { class: 'bx-st ok', text: 'Acertei' }) : el('span', { class: 'bx-st bad', text: 'Errei' });
      return el('button', { class: 'bx-item', type: 'button', title: 'Abrir e resolver esta questão', onclick: () => bxAbrir([x]) },
        el('div', { class: 'bx-meta' }, bdot(x.b.id), el('span', { text: (x.b.gerado ? 'Quiz de PDF · ' : '') + curto(x.b.titulo) }), el('span', { class: 'bx-q', text: `Questão ${x.n}` }), st),
        el('div', { class: 'bx-tema' }, ...(x.onde.has('tema') ? bxTrecho(x.it.raw.tema, x.it.nrm.tema, termos, 400) : [x.it.raw.tema || 'Sem tema'])),
        el('p', { class: 'bx-trecho' }, c !== 'enun' ? el('span', { class: 'bx-onde', text: BX_NOME[c] }) : null, ...bxTrecho(x.it.raw[c], x.it.nrm[c], x.onde.has(c) ? termos : [])));
    }));
    const mais = res.length > BX.ver ? el('button', { class: 'btn bx-mais', type: 'button', onclick: () => { BX.ver += 40; bxResultados(); }, text: `Mostrar mais (${res.length - BX.ver} restantes)` }) : null;
    box.replaceChildren(topo, lista, mais || '');
  }
  $('#home-busca')?.addEventListener('click', () => abrirBusca());
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const digitando = ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) || document.activeElement?.isContentEditable;
    if ((e.key === '/' && !digitando && !e.metaKey && !e.ctrlKey && !e.altKey) || ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K'))) {
      if (document.querySelector('.tour-bg')) return;
      e.preventDefault(); abrirBusca();
    }
  });
