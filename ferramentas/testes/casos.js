// Casos de teste da lógica que decide o estudo. Rodam dentro da página do app, com o relógio fixo em
// 13/12/2026 15:00 (America/Fortaleza). T = funções internas do app expostas por js/36-ganchos-teste.js.
// Cada caso diz em português o que o app deve fazer; se falhar, a mensagem mostra o esperado e o obtido.
window.__casos = async (T) => {
  const res = [];
  const igual = (obtido, esperado, msg = '') => {
    const a = JSON.stringify(obtido), b = JSON.stringify(esperado);
    if (a !== b) throw new Error(`${msg} esperado ${b}, obtido ${a}`);
  };
  const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
  const t = async (nome, fn) => { try { await fn(); res.push({ nome, ok: true }); } catch (e) { res.push({ nome, ok: false, erro: e.message }); } };
  const H = '2026-12-13';

  // ---------- revisão espaçada ----------
  await t('Hoje é 13/12/2026 no relógio do teste', () => igual(T.hoje(), H));
  await t('Acerto com certeza numa questão nova não agenda revisão', () => igual(T.proximoSrs(undefined, true, 'certeza'), { srs: null, dominada: false }));
  await t('Erro agenda revisão para amanhã', () => igual(T.proximoSrs(undefined, false, 'certeza').srs, { etapa: 0, proxima: '2026-12-14' }));
  await t('Acerto no chute volta ao início, como um erro', () => igual(T.proximoSrs(undefined, true, 'chute').srs, { etapa: 0, proxima: '2026-12-14' }));
  await t('Acerto com dúvida agenda revisão em 3 dias', () => igual(T.proximoSrs(undefined, true, 'duvida').srs, { etapa: 1, proxima: '2026-12-16' }));
  await t('Revisão vencida e acertada sobe um degrau (7 → 15 dias)', () => igual(T.proximoSrs({ srs: { etapa: 2, proxima: H } }, true, 'certeza').srs, { etapa: 3, proxima: '2026-12-28' }));
  await t('Acertar antes do vencimento não mexe na agenda', () => igual(T.proximoSrs({ srs: { etapa: 2, proxima: '2026-12-20' } }, true, 'certeza').srs, { etapa: 2, proxima: '2026-12-20' }));
  await t('Errar uma revisão avançada volta ao início', () => igual(T.proximoSrs({ srs: { etapa: 4, proxima: H } }, false, 'certeza').srs, { etapa: 0, proxima: '2026-12-14' }));
  await t('Passar na revisão de 30 dias marca a questão como dominada (próxima em 60)', () => {
    const r = T.proximoSrs({ srs: { etapa: 4, proxima: H } }, true, 'certeza');
    igual(r, { srs: { etapa: 5, proxima: '2027-02-11' }, dominada: true });
  });
  await t('Depois do último degrau a revisão repete a cada 120 dias', () => igual(T.proximoSrs({ srs: { etapa: 6, proxima: H } }, true, 'certeza').srs, { etapa: 6, proxima: '2027-04-12' }));
  await t('Resposta antiga errada, sem agenda, vence no dia seguinte ao erro', () => igual(T.srsDe({ acertou: false, em: '2026-12-10T15:00:00Z' }), { etapa: 0, proxima: '2026-12-11' }));
  await t('Resposta antiga certa, sem agenda, não entra na revisão', () => igual(T.srsDe({ acertou: true, em: '2026-12-10T15:00:00Z' }), null));
  await t('Dominada antiga volta 60 dias depois da última resposta', () => igual(T.srsDe({ srs: null, dominada: true, em: '2026-12-01T15:00:00Z' }), { etapa: 5, proxima: '2027-01-30' }));

  // ---------- refazer no mesmo dia ----------
  const b = T.S.bancos[0]; const q = b.questoes[0];
  const errada = ['A', 'B', 'C', 'D', 'E'].find((L) => L !== q.gabarito && q.alternativas[L]);
  T.S.resp.clear(); T.S.dias.clear();
  await t('Errar grava o erro e agenda revisão para amanhã', async () => {
    await T.gravar(q, errada, b.id, 'certeza');
    const r = T.getResp(b.id, q.n);
    igual([r.acertou, r.marcada, r.tentativas, r.srs], [false, errada, 1, { etapa: 0, proxima: '2026-12-14' }]);
  });
  await t('Acertar a mesma questão no mesmo dia não apaga o erro', async () => {
    await T.gravar(q, q.gabarito, b.id, 'certeza');
    const r = T.getResp(b.id, q.n);
    igual([r.acertou, r.tentativas, r.acertos, r.refeita?.acertou, r.srs?.proxima], [false, 2, 1, true, '2026-12-14']);
  });
  await t('A refação não conta duas vezes na meta do dia', () => igual(T.S.dias.get(H)?.feitas, 1));

  // ---------- meta acumulada ----------
  const cfg0 = { ...T.S.cfgG };
  await t('O que faltou nos dias anteriores soma na meta de hoje; dia acima da meta abate', () => {
    T.S.dias.clear();
    Object.assign(T.S.cfgG, { metaDiaria: 20, acumuloDesde: '2026-12-10', parcela: null });
    T.S.dias.set('2026-12-10', { feitas: 10 }); T.S.dias.set('2026-12-11', { feitas: 30 }); T.S.dias.set('2026-12-12', { feitas: 0 });
    // 10/12 faltaram 10; 11/12 fez 10 a mais e zerou; 12/12 faltaram 20 → atraso 20, meta de hoje 40
    igual([T.atrasoMeta(), T.metaHoje()], [20, 40]);
  });
  await t('O atraso nunca fica negativo', () => {
    T.S.dias.clear(); T.S.dias.set('2026-12-10', { feitas: 100 }); T.S.dias.set('2026-12-11', { feitas: 20 }); T.S.dias.set('2026-12-12', { feitas: 20 });
    igual(T.atrasoMeta(), 0);
  });
  await t('"Colocar em dias" espalha 10 questões em 3 dias como 4, 3 e 3', () => {
    T.S.cfgG.parcela = { total: 10, dias: 3, ini: H };
    igual(['2026-12-12', H, '2026-12-14', '2026-12-15', '2026-12-16'].map(T.parcelaDe), [0, 4, 3, 3, 0]);
  });
  await t('A parcela de hoje entra na meta de hoje', () => igual(T.metaHoje(), 24));
  for (const k of Object.keys(T.S.cfgG)) delete T.S.cfgG[k];
  Object.assign(T.S.cfgG, cfg0); T.S.dias.clear();

  // ---------- previsão de nota ----------
  await t('Valor de cada resposta: erro 0, chute 0,35, dúvida 0,75, certeza 1', () => igual(
    [T.valorResp(undefined), T.valorResp({ acertou: false }), T.valorResp({ acertou: true, conf: 'chute' }), T.valorResp({ acertou: true, conf: 'duvida' }), T.valorResp({ acertou: true, conf: 'certeza' })],
    [null, 0, 0.35, 0.75, 1]));
  await t('Acerto com revisão vencida perde 20% (esquecimento)', () => igual(T.valorResp({ acertou: true, conf: 'certeza', srs: { etapa: 2, proxima: '2026-12-01' } }), 0.8));
  await t('Sem nenhuma resposta, a nota prevista fica em 60% com faixa ao redor', () => {
    T.S.resp.clear();
    const e = T.estimar({ bancos: [b.id] });
    ok(Math.abs(e.nota - 0.6) < 1e-9, 'nota ' + e.nota); ok(e.lo < e.nota && e.nota < e.hi, 'faixa'); igual(e.cobertura, 0);
  });
  await t('Banco todo certo com certeza dá nota acima de 97% e cobertura 100%', () => {
    for (const x of b.questoes) T.S.resp.set(T.key(b.id, x.n), { banco: b.id, n: x.n, acertou: true, conf: 'certeza', em: '2026-12-12T15:00:00Z' });
    const e = T.estimar({ bancos: [b.id] });
    ok(e.nota > 0.97 && e.nota <= 1, 'nota ' + e.nota); igual(e.cobertura, 1);
  });
  await t('Banco todo errado dá nota abaixo de 5%', () => {
    for (const x of b.questoes) T.S.resp.set(T.key(b.id, x.n), { banco: b.id, n: x.n, acertou: false, em: '2026-12-12T15:00:00Z' });
    const e = T.estimar({ bancos: [b.id] });
    ok(e.nota < 0.05 && e.lo >= 0, 'nota ' + e.nota);
  });
  T.S.resp.clear();

  // ---------- cronograma ----------
  const I = [1, 7, 30];
  await t('Revisões de um tema estudado em 01/12 vencem em 02/12, 08/12 e 31/12', () => igual(T.revsDe({ dia: '2026-12-01', revs: [] }, I).map((r) => r.vence), ['2026-12-02', '2026-12-08', '2026-12-31']));
  await t('Revisão feita com atraso empurra as seguintes a partir do dia em que foi feita', () => igual(T.revsDe({ dia: '2026-12-01', revs: ['2026-12-05'] }, I).map((r) => r.vence), ['2026-12-02', '2026-12-11', '2027-01-03']));
  await t('Adiar uma revisão move ela e as seguintes', () => igual(T.revsDe({ dia: '2026-12-01', revs: [], adia: { k: 0, dia: '2026-12-04' } }, I).map((r) => r.vence), ['2026-12-04', '2026-12-10', '2027-01-02']));
  await t('Próximo tema novo vem 2 dias depois do último estudado', () => igual(T.proximoTema({ cadencia: 2, temas: [{ dia: '2026-12-10' }, { dia: '2026-12-05' }, { dia: null }] }), '2026-12-12'));
  await t('Sem tema estudado, o primeiro tema é para hoje', () => igual(T.proximoTema({ cadencia: 2, temas: [{ dia: null }] }), H));
  await t('Painel do cronograma: 2 revisões hoje (1 atrasada) e tema novo amanhã', () => {
    const c = { intervalos: I, cadencia: 2, temas: [{ id: 'a', nome: 'A', dia: '2026-12-11', revs: [] }, { id: 'b', nome: 'B', dia: '2026-12-12', revs: [] }, { id: 'c', nome: 'C', dia: null, revs: [] }] };
    const h = T.cronoHoje(c);
    igual([h.revs.map((x) => x.t.id), h.atrasadas, h.novo, h.novoDevido], [['a', 'b'], 1, '2026-12-14', false]);
  });

  // ---------- ordem mista ----------
  for (const bb of T.S.bancos.filter((x) => !x.gerado).slice(0, 8)) {
    await t(`Ordem mista de "${bb.titulo}" usa todas as questões, sempre na mesma ordem, e espalha os temas`, () => {
      const ns = bb.questoes.map((x) => x.n);
      const r1 = T.intercalar(bb, ns), r2 = T.intercalar(bb, ns);
      igual(r1, r2, 'ordem mudou entre duas chamadas:');
      igual([...r1].sort((a, z) => a - z), [...ns].sort((a, z) => a - z), 'não é a mesma lista:');
      const temas = new Set(bb.questoes.map((x) => x.tema.split(' — ')[0].trim()));
      const vistos = new Set(r1.slice(0, Math.ceil(r1.length * 0.6)).map((n) => bb.porN.get(n).tema.split(' — ')[0].trim()));
      ok(vistos.size === temas.size, `só ${vistos.size} de ${temas.size} temas nos primeiros 60%`);
    });
  }


  // ---------- v69: simulado do dia ----------
  const bRev = T.bancosLista();
  const bDia = bRev.filter((bb) => !bb.prova); // v97: provas na íntegra ficam fora do simulado do dia
  await t('Simulado do dia tem 5 questões de cada banco revisado, sem repetir', () => {
    const it = T.itensSimDia(H);
    igual(it.length, bDia.length * 5, 'total:');
    ok(it.every((x) => !T.provasLista().some((p) => p.id === x.b)), 'entrou questão de prova na íntegra');
    for (const bb of bDia) igual(it.filter((x) => x.b === bb.id).length, 5, bb.id + ':');
    igual(new Set(it.map((x) => x.b + '#' + x.n)).size, it.length, 'repetidas:');
    ok(it.every((x) => x.b !== 'iamspe' && !T.S.gerados.some((g) => g.id === x.b)), 'entrou Engenharia Reversa ou Quiz de PDF');
    ok(it.every((x) => bRev.find((bb) => bb.id === x.b).porN.get(x.n)), 'questão inexistente');
  });
  await t('Simulado do dia é o mesmo o dia todo e muda no dia seguinte', () => {
    igual(T.itensSimDia(H), T.itensSimDia(H));
    ok(JSON.stringify(T.itensSimDia(H)) !== JSON.stringify(T.itensSimDia('2026-12-14')), 'igual ao de amanhã');
  });
  await t('Abrir o simulado do dia cria um só, e reabrir continua o mesmo', async () => {
    T.SIM.lista.delete(T.simDiaId(H)); T.SIM.atual = null;
    T.abrirSimDia('real');
    const s = T.SIM.atual;
    igual([s.id, s.doDia, s.estilo, s.limiteSeg, s.itens], [T.simDiaId(H), true, 'real', bDia.length * 5 * 120, T.itensSimDia(H)]);
    const alt = document.querySelector('#v-simulados .alts .alt'); alt.click(); const L0 = T.SIM.atual.marcadas[0];
    ok(L0, 'não marcou a alternativa');
    [...document.querySelectorAll('#v-simulados .examhead button')].find((x) => x.textContent === 'Pausar').click();
    await new Promise((r) => setTimeout(r, 50));
    T.go('inicio'); T.renderInicio();
    const btn = document.querySelector('#sd-abrir-ini');
    ok(btn && btn.textContent === 'Continuar', 'botão na tela inicial: ' + btn?.textContent);
    ok(/1 de \d+ respondidas/.test(btn.closest('.sd-ini').textContent), 'faixa: ' + btn.closest('.sd-ini').textContent);
    T.abrirSimDia('real');
    igual([T.SIM.atual.id, T.SIM.atual.marcadas[0], [...T.SIM.lista.keys()].filter((k) => k.startsWith('sim-dia-')).length], [T.simDiaId(H), L0, 1]);
    ok(document.querySelector('#v-simulados .examhead'), 'não abriu a prova');
    T.SIM.atual = null; T.SIM.modo = 'montar'; T.SIM.lista.delete(T.simDiaId(H)); T.go('inicio');
  });


  // ---------- v97: provas na íntegra na aba Prova ----------
  await t('Aba Prova mostra a IAMSPE 2026 e "Fazer a prova" abre as 60 questões na ordem, com 2 min por questão', async () => {
    const pv = T.provasLista().find((b) => b.id === 'prova-iamspe-2026');
    ok(pv && pv.total === 60, 'banco da prova não carregou');
    T.go('prova'); T.renderPlanoProva();
    const card = document.querySelector('#pv-provas [data-prova="prova-iamspe-2026"]');
    ok(card && /IAMSPE 2026/.test(card.textContent) && /60 questões/.test(card.textContent), 'cartão: ' + card?.textContent);
    ok(/ressalva/.test(card.textContent), 'sem aviso das ressalvas');
    [...card.querySelectorAll('button')].find((x) => /modo padrão/.test(x.textContent)).click();
    const s = T.SIM.atual;
    igual([s.provaId, s.estilo, s.total, s.limiteSeg, s.itens.map((x) => x.n).join(',')], ['prova-iamspe-2026', 'real', 60, 7200, Array.from({ length: 60 }, (_, i) => i + 1).join(',')]);
    T.SIM.atual.marcadas[0] = 'D'; T.SIM.lista.set(s.id, JSON.parse(JSON.stringify(T.SIM.atual)));
    T.SIM.atual = null; T.SIM.modo = 'montar'; T.go('prova'); T.renderPlanoProva();
    const c2 = document.querySelector('#pv-provas [data-prova="prova-iamspe-2026"]');
    ok(/Em andamento: 1 de 60/.test(c2.textContent), 'status: ' + c2.textContent);
    ok([...c2.querySelectorAll('button')].some((x) => x.textContent === 'Continuar a prova'), 'sem botão Continuar');
    T.SIM.lista.delete(s.id); T.go('inicio');
  });
  await t('Questão com ressalva mostra o quadro "Ressalva sobre o gabarito"', async () => {
    const pv = T.provasLista().find((b) => b.id === 'prova-iamspe-2026'); const q = pv.porN.get(3);
    ok(q.ressalva && /peso/.test(q.ressalva), 'questão 3 sem ressalva');
    ok(pv.questoes.filter((x) => x.ressalva).length === 9, 'esperava 9 ressalvas');
    const p25 = T.provasLista().find((b) => b.id === 'prova-iamspe-2025');
    ok(p25 && p25.total === 60 && p25.questoes.filter((x) => x.ressalva).length === 19, 'IAMSPE 2025: ' + p25?.total);
  });

  // ---------- v79: revisão do dia (20 questões; dúvidas e chutes sobem aos poucos até 50%) ----------
  {
    const limparRevd = () => { for (const k of [...T.SIM.lista.keys()]) if (k.startsWith('sim-revd-')) T.SIM.lista.delete(k); };
    const dcs = [];
    for (const bb of bRev) for (const x of bb.questoes.slice(0, 6)) dcs.push([bb, x]);
    await t('Revisão do dia sem dúvidas/chutes: 20 questões, sem repetir, cada uma de um tema diferente', () => {
      T.S.resp.clear(); limparRevd();
      const { itens, dc } = T.itensRevDiaria(H);
      igual([itens.length, dc], [20, 0]);
      igual(new Set(itens.map((x) => x.b + '#' + x.n)).size, 20, 'repetidas:');
      ok(itens.every((x) => bRev.some((bb) => bb.id === x.b)), 'entrou banco que não é revisado');
      const temas = new Set(itens.map((x) => x.b + '|' + bRev.find((bb) => bb.id === x.b).porN.get(x.n).tema));
      igual(temas.size, 20, 'temas distintos:');
      igual(T.itensRevDiaria(H), T.itensRevDiaria(H), 'mudou no mesmo dia:');
    });
    await t('Dúvidas e chutes começam com 2 de 20 e sobem 1 por revisão entregue, até 10 (50%)', () => {
      T.S.resp.clear(); limparRevd();
      dcs.forEach(([bb, x], i) => T.S.resp.set(T.key(bb.id, x.n), { banco: bb.id, n: x.n, acertou: i % 2 === 0, conf: i % 3 ? 'duvida' : 'chute', em: '2026-12-1' + (i % 3) + 'T15:00:00Z' }));
      const conta = () => { const r = T.itensRevDiaria(H); ok(r.itens.length === 20, 'total ' + r.itens.length); return r.itens.filter((x) => x.dc).length; };
      igual(conta(), 2, 'primeiro dia:');
      for (let d = 1; d <= 3; d++) T.SIM.lista.set('sim-revd-2026-12-0' + d, { id: 'sim-revd-2026-12-0' + d, revDiaria: true, status: 'entregue', dia: '2026-12-0' + d });
      igual(conta(), 5, 'depois de 3 entregues:');
      T.SIM.lista.set('sim-revd-2026-11-30', { id: 'sim-revd-2026-11-30', revDiaria: true, status: 'andamento', dia: '2026-11-30' });
      igual(conta(), 5, 'revisão não entregue não conta:');
      for (let d = 10; d <= 29; d++) T.SIM.lista.set('sim-revd-2026-11-' + d, { id: 'sim-revd-2026-11-' + d, revDiaria: true, status: 'entregue', dia: '2026-11-' + d });
      igual(conta(), 10, 'teto de 50%:');
      const r = T.itensRevDiaria(H);
      ok(r.itens.filter((x) => x.dc).every((x) => ['duvida', 'chute'].includes(T.getResp(x.b, x.n)?.conf)), 'entrou questão que não foi dúvida/chute');
      ok(r.itens.filter((x) => x.dc).every((x) => T.getResp(x.b, x.n).conf === 'chute'), 'chutes deveriam vir antes das dúvidas');
    });
    await t('Revisão do dia: poucas dúvidas/chutes entram todas e o resto completa as 20', () => {
      T.S.resp.clear(); limparRevd();
      for (let d = 10; d <= 29; d++) T.SIM.lista.set('sim-revd-2026-11-' + d, { id: 'sim-revd-2026-11-' + d, revDiaria: true, status: 'entregue', dia: '2026-11-' + d });
      dcs.slice(0, 3).forEach(([bb, x]) => T.S.resp.set(T.key(bb.id, x.n), { banco: bb.id, n: x.n, acertou: true, conf: 'duvida', em: '2026-12-10T15:00:00Z' }));
      const r = T.itensRevDiaria(H);
      igual([r.itens.length, r.dc], [20, 3]);
    });
    await t('Subtópico Revisão do dia abre sozinho as 20 questões em modo tutor e fica aceso', async () => {
      T.S.resp.clear(); limparRevd(); T.SIM.atual = null; T.go('quiz');
      document.querySelector('#sub-revdiaria').click();
      const s = T.SIM.atual;
      igual([s.id, s.revDiaria, s.estilo, s.limiteSeg, s.itens.length], [T.revdId(H), true, 'estudo', 0, 20]);
      igual([T.S.view, document.querySelector('#sub-revdiaria').getAttribute('aria-current'), document.querySelector('#tab-simulados').getAttribute('aria-current')], ['simulados', 'true', 'false']);
      ok(!document.querySelector('#sub-revdiaria').hidden, 'subtópico escondido');
      ok(document.querySelector('#v-simulados .examhead'), 'não abriu as questões');
      document.querySelector('#v-simulados .alts .alt').click();
      await new Promise((r) => setTimeout(r, 30));
      ok(!T.SIM.atual.reveladas.includes(0) && !document.querySelector('#v-simulados .alts .alt.right'), 'a resposta apareceu no clique, antes da certeza');
      ok(document.querySelector('#rd-conf-certeza') && document.querySelector('#rd-conf-duvida') && document.querySelector('#rd-conf-chute'), 'sem botões Certeza/Dúvida/Chute');
      document.querySelector('#rd-conf-duvida').click();
      ok(T.SIM.atual.reveladas.includes(0) && document.querySelector('#v-simulados .alts .alt.right'), 'depois da certeza o gabarito não apareceu');
      igual(T.SIM.atual.confs[0], 'duvida');
      ok(/Sua certeza: Dúvida/.test(document.querySelector('#v-simulados .rd-conf-feita')?.textContent || ''), 'não mostra a certeza escolhida');
      ok(/modo tutor/i.test(document.querySelector('#v-simulados .examhead').textContent), 'cabeçalho não diz modo tutor');
      document.querySelector('#tab-simulados').click();
      igual([T.SIM.modo, T.SIM.atual, document.querySelector('#tab-simulados').getAttribute('aria-current'), document.querySelector('#sub-revdiaria').getAttribute('aria-current')], ['montar', null, 'true', 'false']);
      document.querySelector('#sub-revdiaria').click();
      igual([T.SIM.atual.id, Object.keys(T.SIM.atual.marcadas).length, [...T.SIM.lista.keys()].filter((k) => k.startsWith('sim-revd-')).length], [T.revdId(H), 1, 1]);
      // revisão salva de outro jeito (modo padrão) reabre no modo tutor
      const salva = T.SIM.lista.get(T.revdId(H)); T.SIM.lista.set(T.revdId(H), { ...salva, estilo: 'real', limiteSeg: 2400 }); T.SIM.atual = null; T.SIM.modo = 'montar';
      document.querySelector('#sub-revdiaria').click();
      igual([T.SIM.atual.estilo, T.SIM.atual.limiteSeg], ['estudo', 0], 'reabriu fora do modo tutor:');
    });
    await t('Ao entregar, dúvida/chute sem certeza marcada continua na fila; com certeza marcada sai', async () => {
      T.S.resp.clear(); limparRevd(); T.SIM.atual = null;
      dcs.slice(0, 2).forEach(([bb, x]) => T.S.resp.set(T.key(bb.id, x.n), { banco: bb.id, n: x.n, acertou: true, conf: 'chute', em: '2026-12-10T15:00:00Z' }));
      T.abrirRevDiaria();
      const s = T.SIM.atual; const idx = s.itens.map((x, i) => (x.dc ? i : -1)).filter((i) => i >= 0);
      igual(idx.length, 2);
      for (const i of idx) { const it = s.itens[i]; s.marcadas[i] = bRev.find((bb) => bb.id === it.b).porN.get(it.n).gabarito; }
      s.confs = { [idx[1]]: 'certeza' };
      await T.entregarSim();
      igual([T.getResp(s.itens[idx[0]].b, s.itens[idx[0]].n).conf, T.getResp(s.itens[idx[1]].b, s.itens[idx[1]].n).conf], ['chute', 'certeza']);
      document.querySelector('#sub-revdiaria').click();
      igual([T.SIM.modo, T.SIM.ver], ['resultado', T.revdId(H)], 'entregue deve abrir o resultado:');
      ok(document.querySelector('.tour.rd-fim'), 'entregar a revisão do dia deveria mostrar os pontos');
      document.querySelectorAll('.tour-bg').forEach((x) => x.remove());
      T.S.resp.clear(); limparRevd(); T.SIM.atual = null; T.SIM.modo = 'montar'; T.go('inicio');
    });

    // ---------- v82: histórico, estatística e pontuação da revisão do dia ----------
    const rv = (dia, extra = {}) => T.SIM.lista.set('sim-revd-' + dia, { id: 'sim-revd-' + dia, revDiaria: true, status: 'entregue', dia, criado: dia + 'T08:00:00-03:00', fim: dia + 'T15:00:00-03:00', acertos: 10, total: 20, itens: [], marcadas: {}, gastoSeg: 600, ...extra });
    await t('Pontos da revisão do dia: +10 no dia, +1 por acerto, bônus de +5 por dia seguido e marca de 3 dias (+20)', () => {
      T.S.resp.clear(); limparRevd();
      rv('2026-12-09', { fim: '2026-12-10T15:00:00-03:00' }); // entregue depois do dia: só os acertos, fora da sequência
      rv('2026-12-11'); rv('2026-12-12'); rv(H);
      const h = T.revdHistorico();
      igual(h.itens.map((x) => [x.dia, x.noDia, x.seq, x.pontos]), [['2026-12-09', false, 0, 10], ['2026-12-11', true, 1, 25], ['2026-12-12', true, 2, 30], [H, true, 3, 55]]);
      igual([h.pontos, h.melhor], [120, 3]);
      const r = T.revdResumo(H); igual([r.seq, r.feitaHoje, r.viva], [3, true, true]);
    });
    await t('Sequência da revisão do dia: pular um dia zera; feita ontem continua viva até o fim de hoje', () => {
      T.S.resp.clear(); limparRevd();
      rv('2026-12-10'); rv('2026-12-11'); rv(H);
      igual(T.revdHistorico().itens.map((x) => x.seq), [1, 2, 1], 'pulou o dia 12:');
      limparRevd(); rv('2026-12-11'); rv('2026-12-12');
      let r = T.revdResumo(H); igual([r.seq, r.feitaHoje, r.viva, r.seqHoje, r.bonusHoje], [2, false, true, 3, 45]);
      limparRevd(); rv('2026-12-11');
      r = T.revdResumo(H); igual([r.seq, r.viva, r.seqHoje, r.bonusHoje], [0, false, 1, 15]);
      limparRevd(); rv('2026-12-12', { status: 'andamento' });
      igual(T.revdResumo(H).seq, 0, 'revisão não entregue não conta:');
    });
    await t('Dúvida ou chute que vira acerto na revisão do dia vale +1 extra', () => {
      T.S.resp.clear(); limparRevd();
      const bb = bRev[0]; const q1 = bb.questoes[0], q2 = bb.questoes[1];
      const errada = 'ABCDE'.split('').find((L) => L !== q2.gabarito);
      rv(H, { acertos: 1, total: 2, itens: [{ b: bb.id, n: q1.n, dc: 1 }, { b: bb.id, n: q2.n, dc: 1 }], marcadas: { 0: q1.gabarito, 1: errada } });
      const x = T.revdHistorico().itens[0];
      igual([x.dc, x.p, x.pontos], [{ t: 2, a: 1 }, { concluir: 10, acertos: 1, dc: 1, seq: 5, marco: 0 }, 17]);
    });
    await t('Estatísticas mostram a revisão do dia à parte: sequência, pontos, calendário e histórico que abre a correção', async () => {
      T.S.resp.clear(); limparRevd(); T.SIM.atual = null; T.SIM.modo = 'montar';
      rv('2026-12-11'); rv('2026-12-12');
      T.go('estatisticas');
      const c = document.querySelector('#v-estatisticas #rd-stats'); ok(c, 'sem o cartão da revisão do dia');
      ok(c.previousElementSibling?.id === 'evol', 'o cartão deveria vir logo depois da Evolução');
      ok(/2 dias seguidos/.test(c.querySelector('h2').textContent), 'título sem a sequência: ' + c.querySelector('h2').textContent);
      igual(c.querySelector('.rd-kpis .rd-kpi b').textContent, '55', 'pontos:');
      igual([c.querySelectorAll('.rd-cal .rd-d').length, c.querySelectorAll('.rd-cal .rd-d.lvl-mid').length, c.querySelectorAll('.rd-hist .hrow').length], [30, 2, 2]);
      ok(/45/.test(c.querySelector('.rd-hoje').textContent), 'não diz quanto vale a revisão de hoje');
      ok(document.querySelector('#sub-revdiaria .rd-badge')?.textContent === '2', 'subtópico sem a chama com a sequência');
      c.querySelector('.rd-hist .hrow').click();
      igual([T.S.view, T.SIM.modo, T.SIM.ver], ['simulados', 'resultado', 'sim-revd-2026-12-12']);
      ok(document.querySelector('#v-simulados .rd-res'), 'resultado sem os pontos da revisão');
      T.go('inicio');
      ok(/Revisão do dia/.test(document.querySelector('#hoje .rd-ini')?.textContent || ''), 'sem a faixa da revisão do dia no início');
      T.SIM.modo = 'montar'; limparRevd();
    });
    await t('Entregar a revisão do dia mostra os pontos ganhos e a sequência', async () => {
      T.S.resp.clear(); limparRevd(); T.SIM.atual = null;
      document.querySelectorAll('.tour-bg').forEach((x) => x.remove()); // janela deixada pelo caso anterior
      rv('2026-12-11'); rv('2026-12-12');
      T.abrirRevDiaria();
      const s = T.SIM.atual; s.itens.forEach((it, i) => { s.marcadas[i] = bRev.find((bb) => bb.id === it.b).porN.get(it.n).gabarito; });
      await T.entregarSim();
      const m = document.querySelector('.tour.rd-fim'); ok(m, 'sem a janela de conclusão');
      igual(m.querySelector('.marco-n').textContent, '+65'); // 10 + 20 acertos + 15 de sequência + 20 da marca de 3 dias
      ok(/3 dias seguidos/.test(m.textContent), 'não fala da marca de 3 dias');
      document.querySelector('#rd-fim-ok').click();
      ok(!document.querySelector('.tour.rd-fim'), 'a janela não fechou');
      T.S.resp.clear(); limparRevd(); T.SIM.atual = null; T.SIM.modo = 'montar'; T.go('inicio');
    });
  }


  // ---------- v70: modo tutor e correção que não fecha sozinha ----------
  await t('Modo tutor: ao marcar, o gabarito e o comentário aparecem na hora', async () => {
    T.SIM.lista.delete(T.simDiaId(H)); T.SIM.atual = null;
    T.abrirSimDia('estudo');
    igual(T.SIM.atual.estilo, 'estudo');
    document.querySelector('#v-simulados .alts .alt').click();
    ok(T.SIM.atual.reveladas.includes(0), 'não revelou');
    ok(document.querySelector('#v-simulados .simveredito'), 'sem veredito');
    ok(document.querySelector('#v-simulados .alts .alt.right'), 'sem gabarito marcado');
    ok(document.querySelector('#v-simulados .simconf'), 'sem botões de certeza no tutor');
    T.SIM.atual = null; T.SIM.modo = 'montar'; T.SIM.lista.delete(T.simDiaId(H)); T.go('inicio');
  });
  await t('Modo padrão: ao marcar, o gabarito não aparece', async () => {
    T.abrirSimDia('real');
    document.querySelector('#v-simulados .alts .alt').click();
    ok(!document.querySelector('#v-simulados .simveredito') && !document.querySelector('#v-simulados .alt.right'), 'mostrou o gabarito');
  });
  await t('Correção do simulado: questão aberta continua aberta quando a tela se atualiza', async () => {
    [...document.querySelectorAll('#v-simulados .examhead button')].find((x) => x.id === 'sim-entregar').click();
    document.querySelector('#sim-entregar').click();
    await new Promise((r) => setTimeout(r, 300));
    const row = document.querySelector('#v-simulados .rrow'); ok(row, 'sem lista de correção');
    row.querySelector('summary').click(); await new Promise((r) => setTimeout(r, 50));
    ok(row.open && row.querySelector('.rbody'), 'não abriu');
    T.renderAll(); await new Promise((r) => setTimeout(r, 50)); // o mesmo que acontece quando chegam dados novos
    const row2 = document.querySelector('#v-simulados .rrow');
    ok(row2 !== row, 'a tela não foi refeita no teste');
    ok(row2.open && row2.querySelector('.rbody .enun'), 'fechou depois de refazer a tela');
    T.SIM.modo = 'montar'; T.SIM.lista.delete(T.simDiaId(H)); T.go('inicio');
  });

  // ---------- erros visíveis ----------
  await t('Falha ao salvar fica registrada e aparece na tela', () => {
    T.registrarErro('salvar teste', { code: 'unavailable' }, true);
    igual(T.ERROS[T.ERROS.length - 1].onde, 'salvar teste');
    ok(/Não consegui salvar/.test(document.querySelector('#toast').textContent), 'toast: ' + document.querySelector('#toast').textContent);
  });
  await t('No artifact (sem login) o botão Sair fica escondido', () => {
    const b = document.querySelector('#btn-sair'); ok(b, 'sem botão');
    ok(b.hidden && getComputedStyle(b).display === 'none', 'botão aparece sem login');
  });
  await t('Ícone do banco abre a apostila desse banco', async () => {
    T.go('inicio'); await new Promise((r) => setTimeout(r, 50));
    const ico = document.querySelector('.bank[data-banco="cirurgia-vascular-2"] .bank-ico'); ok(ico && ico.tagName === 'BUTTON', 'ícone não é botão');
    ico.click(); await new Promise((r) => setTimeout(r, 50));
    igual(T.S.view, 'apostilas'); igual(T.S.apBanco, 'cirurgia-vascular-2');
    T.go('inicio');
  });
  await t('Ícone do banco considera a apostila anexada pelo usuário', async () => {
    T.go('inicio'); await new Promise((r) => setTimeout(r, 50));
    const sel = '.bank[data-banco="cirurgia-estomago"] .bank-ico';
    ok(/ainda não há/.test(document.querySelector(sel).title), 'antes: ' + document.querySelector(sel).title);
    T.AP.uploads.set('cirurgia-estomago', { assetId: 'x', nome: 'estomago.pdf' }); T.renderAll(); await new Promise((r) => setTimeout(r, 50));
    igual(document.querySelector(sel).title, 'Abrir a apostila');
    T.AP.uploads.delete('cirurgia-estomago'); T.renderAll();
  });
  await t('Banco R1 é um banco normal, com capa, e abre no Resolver', async () => {
    const b = T.S.bancos.find((x) => x.id === 'banco-r1'); ok(b, 'Banco R1 não carregou');
    ok(b.questoes.length > 400 && b.temas.length >= 20, `questões ${b.questoes.length}, temas ${b.temas.length}`);
    ok(b.questoes.every((q) => q.alternativas[q.gabarito]), 'gabarito fora das alternativas');
    T.go('aparte'); await new Promise((r) => setTimeout(r, 50)); // v98: fica na aba Outros bancos
    ok(document.querySelector('#v-aparte .bank.com-capa[data-banco="banco-r1"]'), 'sem cartão com capa');
  });
  await t('Cirurgia ilustrada: a questão mostra a imagem com o crédito, e ela amplia ao tocar', async () => {
    const b = T.S.bancos.find((x) => x.id === 'cirurgia-ilustrada'); ok(b, 'banco Cirurgia ilustrada não carregou');
    ok(b.questoes.length >= 45 && b.questoes.every((q) => q.imagem && q.imagem.arquivo), 'questão sem imagem');
    T.go('aparte'); await new Promise((r) => setTimeout(r, 50)); // v98: fica na aba Outros bancos
    ok(document.querySelector('#v-aparte .bank.com-capa[data-banco="cirurgia-ilustrada"]'), 'sem cartão com capa');
    T.abrirQuestao('cirurgia-ilustrada', 1);
    let img = null;
    for (let i = 0; i < 60 && !(img && img.complete && img.naturalWidth); i++) { await new Promise((r) => setTimeout(r, 100)); img = document.querySelector('#sheet .qfig img'); }
    ok(img && img.naturalWidth > 100, 'imagem não carregou');
    ok(/Licença/.test(document.querySelector('#sheet .qfig figcaption')?.textContent || ''), 'sem crédito da imagem');
    const enun = document.querySelector('#sheet .enun'); ok(enun && enun.nextElementSibling?.classList.contains('qfig'), 'imagem não está logo depois do enunciado');
    document.querySelector('#sheet .qfig-img').click(); await new Promise((r) => setTimeout(r, 50));
    ok(document.querySelector('.qfig-ov img'), 'não ampliou');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((r) => setTimeout(r, 50));
    ok(!document.querySelector('.qfig-ov'), 'Esc não fechou a imagem ampliada');
    T.go('inicio');
  });
  await t('Banco em preparo (lista "preparo" do index.json) vira cartão com botões desativados', async () => {
    T.S.preparo = [{ id: 'banco-teste', titulo: 'Banco Teste' }]; T.go('inicio'); T.renderAll(); await new Promise((r) => setTimeout(r, 50));
    const c = document.querySelector('.bank.bank-preparo[data-banco="banco-teste"]'); ok(c, 'sem cartão em preparo');
    ok([...c.querySelectorAll('.actions button')].every((x) => x.disabled), 'botões deveriam estar desativados');
    T.S.preparo = []; T.renderAll();
  });
  // ---------- v101: estatística por período (Dia / Mês / Ano) ----------
  await t('Estatística por período soma horas, questões, % acertos e % erros no dia, no mês e no ano', async () => {
    const bid = T.S.bancos[0].id; T.S.dias.clear();
    T.S.dias.set('2026-12-13', { dia: '2026-12-13', feitas: 10, certas: 7, uso: 3600, porBanco: { [bid]: { f: 4, c: 1 } } });
    T.S.dias.set('2026-12-01', { dia: '2026-12-01', feitas: 10, certas: 3, uso: 1800, porBanco: {} });
    T.S.dias.set('2026-11-20', { dia: '2026-11-20', feitas: 20, certas: 10, uso: 600, porBanco: {} });
    const d = T.resumoPeriodo('dia', H);
    igual([d.f, d.c, d.acertos, d.erros, d.uso >= 3600, d.serie.length], [10, 7, 70, 30, true, 7], 'dia:');
    const m = T.resumoPeriodo('mes', '2026-12');
    igual([m.f, m.c, m.acertos, m.erros, m.ativos, m.serie.length], [20, 10, 50, 50, 2, 31], 'mês:');
    const a = T.resumoPeriodo('ano', '2026');
    igual([a.f, a.c, a.acertos, a.ativos, a.serie.length, a.serie[10].f, a.serie[11].f], [40, 20, 50, 3, 12, 20, 20], 'ano:');
    igual(T.resumoPeriodo('dia', H, bid).acertos, 25, 'por banco:');
    igual(T.resumoPeriodo('dia', '2026-12-05').acertos, null, 'dia vazio:');
  });
  await t('Estatísticas abrem com o cartão Dia / Mês / Ano no topo e o toque num mês abre o detalhe dele', async () => {
    T.S.stBanco = '*'; T.PER.modo = 'dia'; T.PER.ref = null; T.go('estatisticas');
    let c = document.querySelector('#v-estatisticas .per-card'); ok(c, 'sem o cartão por período');
    ok(c.nextElementSibling?.id === 'kpis', 'o cartão deveria vir antes dos números gerais');
    igual([...c.querySelectorAll('.per-kpis .eyebrow')].map((x) => x.textContent), ['Horas estudadas', 'Questões realizadas', '% Acertos', '% Erros']);
    igual([...c.querySelectorAll('.per-kpis .num')].slice(1).map((x) => x.textContent), ['10', '70%', '30%']);
    c.querySelector('.per-seg [data-modo="ano"]').click();
    c = document.querySelector('#v-estatisticas .per-card');
    igual([c.querySelector('.per-rot').textContent, c.querySelectorAll('.per-b').length, c.querySelectorAll('.per-kpis .num')[1].textContent], ['2026', 12, '40']);
    c.querySelectorAll('.per-b')[10].click();
    c = document.querySelector('#v-estatisticas .per-card');
    igual([T.PER.modo, T.PER.ref, c.querySelectorAll('.per-kpis .num')[1].textContent, c.querySelectorAll('.per-b').length], ['mes', '2026-11', '20', 30]);
    ok(!c.querySelectorAll('.per-nav .per-seta')[1].disabled, 'novembro deveria poder avançar para dezembro');
    T.PER.modo = 'dia'; T.PER.ref = null; T.S.dias.clear(); T.go('inicio');
  });
  return res;
};
