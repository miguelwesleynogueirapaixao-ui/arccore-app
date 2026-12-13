  // ---------- estudo: revisão espaçada, caderno, confiança, evolução ----------
  // depois de 120 dias a questão continua voltando a cada 120 dias (sem teto)
  const INTERVALOS = [1, 3, 7, 15, 30, 60, 120];
  const ETAPA_RETIDA = 5; // passou na revisão de 30 dias
  const CONF = [['certeza', 'Tenho certeza', 'J'], ['duvida', 'Dúvida', 'K'], ['chute', 'Chutei', 'L']];
  const CONF_NOME = { certeza: 'Certeza', duvida: 'Dúvida', chute: 'Chute' };
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hoje = () => ymd(new Date());
  const addDias = (dia, n) => { const [y, m, d] = dia.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
  const diaLocal = (iso) => (iso ? ymd(new Date(iso)) : hoje());
  const difDias = (a, b) => { const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number); return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 864e5); };
  const fmtDia = (dia) => { const n = difDias(hoje(), dia); if (n <= 0) return 'hoje'; if (n === 1) return 'amanhã'; return `em ${n} dias`; };
  const fmtCurto = (dia) => { const [, m, d] = dia.split('-'); return `${d}/${m}`; };

  // revisão espaçada: respostas antigas sem agenda entram na fila no dia seguinte ao erro
  function srsDe(r) {
    if (!r) return null;
    if ('srs' in r) {
      if (r.srs) return r.srs;
      // questões que terminaram a escada antiga (até 30 dias) voltam 60 dias depois da última revisão
      if (r.dominada) return { etapa: ETAPA_RETIDA, proxima: addDias(diaLocal(r.em), INTERVALOS[ETAPA_RETIDA]) };
      return null;
    }
    return r.acertou ? null : { etapa: 0, proxima: addDias(diaLocal(r.em), 1) };
  }
  function proximoSrs(ant, acertou, conf) {
    const prev = srsDe(ant); const devido = prev && prev.proxima <= hoje();
    if (!acertou || conf === 'chute') return { srs: { etapa: 0, proxima: addDias(hoje(), INTERVALOS[0]) }, dominada: false };
    if (prev && devido) {
      const e = Math.min(prev.etapa + 1, INTERVALOS.length - 1);
      return { srs: { etapa: e, proxima: addDias(hoje(), INTERVALOS[e]) }, dominada: e >= ETAPA_RETIDA || !!ant?.dominada };
    }
    if (prev) return { srs: prev, dominada: !!ant?.dominada };
    if (conf === 'duvida') return { srs: { etapa: 1, proxima: addDias(hoje(), INTERVALOS[1]) }, dominada: false };
    return { srs: null, dominada: !!ant?.dominada };
  }
  const devidas = (b) => b.questoes.filter((q) => { const s = srsDe(getResp(b.id, q.n)); return s && s.proxima <= hoje(); });
  // revisões que venceram em dias anteriores e não foram feitas continuam na fila (acumulam)
  const atrasadas = (b) => b.questoes.filter((q) => { const s = srsDe(getResp(b.id, q.n)); return s && s.proxima < hoje(); }).length;

  // meta acumulada: o que faltou da meta nos dias anteriores soma na meta de hoje; dias acima da meta abatem o atraso
  const ACUMULO_INICIO = '2026-11-05';
  function atrasoMeta() {
    const desde = [ACUMULO_INICIO, S.cfgG.acumuloDesde || ''].sort().pop();
    const base = S.cfgG.metaDiaria || 20; const h0 = hoje(); let deve = 0;
    for (let d = desde, i = 0; d < h0 && i < 400; d = addDias(d, 1), i++) { const x = S.dias.get(d); deve = Math.max(0, deve + (x?.meta || base) + parcelaDe(d) - (x?.feitas || 0)); }
    return deve + parcelaDe(h0);
  }
  // parcela da meta acumulada que o "Colocar em dias" espalhou pelos próximos dias
  function parcelaDe(d) {
    const p = S.cfgG.parcela; if (!p || !p.total || d < p.ini) return 0;
    const i = difDias(p.ini, d); if (i >= p.dias) return 0;
    return Math.floor(p.total / p.dias) + (i < p.total % p.dias ? 1 : 0);
  }
  const metaHoje = () => (S.cfgG.metaDiaria || 20) + atrasoMeta();
  async function salvarCfg() { if (S.db) { try { await S.db.doc('config/geral').set({ ...S.cfgG }); } catch (e) { registrarErro('salvar config', e, true); } } else { try { localStorage.setItem(LC, JSON.stringify(S.cfgG)); } catch {} } }
  async function zerarAtraso() {
    S.cfgG.acumuloDesde = hoje(); S.cfgG.parcela = null;
    if (S.db) { try { await S.db.doc('config/geral').set({ ...S.cfgG }); } catch (e) { registrarErro('salvar config', e, true); } } else { try { localStorage.setItem(LC, JSON.stringify(S.cfgG)); } catch {} }
    toast('Atraso zerado. A meta de hoje voltou ao normal.'); renderInicio();
  }
