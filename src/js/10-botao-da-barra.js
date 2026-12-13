  // ---------- botão da barra: colocar em dias e abrir direto as revisões ----------
  // um toque: se as revisões de hoje passam do limite do dia, espalha as atrasadas (mesmo plano do "Colocar em dias",
  // erros ficam para hoje) e já abre a sessão de revisão; com vários bancos, a sessão segue de um banco para o outro.
  const curto = (t) => t.replace(/^Cirurgia (d[aeo] )?/, '');
  const filaRevisao = () => S.bancos.filter((b) => !b.gerado).map((b) => ({ b, n: devidas(b).length, a: atrasadas(b) })).filter((x) => x.n).sort((x, y) => y.a - x.a || y.n - x.n);
  function proxEmDia(b) {
    if (!S.filaEmDia || S.escopo !== 'revisao') return null;
    return filaRevisao().find((x) => x.b.id !== b.id && S.filaEmDia.includes(x.b.id)) || null;
  }
  function seguirEmDia(b) { const x = proxEmDia(b); if (x) iniciar(x.b.id, 'revisao', 'aleatorio', S.filaEmDia); }
  function atualizarEmDiaBtn() {
    const bt = $('#emdia-btn'); if (!bt || !S.bancos.length) return;
    const fila = filaRevisao(); const n = fila.reduce((a, x) => a + x.n, 0); const atr = fila.reduce((a, x) => a + x.a, 0);
    const nb = bt.querySelector('.emdia-n'); nb.hidden = !n; nb.textContent = n > 999 ? '999+' : String(n);
    bt.classList.toggle('atraso', atr > 0); bt.classList.toggle('ok', !n);
    const txt = !n ? 'Tudo em dia: nenhuma revisão pendente' : `Colocar em dias: ${n} ${n === 1 ? 'revisão' : 'revisões'} para hoje${atr ? `, ${atr} de dias anteriores` : ''}. Toque para começar.`;
    bt.title = txt; bt.setAttribute('aria-label', txt);
  }
  let emDiaOcupado = false;
  async function emDiaRapido() {
    if (emDiaOcupado || !S.bancos.length) return;
    document.querySelector('.tour-bg')?.remove();
    if (AP.leitura) alternarLeitura(false, false);
    const base = S.cfgG.metaDiaria || 20; const limite = Math.max(10, Math.round(base * 0.6));
    const nAtr = itensAtrasados().length;
    const totalHoje = () => filaRevisao().reduce((a, x) => a + x.n, 0);
    let msg = '';
    if (nAtr && totalHoje() > limite) {
      emDiaOcupado = true; $('#emdia-btn').disabled = true;
      try {
        const N = [3, 5, 7].find((n) => planoEmDias(n).T <= limite) || 7;
        const pl = planoEmDias(N);
        await aplicarEmDias(pl, !!atrasoMeta());
        msg = `Em dia: ${nAtr} atrasadas espalhadas até ${fmtCurto(pl.dias[pl.dias.length - 1].dia)}. `;
      } finally { emDiaOcupado = false; $('#emdia-btn').disabled = false; }
    }
    const fila = filaRevisao();
    if (!fila.length) { toast('Tudo em dia: nenhuma revisão pendente hoje.'); atualizarEmDiaBtn(); return; }
    const n = fila.reduce((a, x) => a + x.n, 0);
    iniciar(fila[0].b.id, 'revisao', 'aleatorio', fila.map((x) => x.b.id));
    toast(msg + `${n} ${n === 1 ? 'revisão' : 'revisões'} para hoje${fila.length > 1 ? `, começando por ${curto(fila[0].b.titulo)}` : ''}.`);
  }
  document.addEventListener('click', (e) => { if (e.target.closest?.('#emdia-btn')) emDiaRapido(); });

  // dias de estudo (evolução, meta, sequência)