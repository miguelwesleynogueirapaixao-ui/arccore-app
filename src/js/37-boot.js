  // ---------- boot ----------
  (async () => {
    try { await loadBancos(); }
    catch { $('#banks').replaceChildren(el('div', { class: 'bank' }, el('p', { text: 'Não consegui carregar os bancos de questões. Recarregue a página.' }))); return; }
    const h0 = (location.hash || '#inicio').slice(1);
    if (/^revisao/.test(h0)) { go('cronograma', false); abrirRevisaoLink(h0); }
    else if (/^resumo/.test(h0)) { RZ.aba = 'resumo'; go('pdfquiz', false); abrirResumoLink(h0); }
    else go(h0, false);
    connectDb(); carregarDetalhes(); prepararCaps(); prepararSample();
    let visto = '1'; try { visto = localStorage.getItem(LT); } catch {}
    if (!visto) setTimeout(() => abrirTour(0), 500);
  })();
})();