  // ---------- v93: imagem da questão (banco Cirurgia ilustrada e qualquer banco com o campo "imagem") ----------
  // q.imagem = { arquivo: 'bancos/img/<banco>/<n>.jpg', credito: 'Imagem: ... Licença ...', tipo: 'clinica' | 'esquema' }
  // A imagem é buscada com fetch (e não direto no <img src>) para passar pelo mesmo caminho dos bancos:
  // no artifact é um arquivo publicado; no site, o adaptador manda para a /api/banco, que confere o login.
  const IMG_CACHE = new Map(); // arquivo -> Promise<objectURL>
  function urlImagem(arquivo) {
    if (!IMG_CACHE.has(arquivo)) {
      const p = fetch(arquivo).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then((b) => URL.createObjectURL(b));
      p.catch(() => IMG_CACHE.delete(arquivo)); // falhou: deixa tentar de novo na próxima vez
      IMG_CACHE.set(arquivo, p);
    }
    return IMG_CACHE.get(arquivo);
  }
  function figuraQ(q) {
    const im = q && q.imagem;
    if (!im || !im.arquivo) return null;
    const desc = im.tipo === 'esquema' ? 'Esquema da questão' : 'Imagem da questão';
    const img = el('img', { alt: desc, decoding: 'async' });
    const caixa = el('button', { type: 'button', class: 'qfig-img carregando', 'aria-label': desc + ': toque para ampliar', onclick: () => ampliarImagem(img.src, im.credito, desc) }, img);
    const fig = el('figure', { class: 'qfig' + (im.tipo === 'esquema' ? ' esquema' : '') }, caixa,
      im.credito ? el('figcaption', { text: im.credito }) : null);
    urlImagem(im.arquivo).then((u) => { img.src = u; caixa.classList.remove('carregando'); })
      .catch((e) => { registrarErro('carregar imagem ' + im.arquivo, e, false); caixa.classList.remove('carregando'); caixa.disabled = true;
        caixa.replaceChildren(el('span', { class: 'qfig-erro', text: 'A imagem não carregou. Confira a internet e abra a questão de novo.' })); });
    return fig;
  }
  function ampliarImagem(src, credito, desc) {
    if (!src) return;
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', esc, true); };
    // enquanto a imagem está aberta, as teclas não respondem a questão por baixo; Esc fecha
    const esc = (e) => { e.stopImmediatePropagation(); if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fechar(); } };
    const ov = el('div', { class: 'qfig-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': desc, onclick: fechar },
      el('img', { src, alt: desc }),
      el('div', { class: 'qfig-ov-rod' }, credito ? el('span', { text: credito }) : null, el('button', { type: 'button', class: 'btn', text: 'Fechar' })));
    document.addEventListener('keydown', esc, true);
    document.body.append(ov);
  }
