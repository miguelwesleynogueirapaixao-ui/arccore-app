  // ---------- render: estatísticas ----------
  function renderStats() {
    const sel = $('#st-banco');
    if (S.stPdf && !banco(S.stBanco)?.gerado) S.stBanco = S.gerados[0]?.id || '*';
    if (!S.stPdf && banco(S.stBanco)?.gerado) S.stBanco = '*';
    const stL = S.stPdf ? S.gerados : S.bancos;
    sel.replaceChildren(S.stPdf ? '' : el('option', { value: '*', text: 'Todos os bancos revisados', selected: S.stBanco === '*' }), ...stL.map((b) => el('option', { value: b.id, text: b.titulo, selected: b.id === S.stBanco })));
    // v65: "todos" soma só os bancos revisados; IAMSPE e Quiz de PDF (gerados na hora) ficam em opções próprias
    const bs = S.stBanco === '*' ? bancosLista() : stL.filter((b) => b.id === S.stBanco);
    $('#st-title').textContent = S.stBanco === '*' ? 'Todos os bancos revisados' : bs[0]?.titulo || 'Estatísticas';
    renderEvol(bs); renderFracos(bs); renderConfianca(bs);
    // v101: Dia / Mês / Ano (horas, questões, % acertos, % erros) no topo das Estatísticas
    { const kk = $('#kpis'); document.querySelector('#v-estatisticas .per-card')?.remove(); if (kk && !S.stPdf) kk.before(cardPeriodo()); }
    { const ev = $('#evol'); document.querySelector('#v-estatisticas .uso-card')?.remove(); if (ev && !S.stPdf) ev.before(cardUso()); }
    // v82: estatística à parte da Revisão do dia (sequência, pontos e histórico), logo depois da Evolução
    { const ev = $('#evol'); const ab = document.querySelector('#rd-stats details.rd-regras')?.open; document.querySelector('#v-estatisticas .rd-stats')?.remove(); if (ev && !S.stPdf) { const c = cartaoRevdStats(); if (ab) c.querySelector('details.rd-regras').open = true; ev.after(c); } }
    let total = 0, feitas = 0, certas = 0, primeira = 0, tent = 0;
    const porTema = new Map(); const erradas = [];
    for (const b of bs) for (const q of b.questoes) {
      total++;
      const t = (S.stBanco === '*' && S.bancos.length > 1 ? b.titulo + ' · ' : '') + temaDe(q);
      const o = porTema.get(t) || porTema.set(t, { total: 0, feitas: 0, certas: 0 }).get(t);
      o.total++;
      const r = getResp(b.id, q.n);
      if (r) { feitas++; o.feitas++; tent += r.tentativas || 1; if (r.acertou) { certas++; o.certas++; } else erradas.push({ b, q, r }); if (r.primeira) primeira++; }
    }
    const kp = (v, label, sub) => el('div', { class: 'kpi' }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: v }), el('span', { class: 'sub', text: sub }));
    $('#kpis').replaceChildren(
      kp(feitas ? pct(certas, feitas) + '%' : '–', 'Aproveitamento', `${certas} de ${feitas} respondidas`),
      kp(`${feitas}/${total}`, 'Progresso', `${pct(feitas, total)}% do banco`),
      kp(feitas ? pct(primeira, feitas) + '%' : '–', 'Acerto de primeira', 'Sem contar as refeitas'),
      kp(String(erradas.length), 'Para revisar', `${tent} tentativas no total`));
    $('#by-tema').replaceChildren(...[...porTema].map(([t, o]) => {
      const p = pct(o.certas, o.feitas);
      return el('div', { class: 'trow' },
        el('span', { class: 'name', text: t }),
        el('span', { class: 'val num', text: o.feitas ? `${p}%` : '–' }),
        el('div', { class: 'meter', role: 'img', 'aria-label': `${t}: ${p}% de acerto, ${o.feitas} de ${o.total} respondidas` },
          el('div', { class: 'hit ' + lvl(p), style: `width:${o.feitas ? p : 0}%` })),
        el('div', { class: 'meter', style: 'height:3px' }, el('div', { class: 'done', style: `width:${pct(o.feitas, o.total)}%;background:var(--ink-3)` })),
        el('span', { class: 'cov', text: `${o.certas} certas · ${o.feitas - o.certas} erradas · ${o.feitas} de ${o.total} respondidas` }));
    }));
    erradas.sort((a, b) => (b.r.em || '').localeCompare(a.r.em || ''));
    $('#errs').replaceChildren(...(erradas.length ? erradas.map(({ b, q, r }) => el('button', { class: 'err', onclick: () => abrirQuestao(b.id, q.n) },
      el('span', { class: 'num', text: `Q${q.n}` }),
      el('span', {}, subDe(q) || temaDe(q), el('small', {}, bdot(b.id), `${temaDe(q)} · marcou ${r.marcada}, gabarito ${q.gabarito}`)))) :
      [el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: feitas ? 'Nenhum erro pendente. Ótimo trabalho.' : 'Responda algumas questões para ver o que revisar.' })]));
    const dz = $('#danger'); dz.replaceChildren();
    if (S.stBanco !== '*' && feitas) {
      const btn = el('button', { class: 'btn warn', id: 'zerar', text: 'Zerar estatísticas deste banco' });
      btn.addEventListener('click', async () => {
        if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.textContent = `Confirmar: apagar ${feitas} respostas`; setTimeout(() => { btn.classList.remove('armed'); btn.textContent = 'Zerar estatísticas deste banco'; }, 5000); return; }
        const id = S.stBanco; const ks = [...S.resp.keys()].filter((k) => k.startsWith(id + '__'));
        ks.forEach((k) => S.resp.delete(k));
        if (S.db) { for (const k of ks) { try { await S.db.doc('respostas/' + k).delete(); } catch (e) { registrarErro('apagar respostas', e, false); } } } else saveLocal();
        toast('Estatísticas zeradas.'); renderAll(false);
      });
      dz.append(btn, el('span', { text: 'Apaga só as respostas deste banco. As questões continuam disponíveis.' }));
    }
  }
