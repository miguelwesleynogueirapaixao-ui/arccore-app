  // ---------- colocar em dias ----------
  // as revisões atrasadas não são apagadas: são espalhadas pelos próximos dias até nenhum dia ficar acima da média.
  // as mais frágeis (erros e intervalos curtos, que esquecem mais rápido) ficam para hoje;
  // as já consolidadas (intervalos longos) aguentam esperar mais alguns dias com pouca perda.
  function itensAtrasados() {
    const h0 = hoje(); const out = [];
    for (const b of S.bancos) for (const q of b.questoes) { const r = getResp(b.id, q.n); const s = srsDe(r); if (s && s.proxima < h0) out.push({ b, q, r, s }); }
    const risco = (x) => difDias(x.s.proxima, h0) / INTERVALOS[Math.min(x.s.etapa || 0, INTERVALOS.length - 1)];
    return out.sort((x, y) => (x.s.etapa || 0) - (y.s.etapa || 0) || risco(y) - risco(x));
  }
  function planoEmDias(N) {
    const h0 = hoje(); const itens = itensAtrasados();
    const carga = Array.from({ length: N }, () => 0);
    for (const b of S.bancos) for (const q of b.questoes) { const s = srsDe(getResp(b.id, q.n)); if (!s || s.proxima < h0) continue; const i = difDias(h0, s.proxima); if (i < N) carga[i]++; }
    const T = Math.ceil((itens.length + carga.reduce((a, c) => a + c, 0)) / N);
    const dias = []; let k = 0;
    for (let i = 0; i < N; i++) {
      const dia = addDias(h0, i); const vagas = i === N - 1 ? itens.length - k : Math.max(0, Math.min(T - carga[i], itens.length - k));
      for (const x of itens.slice(k, k + vagas)) x.nova = dia;
      k += vagas; dias.push({ dia, antes: carga[i], novas: vagas });
    }
    return { itens, dias, T };
  }
  async function aplicarEmDias(plano, parcelarMeta) {
    const regs = plano.itens.map((x) => { const reg = { ...x.r, srs: { ...x.s, proxima: x.nova }, adiada: x.nova > hoje() ? x.s.proxima : null }; S.resp.set(key(x.b.id, x.q.n), reg); return [key(x.b.id, x.q.n), reg]; });
    if (parcelarMeta) {
      const resto = atrasoMeta(); // tudo o que está pendurado hoje (atraso + parcela antiga) vira uma parcela nova
      S.cfgG.parcela = resto ? { ini: hoje(), dias: plano.dias.length, total: resto } : null;
      S.cfgG.acumuloDesde = hoje();
      await salvarCfg();
    }
    if (S.db) {
      let falhou = 0;
      for (let i = 0; i < regs.length; i += 25) await Promise.all(regs.slice(i, i + 25).map(([k, reg]) => S.db.doc('respostas/' + k).set(reg).catch(() => falhou++)));
      if (falhou) toast(`Não consegui salvar ${falhou} revisões. Tente de novo.`);
    } else saveLocal();
  }
  function colocarEmDias() {
    document.querySelector('.tour-bg')?.remove();
    const nAtr = itensAtrasados().length; const atrMeta = atrasoMeta(); const base = S.cfgG.metaDiaria || 20;
    const opcoes = [3, 5, 7];
    let N = opcoes.find((n) => planoEmDias(n).T <= Math.max(10, Math.round(base * 0.6))) || 7;
    const fechar = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') fechar(); };
    const seg = el('div', { class: 'emd-seg', role: 'radiogroup', 'aria-label': 'Espalhar em quantos dias' });
    const prev = el('div', { class: 'emd-dias' });
    const chk = atrMeta ? el('input', { type: 'checkbox', id: 'emd-meta', checked: true }) : null;
    const metaTxt = el('span');
    const desenhar = () => {
      const pl = planoEmDias(N);
      seg.replaceChildren(...opcoes.map((n) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(n === N), class: n === N ? 'on' : '', onclick: () => { N = n; desenhar(); }, text: `${n} dias` })));
      const mx = Math.max(1, ...pl.dias.map((d) => d.antes + d.novas));
      prev.replaceChildren(...(nAtr ? pl.dias.map((d, i) => el('div', { class: 'emd-d' },
        el('span', { class: 'emd-n', text: i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : fmtCurto(d.dia) }),
        el('span', { class: 'emd-bar' }, el('i', { class: 'a', style: `width:${(d.antes / mx) * 100}%` }), el('i', { class: 'b', style: `width:${(d.novas / mx) * 100}%` })),
        el('span', { class: 'emd-v num', text: `${d.antes + d.novas}` }))) : []));
      const porDia = Math.ceil(atrMeta / N);
      metaTxt.textContent = `Parcelar também as ${atrMeta} questões acumuladas da meta: em vez de ${base + atrMeta} hoje, cerca de ${base + porDia} por dia nos próximos ${N} dias.`;
    };
    const caixa = el('div', { class: 'tour emd', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'emd-t' },
      el('span', { class: 'eyebrow', text: 'Colocar em dias' }),
      el('h2', { id: 'emd-t', text: nAtr ? `${nAtr} ${nAtr === 1 ? 'revisão atrasada' : 'revisões atrasadas'}` : `${atrMeta} questões acumuladas na meta` }),
      nAtr ? el('p', { text: 'Nada é apagado. As atrasadas são espalhadas pelos próximos dias para nenhum dia ficar pesado. Os erros e as questões de intervalo curto, que se esquecem mais rápido, ficam para hoje; as já consolidadas aguentam esperar um pouco mais.' }) : null,
      el('span', { class: 'sub', text: 'Espalhar em' }), seg,
      nAtr ? el('div', {}, prev, el('div', { class: 'emd-leg' }, el('span', {}, el('i', { class: 'a' }), 'já marcadas para o dia'), el('span', {}, el('i', { class: 'b' }), 'atrasadas'))) : null,
      chk ? el('label', { class: 'emd-chk' }, chk, metaTxt) : null,
      el('div', { class: 'tnav' }, el('span', { style: 'flex:1' }),
        el('button', { class: 'btn', onclick: fechar, text: 'Cancelar' }),
        el('button', { class: 'btn primary', id: 'emd-ok', onclick: async () => {
          const pl = planoEmDias(N); const parc = !!chk?.checked || (!nAtr && !!atrMeta);
          const bt = $('#emd-ok'); bt.disabled = true; bt.textContent = 'Salvando…';
          await aplicarEmDias(pl, parc); fechar();
          const hojeN = S.bancos.reduce((a, b) => a + devidas(b).length, 0);
          toast(nAtr ? `Em dia. Hoje ficam ${hojeN} revisões; o resto foi distribuído até ${fmtCurto(pl.dias[pl.dias.length - 1].dia)}.` : `Meta parcelada em ${N} dias.`);
          renderAll(false);
        }, text: 'Aplicar plano' })));
    const bg = el('div', { class: 'tour-bg', onclick: (e) => { if (e.target === bg) fechar(); } }, caixa);
    desenhar(); document.body.append(bg); document.addEventListener('keydown', esc); $('#emd-ok').focus();
  }
