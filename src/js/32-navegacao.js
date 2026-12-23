  // ---------- navegação ----------
  const VIEWS = ['inicio', 'busca', 'quiz', 'simulados', 'prova', 'cronograma', 'estatisticas', 'pontofraco', 'anatomia', 'classificacoes', 'iamspe', 'caderno', 'apostilas', 'pdfquiz', 'aparte'];
  // v63: as telas ficam em 5 grupos (barra principal) com sub-abas; cada grupo lembra a última tela aberta
  const GRUPOS = {
    estudar: ['quiz', 'simulados', 'aparte'],
    revisar: ['cronograma', 'pontofraco', 'caderno'],
    consultar: ['busca', 'anatomia', 'classificacoes', 'apostilas'],
    gerar: ['pdfquiz', 'iamspe'],
    desempenho: ['estatisticas', 'prova'],
  };
  const grupoDe = (v) => Object.keys(GRUPOS).find((g) => GRUPOS[g].includes(v)) || null;
  const LG = 'arccore-grupos';
  let ultimoNoGrupo = {}; try { ultimoNoGrupo = JSON.parse(localStorage.getItem(LG) || '{}') || {}; } catch {}
  function marcarGrupo(v, pdf) {
    const g = pdf ? 'gerar' : grupoDe(v);
    if (g && !pdf) { ultimoNoGrupo[g] = v; try { localStorage.setItem(LG, JSON.stringify(ultimoNoGrupo)); } catch {} }
    document.querySelectorAll('.tab.grp').forEach((x) => x.setAttribute('aria-current', x.dataset.grupo === g));
    document.querySelectorAll('.subtab').forEach((x) => { x.hidden = x.dataset.grupo !== g; x.setAttribute('aria-current', pdf ? x.dataset.go === 'pdfquiz' : x.id === 'sub-revdiaria' ? emRevDiaria() : x.dataset.go === v && !(v === 'simulados' && emRevDiaria())); });
    $('#subtabs').hidden = !g;
  }
  function abrirGrupo(g) {
    const v = GRUPOS[g].includes(ultimoNoGrupo[g]) ? ultimoNoGrupo[g] : GRUPOS[g][0];
    irAba(v);
  }
  document.querySelectorAll('.tab.grp').forEach((x) => x.addEventListener('click', () => abrirGrupo(x.dataset.grupo)));

  function go(v, push = true) {
    if (!VIEWS.includes(v)) v = 'inicio';
    if (v !== 'apostilas' && AP.leitura) alternarLeitura(false, false);
    S.view = v; document.documentElement.dataset.view = v;
    const pdf = v === 'pdfquiz' || (v === 'quiz' && !!banco(S.bancoId)?.gerado) || (v === 'estatisticas' && S.stPdf) || (v === 'apostilas' && S.apPdf);
    for (const x of VIEWS) { $('#v-' + x).hidden = x !== v; $('#tab-' + x).setAttribute('aria-current', pdf ? x === 'pdfquiz' : x === v); }
    $('#ctxbar').hidden = !pdf || v === 'pdfquiz';
    $('#navrow').hidden = v === 'inicio';
    marcarGrupo(v, pdf);
    try { (pdf ? $('#tab-pdfquiz') : v === 'busca' ? $('#sub-busca') : $('#tab-' + v))?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch {}
    if (push && location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
    if (v === 'quiz' && !S.lista.length) montarLista(false);
    renderAll(true);
    window.scrollTo({ top: 0 });
  }
  function renderAll(nav) {
    if (!S.bancos.length) return;
    if (S.view === 'inicio') renderInicio();
    if (S.view === 'quiz') { renderFiltros(); renderQuiz(); renderMapa(); }
    if (S.view === 'estatisticas') renderStats();
    if (S.view === 'simulados') renderSim();
    if (S.view === 'caderno') renderCaderno();
    if (S.view === 'prova') renderPlanoProva();
    if (S.view === 'cronograma') renderCrono();
    if (S.view === 'busca') renderBusca(nav);
    if (S.view === 'pontofraco') renderPontoFraco();
    if (S.view === 'anatomia') renderAnatomia();
    if (S.view === 'classificacoes') renderClassif();
    if (S.view === 'iamspe') renderIam();
    if (S.view === 'aparte') renderAparte();
    if (S.view === 'apostilas' && nav) renderApostilas(); // dados de respostas não mudam o leitor
    if (S.view === 'pdfquiz' && nav) renderPdfQuiz();
    estadoCorpo(); atualizarEmDiaBtn(); atualizarChama(); atualizarDiaBtn(); atualizarCronoBadge(); atualizarRevdBadge();
  }

  // abas: sair do contexto do Quiz de PDF ao tocar numa aba principal
  function irAba(v, push = true) {
    if (v === 'quiz' && banco(S.bancoId)?.gerado) { S.bancoId = S.bancoMain || S.bancos[0]?.id; S.lista = []; }
    if (v === 'estatisticas' && S.stPdf) { S.stPdf = false; S.stBanco = '*'; }
    if (v === 'apostilas' && S.apPdf) { S.apPdf = false; S.apBanco = null; }
    // v79: tocar em Simulados durante a revisão do dia guarda a revisão (continua depois) e mostra a lista de simulados
    if (v === 'simulados' && emRevDiaria()) { if (SIM.atual) salvarSim(SIM.atual); SIM.atual = null; SIM.modo = 'montar'; }
    go(v, push);
  }
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => irAba(b.dataset.go)));
  $('#sub-revdiaria')?.addEventListener('click', () => { if (!S.bancos.length) return; abrirRevDiaria(); });
  $('.brand').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); irAba('inicio'); } });
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (/^revisao/.test(h)) abrirRevisaoLink(h); else if (/^resumo/.test(h)) { RZ.aba = 'resumo'; go('pdfquiz', false); abrirResumoLink(h); } else irAba(h, false); });
  $('#f-banco').addEventListener('change', (e) => { S.bancoId = e.target.value; S.lista = []; montarLista(false); savePrefs(); renderAll(); });
  $('#f-escopo').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.v; if (!v) return; S.escopo = v; montarLista(false); savePrefs(); renderAll(); });
  $('#f-ordem').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.v; if (!v) return; S.ordem = v; montarLista(false); savePrefs(); renderAll(); });
  $('#t-all').addEventListener('click', () => { S.temasOff[S.bancoId] = new Set(); montarLista(true); renderAll(); });
  $('#st-banco').addEventListener('change', (e) => { S.stBanco = e.target.value; renderStats(); });

  document.addEventListener('keydown', (e) => {
    const resolvendo = S.view === 'quiz' || (S.view === 'simulados' && SIM.modo === 'prova');
    if (resolvendo && !e.metaKey && !e.ctrlKey && !e.altKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      if (e.key === 'f' || e.key === 'F') { alternarFoco(); e.preventDefault(); return; }
      if ((e.key === 'h' || e.key === 'H') && !e.shiftKey) { HL.alternar(); e.preventDefault(); return; }
      if (e.key === 'Escape' && S.foco) { alternarFoco(); e.preventDefault(); return; }
    }
    if (S.view === 'simulados') return simKey(e);
    if (S.view !== 'quiz' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    const b = banco(); const n = S.lista[S.idx]; if (!b || n == null || S.concluida) return;
    const r = getResp(b.id, n); const revelada = !!r && !S.refazer;
    const k = e.key.toUpperCase();
    const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'E' };
    const L = LETRAS.includes(k) ? k : map[k];
    const O = L && letraOriginal(L);
    if (L && !revelada && !O) { e.preventDefault(); }
    else if (L && !revelada && e.shiftKey && LETRAS.includes(k)) { cortarQuiz(O); e.preventDefault(); }
    else if (L && !revelada) { cortesQ().delete(O); S.marcada = O; renderQuiz(); e.preventDefault(); }
    else if ((e.key === 'Enter' || k === 'J') && !revelada && S.marcada) { confirmar('certeza'); e.preventDefault(); }
    else if (k === 'K' && !revelada && S.marcada) { confirmar('duvida'); e.preventDefault(); }
    else if (k === 'L' && !revelada && S.marcada) { confirmar('chute'); e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === 'ArrowRight') && revelada) { if (S.idx >= S.lista.length - 1) concluirSessao(); else irPara(S.idx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowRight' && !revelada && !S.marcada) { irPara(S.idx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { irPara(S.idx - 1); e.preventDefault(); }
  });
