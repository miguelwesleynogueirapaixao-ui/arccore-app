  // ---------- ponto fraco: questões mais erradas e temas de baixo domínio ----------
  const PF = { banco: '*', filtro: 'todas', qtd: 20, verQ: 25, verT: 10 };
  S.filaPF = null; S.listaFixa = null; S.origemFixa = 'pontofraco';
  const ORIGEM = { pontofraco: { nome: 'Ponto fraco', treino: 'Treino do ponto fraco', de: 'ponto fraco' }, anatomia: { nome: 'Anatomia cirúrgica', treino: 'Treino de anatomia cirúrgica', de: 'anatomia' } };
  const errosDe = (r) => { if (!r) return 0; const e = Math.max(0, (r.tentativas || 1) - (r.acertos ?? (r.acertou ? 1 : 0))); return e || (r.acertou ? 0 : 1); };
  // [{b, n}] -> treino em sequência, um banco por vez, na ordem dada
  function treinarFixa(itens, origem = 'pontofraco') {
    S.origemFixa = origem; if (origem !== 'revdia') S.revDia = null;
    const grupos = [];
    for (const x of itens) { let g = grupos.find((y) => y.id === x.b.id); if (!g) grupos.push(g = { id: x.b.id, ns: [] }); g.ns.push(x.n); }
    if (!grupos.length) return;
    S.filaPF = grupos.slice(1); S.listaFixa = grupos[0].ns;
    iniciar(grupos[0].id, 'fixa', S.ordem);
  }
  function seguirPF() { const g = S.filaPF?.shift(); if (!g) return; S.listaFixa = g.ns; iniciar(g.id, 'fixa', S.ordem); }
  function dadosPF(bs) {
    const qs = []; const temas = [];
    for (const b of bs) {
      const porT = new Map();
      for (const q of b.questoes) {
        const r = getResp(b.id, q.n); const t = temaDe(q);
        const o = porT.get(t) || porT.set(t, { b, t, total: 0, f: 0, c: 0, erradas: [], ineditas: [], subs: new Map() }).get(t);
        o.total++;
        if (!r) { o.ineditas.push(q.n); continue; }
        o.f++; if (r.acertou) o.c++; else o.erradas.push(q.n);
        const s = subDe(q); if (s) { const so = o.subs.get(s) || o.subs.set(s, { f: 0, c: 0 }).get(s); so.f++; if (r.acertou) so.c++; }
        const e = errosDe(r);
        if (e) qs.push({ b, q, r, e, t: r.tentativas || 1, ainda: !r.acertou });
      }
      for (const o of porT.values()) temas.push(o);
    }
    qs.sort((x, y) => y.e - x.e || (y.ainda - x.ainda) || (y.e / y.t - x.e / x.t) || (y.r.em || '').localeCompare(x.r.em || ''));
    const MIN = 3;
    const fracos = temas.filter((o) => o.f >= MIN && pct(o.c, o.f) < 70).sort((x, y) => pct(x.c, x.f) - pct(y.c, y.f) || y.f - x.f);
    return { qs, fracos, temas, MIN };
  }
  function renderPontoFraco() {
    const v = $('#v-pontofraco');
    if (PF.banco !== '*' && !S.bancos.some((b) => b.id === PF.banco)) PF.banco = '*';
    const bs = PF.banco === '*' ? S.bancos : S.bancos.filter((b) => b.id === PF.banco);
    const multi = bs.length > 1;
    const { qs, fracos, MIN } = dadosPF(bs);
    const sel = el('select', { id: 'pf-banco' }, el('option', { value: '*', text: 'Todos os bancos', selected: PF.banco === '*' }), ...S.bancos.map((b) => el('option', { value: b.id, text: b.titulo, selected: b.id === PF.banco })));
    sel.addEventListener('change', () => { PF.banco = sel.value; PF.verQ = 25; PF.verT = 10; renderPontoFraco(); });
    const head = el('div', { class: 'stats-head' },
      el('div', {}, el('span', { class: 'eyebrow', text: 'Diagnóstico' }), el('h1', { text: 'Ponto fraco' })),
      el('label', { class: 'sel', for: 'pf-banco', style: 'display:grid;gap:4px;font-size:13px;color:var(--ink-2);min-width:240px' }, 'Banco', sel));
    const ainda = qs.filter((x) => x.ainda).length; const reinc = qs.filter((x) => x.e >= 2).length;
    const kp = (val, label, sub) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: val }), el('span', { class: 'sub', text: sub }));
    const kpis = el('div', { class: 'kpis' },
      kp(String(qs.length), 'Questões que já errou', 'pelo menos uma vez'),
      kp(String(ainda), 'Ainda erradas', 'a última resposta foi errada'),
      kp(String(reinc), 'Erradas 2+ vezes', 'erros que se repetem'),
      kp(String(fracos.length), 'Temas de baixo domínio', 'abaixo de 70% de acerto'));
    if (!qs.length && !fracos.length) {
      v.replaceChildren(head, kpis, vazio('alvo', 'Nenhum ponto fraco por enquanto', 'Conforme você responde, as questões que errar e os temas com acerto baixo aparecem aqui para treinar.',
        el('button', { class: 'btn primary', onclick: () => go('inicio'), text: 'Ir para os bancos' })));
      return;
    }
    // questões
    const lista = PF.filtro === 'ainda' ? qs.filter((x) => x.ainda) : qs;
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quais questões' },
      ...[['todas', 'Todas que errei'], ['ainda', 'Ainda erradas']].map(([k, t]) => el('button', { 'aria-pressed': String(PF.filtro === k), onclick: () => { PF.filtro = k; PF.verQ = 25; renderPontoFraco(); }, text: t })));
    seg.style.gridTemplateColumns = 'repeat(2, auto)';
    const qtds = [10, 20, 40, 0].filter((n) => !n || n < lista.length);
    if (!qtds.includes(PF.qtd)) PF.qtd = qtds.includes(20) ? 20 : 0;
    const nTreino = PF.qtd ? Math.min(PF.qtd, lista.length) : lista.length;
    const segQ = el('div', { class: 'seg', role: 'group', 'aria-label': 'Quantas treinar' },
      ...qtds.map((n) => el('button', { 'aria-pressed': String(PF.qtd === n), onclick: () => { PF.qtd = n; renderPontoFraco(); }, text: n ? String(n) : 'Todas' })));
    segQ.style.gridTemplateColumns = `repeat(${qtds.length}, auto)`;
    const cardQ = el('div', { class: 'card' },
      el('h2', { text: 'Questões que você mais errou' }),
      el('p', { class: 'hint', text: 'Ordenadas pelo número de erros. Toque numa questão para abri-la, ou treine a lista em sequência.' }),
      el('div', { class: 'pf-acoes' }, seg),
      lista.length ? el('div', { class: 'pf-acoes' },
        el('button', { class: 'btn primary', onclick: () => treinarFixa(lista.slice(0, nTreino).map((x) => ({ b: x.b, n: x.q.n }))), text: `Treinar ${nTreino === lista.length && nTreino > 1 ? 'as ' + nTreino : 'as ' + nTreino + ' mais erradas'}` }),
        qtds.length > 1 ? segQ : null) : null,
      lista.length ? el('div', { class: 'pf-list' }, lista.slice(0, PF.verQ).map((x) => el('button', { class: 'pfq', onclick: () => abrirQuestao(x.b.id, x.q.n), title: 'Abrir a questão' },
        el('span', { class: 'x num' }, `${x.e}×`, el('small', { text: `de ${x.t}` })),
        el('span', { class: 't' }, subDe(x.q) || temaDe(x.q),
          el('small', {}, bdot(x.b.id), `${multi ? curto(x.b.titulo) + ' · ' : ''}Q${x.q.n} · ${temaDe(x.q)}${x.r.conf === 'chute' && x.r.acertou ? ' · acertou no chute' : ''}`)),
        el('span', { class: 'st ' + (x.ainda ? 'ainda' : 'ok'), text: x.ainda ? 'Ainda errada' : 'Já acertou' })))) :
        el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: 'Nenhuma questão ainda errada. Você corrigiu todos os erros.' }),
      lista.length > PF.verQ ? el('button', { class: 'linkbtn pf-mais', onclick: () => { PF.verQ += 25; renderPontoFraco(); }, text: `Mostrar mais (${lista.length - PF.verQ} restantes)` }) : null);
    // temas
    const treinarTema = (o) => {
      const err = [...o.erradas].sort((a, z) => errosDe(getResp(o.b.id, z)) - errosDe(getResp(o.b.id, a)));
      treinarFixa([...err, ...shuffle([...o.ineditas])].map((n) => ({ b: o.b, n })));
    };
    const cardT = el('div', { class: 'card' },
      el('h2', { text: 'Temas de baixo domínio' }),
      el('p', { class: 'hint', text: `Acerto abaixo de 70% (mínimo de ${MIN} respondidas). Treinar traz primeiro as erradas do tema e depois as inéditas.` }),
      fracos.length ? el('div', { class: 'weak' }, fracos.slice(0, PF.verT).map((o, i) => {
        const p = pct(o.c, o.f);
        const subs = [...o.subs].filter(([, s]) => s.f >= 2 && pct(s.c, s.f) < 50).sort((a, z) => pct(a[1].c, a[1].f) - pct(z[1].c, z[1].f)).slice(0, 3);
        const n = o.erradas.length + o.ineditas.length;
        return el('div', { class: 'wrow' },
          el('span', { class: 'rank num', text: String(i + 1) }),
          el('div', { class: 'trow' }, el('span', { class: 'name' }, multi ? bdot(o.b.id) : null, (multi ? curto(o.b.titulo) + ' · ' : '') + o.t), el('span', { class: 'val num', text: `${p}%` }),
            el('div', { class: 'meter', role: 'img', 'aria-label': `${o.t}: ${p}% de acerto` }, el('div', { class: 'hit ' + lvl(p), style: `width:${p}%` })),
            el('span', { class: 'cov', text: `${o.c}/${o.f} certas · ${o.erradas.length} ainda erradas · ${o.ineditas.length} inéditas` }),
            subs.length ? el('span', { class: 'cov', text: 'Mais fraco em: ' + subs.map(([s, x]) => `${s} (${x.c}/${x.f})`).join('; ') }) : null),
          el('button', { class: 'btn sm', disabled: !n, title: n ? `${n} questões` : 'Tudo certo neste tema', onclick: () => treinarTema(o), text: 'Treinar' }));
      })) : el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: `Nenhum tema abaixo de 70%. Temas só entram aqui com pelo menos ${MIN} questões respondidas.` }),
      fracos.length > PF.verT ? el('button', { class: 'linkbtn pf-mais', onclick: () => { PF.verT += 10; renderPontoFraco(); }, text: `Mostrar mais (${fracos.length - PF.verT} restantes)` }) : null,
      fracos.length > 1 ? el('button', { class: 'btn', style: 'justify-self:start', onclick: () => {
        const it = []; for (const o of fracos) { const err = [...o.erradas].sort((a, z) => errosDe(getResp(o.b.id, z)) - errosDe(getResp(o.b.id, a))); err.forEach((n) => it.push({ b: o.b, n })); }
        if (it.length) treinarFixa(it); else toast('Os temas fracos não têm questões erradas pendentes. Use Treinar em um tema para fazer as inéditas.');
      }, text: 'Treinar as erradas de todos os temas fracos' }) : null);
    v.replaceChildren(head, kpis, el('div', { class: 'cols pf-cols' }, cardQ, cardT));
  }
