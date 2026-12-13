  // ---------- estatísticas: evolução, pontos fracos, confiança ----------
  function renderEvol(bs) {
    const box = $('#evol');
    const dias = []; for (let i = 29; i >= 0; i--) dias.push(addDias(hoje(), -i));
    const pts = dias.map((d) => {
      const x = S.dias.get(d); let f = 0, c = 0;
      if (x) { if (S.stBanco === '*') { f = x.feitas || 0; c = x.certas || 0; } else { const pb = (x.porBanco || {})[S.stBanco] || {}; f = pb.f || 0; c = pb.c || 0; } }
      return { d, f, c };
    });
    const totF = pts.reduce((a, p) => a + p.f, 0), totC = pts.reduce((a, p) => a + p.c, 0);
    const ativos = pts.filter((p) => p.f).length;
    const meta = S.cfgG.metaDiaria || 20;
    const W = 600, H1 = 120, H2 = 110, L = 34, R = 8, T = 10, Bm = 18;
    const iw = (W - L - R) / pts.length;
    const maxF = Math.max(meta, ...pts.map((p) => p.f), 5);
    const passo = maxF > 60 ? 20 : maxF > 30 ? 10 : 5; const topF = Math.ceil(maxF / passo) * passo;
    const y1 = (v) => T + (H1 - T - Bm) * (1 - v / topF);
    const y2 = (v) => T + (H2 - T - Bm) * (1 - v / 100);
    const ns = 'http://www.w3.org/2000/svg';
    const sv = (tag, a = {}) => { const n = document.createElementNS(ns, tag); for (const [k, val] of Object.entries(a)) n.setAttribute(k, val); return n; };
    const txt = (x, y, s, a = {}) => { const n = sv('text', { x, y, ...a }); n.textContent = s; return n; };
    const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
    const resumo = () => { readout.textContent = totF ? `Últimos 30 dias: ${totF} questões em ${ativos} ${ativos === 1 ? 'dia' : 'dias'}, ${pct(totC, totF)}% de acerto. Passe o dedo ou o mouse sobre um dia.` : 'Ainda não há questões nos últimos 30 dias.'; };
    const mostrar = (p) => { readout.textContent = `${fmtCurto(p.d)}: ${p.f} ${p.f === 1 ? 'questão' : 'questões'}` + (p.f ? `, ${p.c} certas (${pct(p.c, p.f)}%)` : ''); };
    // gráfico 1: questões por dia
    const g1 = sv('svg', { viewBox: `0 0 ${W} ${H1}`, class: 'chart', role: 'img', 'aria-label': 'Questões respondidas por dia nos últimos 30 dias' });
    for (let v = 0; v <= topF; v += passo) { g1.append(sv('line', { x1: L, x2: W - R, y1: y1(v), y2: y1(v), class: 'grid' })); g1.append(txt(L - 6, y1(v) + 4, String(v), { class: 'ax', 'text-anchor': 'end' })); }
    if (S.stBanco === '*') { g1.append(sv('line', { x1: L, x2: W - R, y1: y1(meta), y2: y1(meta), class: 'metaline' })); g1.append(txt(W - R, y1(meta) - 4, `meta ${meta}`, { class: 'ax', 'text-anchor': 'end' })); }
    const empilhar = S.stBanco === '*';
    const ordemB = empilhar ? S.bancos.map((b) => b.id) : [S.stBanco];
    const barra = (x, yTop, w, h, cor, topo) => { if (h <= 0) return; const r = topo ? Math.min(3, h) : 0;
      g1.append(sv('path', { d: `M${x},${yTop + h} v${-(h - r)} q0,${-r} ${r},${-r} h${w - 2 * r} q${r},0 ${r},${r} v${h - r} z`, style: `fill:${cor}` })); };
    pts.forEach((p, i) => {
      const x = L + i * iw + 1, w = Math.max(2, iw - 2);
      if (p.f) {
        const x0 = S.dias.get(p.d) || {}; const pb = x0.porBanco || {};
        const segs = ordemB.map((id) => ({ id, f: empilhar ? (pb[id]?.f || 0) : p.f })).filter((s0) => s0.f);
        const soma = segs.reduce((a, s0) => a + s0.f, 0); if (empilhar && soma < p.f) segs.push({ id: null, f: p.f - soma });
        let base = y1(0);
        segs.forEach((s0, k) => { const h = y1(0) - y1(s0.f); const topo = k === segs.length - 1; barra(x, base - h, w, topo ? h : Math.max(0, h - 2), s0.id ? corBanco(s0.id) : 'var(--ink-3)', topo); base -= h; });
      }
      const hit = sv('rect', { x: L + i * iw, y: T, width: iw, height: H1 - T, class: 'hit' });
      hit.addEventListener('mouseenter', () => mostrar(p)); hit.addEventListener('click', () => mostrar(p)); hit.addEventListener('mouseleave', resumo);
      g1.append(hit);
    });
    [0, 7, 14, 21, 29].forEach((i) => g1.append(txt(L + i * iw + iw / 2, H1 - 4, i === 29 ? 'hoje' : fmtCurto(pts[i].d), { class: 'ax', 'text-anchor': 'middle' })));
    // gráfico 2: % de acerto por dia
    const g2 = sv('svg', { viewBox: `0 0 ${W} ${H2}`, class: 'chart', role: 'img', 'aria-label': 'Percentual de acerto por dia nos últimos 30 dias' });
    for (const v of [0, 50, 100]) { g2.append(sv('line', { x1: L, x2: W - R, y1: y2(v), y2: y2(v), class: 'grid' })); g2.append(txt(L - 6, y2(v) + 4, v + '%', { class: 'ax', 'text-anchor': 'end' })); }
    const cx = (i) => L + i * iw + iw / 2;
    const com = pts.map((p, i) => ({ ...p, i })).filter((p) => p.f);
    if (com.length > 1) g2.append(sv('path', { d: com.map((p, k) => `${k ? 'L' : 'M'}${cx(p.i)},${y2(pct(p.c, p.f))}`).join(' '), class: 'line' }));
    com.forEach((p) => g2.append(sv('circle', { cx: cx(p.i), cy: y2(pct(p.c, p.f)), r: 4, class: 'dot' })));
    pts.forEach((p, i) => { const hit = sv('rect', { x: L + i * iw, y: T, width: iw, height: H2 - T, class: 'hit' }); hit.addEventListener('mouseenter', () => mostrar(p)); hit.addEventListener('click', () => mostrar(p)); hit.addEventListener('mouseleave', resumo); g2.append(hit); });
    [0, 7, 14, 21, 29].forEach((i) => g2.append(txt(cx(i), H2 - 4, i === 29 ? 'hoje' : fmtCurto(pts[i].d), { class: 'ax', 'text-anchor': 'middle' })));
    resumo();
    const usados = empilhar ? S.bancos.filter((b) => pts.some((p) => (S.dias.get(p.d)?.porBanco || {})[b.id]?.f)) : [];
    const legenda = usados.length > 1 ? el('div', { class: 'legend-b' }, usados.map((b) => el('span', {}, bdot(b.id), b.titulo))) : null;
    box.replaceChildren(...[el('h2', { text: 'Evolução' }), readout, legenda].filter(Boolean),
      el('div', { class: 'charts' }, el('div', {}, el('span', { class: 'clabel', text: 'Questões por dia' }), g1), el('div', {}, el('span', { class: 'clabel', text: '% de acerto no dia' }), g2)));
  }

  function renderFracos(bs) {
    const box = $('#fracos'); const MIN = 3;
    const linhas = [];
    for (const b of bs) for (const t of b.temas) {
      const qs = b.questoes.filter((q) => temaDe(q) === t); let f = 0, c = 0;
      for (const q of qs) { const r = getResp(b.id, q.n); if (r) { f++; if (r.acertou) c++; } }
      if (f >= MIN) linhas.push({ b, t, f, c, total: qs.length, ineditas: qs.length - f, erradas: f - c });
    }
    linhas.sort((a, b) => pct(a.c, a.f) - pct(b.c, b.f) || b.f - a.f);
    const top = linhas.slice(0, 6);
    const treinar = (x) => {
      S.temasOff[x.b.id] = new Set(x.b.temas.filter((t) => t !== x.t));
      iniciar(x.b.id, x.ineditas ? 'nao' : x.erradas ? 'erradas' : 'todas', 'aleatorio');
    };
    box.replaceChildren(el('h2', { text: 'Pontos fracos' }), el('p', { class: 'hint', text: `Temas com menor acerto (mínimo de ${MIN} respondidas). Treinar abre só aquele tema.` }), el('button', { class: 'linkbtn', style: 'justify-self:start', onclick: () => go('pontofraco'), text: 'Ver tudo na aba Ponto fraco →' }),
      top.length ? el('div', { class: 'weak' }, top.map((x, i) => {
        const p = pct(x.c, x.f);
        return el('div', { class: 'wrow' },
          el('span', { class: 'rank num', text: String(i + 1) }),
          el('div', { class: 'trow' }, el('span', { class: 'name', text: (bs.length > 1 ? x.b.titulo + ' · ' : '') + x.t }), el('span', { class: 'val num', text: `${p}%` }),
            el('div', { class: 'meter' }, el('div', { class: 'hit ' + lvl(p), style: `width:${p}%` })),
            el('span', { class: 'cov', text: `${x.c}/${x.f} certas · ${x.ineditas} inéditas` })),
          el('button', { class: 'btn sm', onclick: () => treinar(x), text: x.ineditas ? 'Treinar' : 'Refazer' }));
      })) : el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: 'Responda pelo menos 3 questões de um tema para ele entrar no ranking.' }));
  }

