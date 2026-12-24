  // ---------- v62: ganchos para os testes automáticos (ferramentas/testes) ----------
  // Só faz algo quando a página de teste define window.__ARCCORE_TESTE__ antes de carregar o app. No uso normal não existe.
  if (typeof window.__ARCCORE_TESTE__ === 'function') {
    window.__ARCCORE_TESTE__({
      S, ERROS, INTERVALOS, ETAPA_RETIDA, hoje, addDias, difDias, diaLocal, key, getResp,
      srsDe, proximoSrs, gravar, atrasoMeta, parcelaDe, metaHoje,
      valorResp, estimar, revsDe, proxRev, proximoTema, cronoHoje, intercalar, registrarErro, RP, abrirQuestao,
      SIM, itensSimDia, simDiaId, abrirSimDia, itensRevDiaria, abrirRevDiaria, revdId, revdMetaDC, revdHistorico, revdResumo, renderStats, resumoPeriodo, PER, REVD_PTS, REVD_MARCOS, entregarSim: () => entregar(false), bancosLista, provasLista, fazerProva, IAM, IAM_MODELOS, iamOpcoesModelo, renderPlanoProva, go, renderInicio, renderAll, AP,
    });
  }
