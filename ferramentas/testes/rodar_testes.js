// Roda os testes automáticos do ARCCORE num Chrome sem janela.
// Uso (na raiz do repositório): node ferramentas/testes/rodar_testes.js
// Precisa de: dist/index.html montado (python3 ferramentas/montar.py), npm install nesta pasta e um Chrome.
// O caminho do Chrome pode vir em CHROME=/caminho; o padrão é /usr/bin/google-chrome.
const { chromium } = require('playwright-core');
const http = require('http'); const fs = require('fs'); const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const RELOGIO = new Date('2026-12-13T15:00:00-03:00');

function servidor(porta) {
  return http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]);
    const naDist = path.join(RAIZ, 'dist', u);
    const f = u === '/' ? path.join(RAIZ, 'dist', 'index.html') : fs.existsSync(naDist) && !fs.statSync(naDist).isDirectory() ? naDist : path.join(RAIZ, u);
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    const tipo = f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream';
    r.writeHead(200, { 'content-type': tipo }); fs.createReadStream(f).pipe(r);
  }).listen(porta);
}

async function novaPagina(browser, { bancoFalso = false } = {}) {
  const ctx = await browser.newContext({ timezoneId: 'America/Fortaleza', viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.clock.setFixedTime(RELOGIO);
  await p.addInitScript(() => { try { localStorage.setItem('questr-tour', '1'); } catch {} window.__ARCCORE_TESTE__ = (api) => { window.__T = api; }; });
  if (bancoFalso) await p.addInitScript({ path: path.join(__dirname, 'banco_falso.js') });
  return { ctx, p, erros };
}

const esperarBancos = (p) => p.waitForFunction(() => window.__T && window.__T.S.bancos.length && window.__T.S.bancos[0].questoes, null, { timeout: 15000 });

(async () => {
  if (!fs.existsSync(path.join(RAIZ, 'dist', 'index.html'))) { console.error('Falta dist/index.html. Rode antes: python3 ferramentas/montar.py'); process.exit(2); }
  const srv = servidor(8790);
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const resultados = [];
  const junta = (grupo, lista) => { for (const x of lista) resultados.push({ grupo, ...x }); };

  // 1) lógica do estudo (app sem banco de dados, gravando no navegador)
  {
    const { ctx, p, erros } = await novaPagina(browser);
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    await p.addScriptTag({ path: path.join(__dirname, 'casos.js') });
    junta('Lógica do estudo', await p.evaluate(() => window.__casos(window.__T)));
    junta('Página', [{ nome: 'A página abre sem erro de JavaScript', ok: !erros.length, erro: erros.join(' | ') }]);
    await ctx.close();
  }

  // 2) mais de 1.000 respostas no banco de dados + backup
  {
    const { ctx, p, erros } = await novaPagina(browser, { bancoFalso: true });
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    await p.waitForFunction(() => window.__T.S.respPronta, null, { timeout: 15000 });
    const vistos = await p.evaluate(() => window.__T.S.resp.size);
    const casos = [{ nome: 'Com 1.500 respostas salvas, o app enxerga as 1.500', ok: vistos === 1500, erro: `enxergou ${vistos}` }];
    await p.click('#bk-exportar');
    await p.waitForFunction(() => window.__baixados.length, null, { timeout: 15000 });
    const bk = await p.evaluate(() => { const j = JSON.parse(window.__baixados[0].texto); return { total: j.total, resp: Object.keys(j.colecoes.respostas).length, app: j.app }; });
    casos.push({ nome: 'Baixar backup inclui as 1.500 respostas', ok: bk.resp === 1500 && bk.app === 'ARCCORE R+', erro: JSON.stringify(bk) });
    fs.writeFileSync('/tmp/arccore-teste-backup.json', await p.evaluate(() => window.__baixados[0].texto));
    await p.evaluate(() => window.__store.clear());
    p.on('dialog', (d) => d.accept());
    await p.setInputFiles('#bk-file', '/tmp/arccore-teste-backup.json');
    await p.waitForFunction(() => /restaurado/i.test(document.querySelector('#toast').textContent), null, { timeout: 20000 }).catch(() => {});
    const depois = await p.evaluate(() => [...window.__store.keys()].filter((k) => k.startsWith('respostas/')).length);
    casos.push({ nome: 'Restaurar backup devolve as 1.500 respostas a um banco vazio', ok: depois === 1500, erro: `restaurou ${depois}` });
    casos.push({ nome: 'Nenhum erro de JavaScript com o banco de dados cheio', ok: !erros.length, erro: erros.join(' | ') });
    junta('Banco de dados e backup', casos);
    await ctx.close();
  }

  // 2b) banco com mais de 1.000 questões (v86): respostas lidas por partes de 500, as antigas ganham `parte`
  async function paginaBancoGrande(N, semParteAte) {
    const { ctx, p, erros } = await novaPagina(browser, { bancoFalso: true });
    await p.route(/bancos\/index\.json/, async (r) => {
      const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dist', 'bancos', 'index.json'), 'utf8'));
      j.bancos.push({ id: 'banco-grande', titulo: 'Banco Grande', pdf: 'teste', arquivo: 'bancos/banco-grande.json', total: 1600 });
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) });
    });
    await p.route(/bancos\/banco-grande\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify(Array.from({ length: 1600 }, (_, i) => ({ n: i + 1, enunciado: 'Q' + (i + 1), alternativas: { A: 'a', B: 'b' }, gabarito: 'A', tema: 'T' + (i % 7) + ' — S' }))) }));
    await p.addInitScript(([N, ate]) => {
      const em = new Date(Date.now() - 3 * 864e5).toISOString();
      for (let n = 1; n <= N; n++) {
        const r = { banco: 'banco-grande', n, tema: 'T', subtema: '', marcada: 'A', gabarito: 'A', acertou: true, primeira: true, tentativas: 1, acertos: 1, em };
        if (n > ate) r.parte = 'banco-grande#' + Math.floor((n - 1) / 500); // as primeiras imitam respostas antigas, sem parte
        window.__store.set(`respostas/banco-grande__${n}`, r);
      }
    }, [N, semParteAte]);
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    await p.waitForFunction(() => window.__T.S.respPronta, null, { timeout: 15000 });
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({
      vistos: [...window.__T.S.resp.keys()].filter((k) => k.startsWith('banco-grande__')).length,
      semParte: [...window.__store.entries()].filter(([k, v]) => k.startsWith('respostas/banco-grande__') && !v.parte).length,
      toast: document.querySelector('#toast').textContent,
    }));
    await ctx.close();
    return { r, erros };
  }
  {
    const a = await paginaBancoGrande(1600, 0);
    const b = await paginaBancoGrande(400, 60); // hoje: banco novo com poucas respostas antigas, gravadas antes da v86
    junta('Banco com mais de 1.000 questões', [
      { nome: 'Com 1.600 respostas de um só banco, o app enxerga todas', ok: a.r.vistos === 1600, erro: `enxergou ${a.r.vistos}` },
      { nome: 'Não aparece o aviso de teto de 1.000', ok: !/chegou a/.test(a.r.toast), erro: a.r.toast },
      { nome: 'Respostas antigas sem "parte" ganham o campo e continuam aparecendo', ok: b.r.semParte === 0 && b.r.vistos === 400, erro: JSON.stringify(b.r) },
      { nome: 'Sem erro de JavaScript com um banco grande', ok: !a.erros.length && !b.erros.length, erro: [...a.erros, ...b.erros].join(' | ') },
    ]);
  }

  // 3) um banco de questões com defeito não derruba o app
  {
    const { ctx, p, erros } = await novaPagina(browser);
    await p.route(/bancos\/vias-biliares(\.leve|\.detalhes)?\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{ isto não é json' }));
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    await p.waitForTimeout(2000);
    const r = await p.evaluate(() => ({ n: window.__T.S.bancos.length, ids: window.__T.S.bancos.map((b) => b.id), toast: document.querySelector('#toast').textContent }));
    const total = JSON.parse(fs.readFileSync(path.join(RAIZ, 'bancos', 'index.json'), 'utf8')).bancos.length;
    junta('Carga dos bancos', [
      { nome: 'Banco com defeito fica de fora e os outros abrem', ok: r.n === total - 1 && !r.ids.includes('vias-biliares'), erro: JSON.stringify(r.ids) },
      { nome: 'O app avisa qual banco não abriu', ok: /Vias Biliares/.test(r.toast), erro: r.toast },
      { nome: 'Sem erro de JavaScript com um banco quebrado', ok: !erros.length, erro: erros.join(' | ') },
    ]);
    await ctx.close();
  }

  // 5) comentários chegam depois da primeira tela (v64)
  {
    const { ctx, p, erros } = await novaPagina(browser);
    let liberar; const segura = new Promise((ok) => { liberar = ok; });
    await p.route(/\.detalhes\.json/, async (r) => { await segura; r.continue(); });
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    const casos = [];
    const caso = (nome, cond, info) => casos.push({ nome, ok: !!cond, erro: JSON.stringify(info) });
    const antes = await p.evaluate(() => ({ leve: window.__T.S.bancos.every((b) => b.semDetalhes), temRac: !!window.__T.S.bancos[0].questoes[0].raciocinio, banks: document.querySelectorAll('#banks .bank:not(.skbank)').length }));
    caso('A tela inicial abre só com a parte leve dos bancos', antes.leve && !antes.temRac && antes.banks >= 8, antes);
    await p.click('#grp-estudar'); await p.waitForTimeout(300);
    await p.evaluate(() => { const b = window.__T.S.bancos[0]; const q = b.questoes[0]; return window.__T.gravar(q, q.gabarito, b.id, 'certeza'); });
    await p.evaluate(() => window.__T.S.view && document.querySelector('#grp-estudar').click()); await p.waitForTimeout(400);
    const txt1 = await p.evaluate(() => document.querySelector('#v-quiz').innerText);
    caso('Questão respondida antes dos comentários mostra "Carregando o comentário…"', /Carregando o coment/.test(txt1), txt1.slice(0, 200));
    const rac0 = await p.evaluate(() => window.__T.S.bancos[0].questoes[0].raciocinio === undefined);
    liberar();
    await p.waitForFunction(() => window.__T.S.bancos.every((b) => !b.semDetalhes), null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(500);
    const txt2 = await p.evaluate(() => { const e = document.querySelector('#v-quiz .expl'); return e ? e.innerText : '(sem .expl)'; });
    caso('Quando os comentários chegam, a explicação aparece sozinha', /coment[áa]rio/i.test(txt2) && !/Carregando o coment/.test(txt2), txt2.slice(0, 200));
    const tudo = await p.evaluate(() => window.__T.S.bancos.every((b) => b.questoes.every((q) => q.raciocinio || q.analise)));
    caso('Todas as questões de todos os bancos recebem os comentários', tudo, tudo);
    caso('Sem erro de JavaScript na carga em duas partes', !erros.length, erros);
    junta('Abertura rápida', casos);
    await ctx.close();
  }
  {
    const { ctx, p, erros } = await novaPagina(browser);
    await p.route(/\.detalhes\.json/, (r) => r.fulfill({ status: 500, body: 'erro' }));
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    await p.waitForFunction(() => window.__T.S.bancos.every((b) => !b.semDetalhes), null, { timeout: 20000 }).catch(() => {});
    const ok = await p.evaluate(() => window.__T.S.bancos.every((b) => !b.semDetalhes && b.questoes[0].raciocinio !== undefined || b.questoes[0].analise));
    junta('Abertura rápida', [{ nome: 'Se o arquivo de comentários falhar, o app busca o banco completo', ok, erro: String(ok) }, { nome: 'Sem erro de JavaScript nessa falha', ok: !erros.length, erro: erros.join(' | ') }]);
    await ctx.close();
  }

  // 6) reportar erro e alternativas sorteadas (v65)
  {
    const { ctx, p, erros } = await novaPagina(browser);
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    await p.waitForFunction(() => window.__T.S.bancos.every((b) => !b.semDetalhes), null, { timeout: 15000 });
    const casos = [];
    const caso = (nome, cond, info) => casos.push({ nome, ok: !!cond, erro: JSON.stringify(info) });
    await p.evaluate(() => window.__T.abrirQuestao('cirurgia-pancreas', 1)); await p.waitForTimeout(300);
    // a ordem mostrada é sorteada; apertar a letra que aparece na tela ao lado do gabarito tem que dar acerto
    const info = await p.evaluate(() => {
      const q = window.__T.S.bancos.find((b) => b.id === 'cirurgia-pancreas').porN.get(1);
      const cards = [...document.querySelectorAll('#v-quiz .alts .alt, #v-quiz .alts button')];
      const ordem = cards.map((c) => c.querySelector('[data-hl]')?.dataset.hl?.replace('alt-', '')).filter(Boolean);
      const mostrada = cards.find((c) => c.querySelector('[data-hl]')?.dataset.hl === 'alt-' + q.gabarito)?.querySelector('.L')?.textContent;
      return { ordem, mostrada, gab: q.gabarito };
    });
    caso('As alternativas aparecem numa ordem válida (as 5, sem repetir)', [...info.ordem].sort().join('') === 'ABCDE', info);
    await p.keyboard.press(info.mostrada); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => window.__T.getResp('cirurgia-pancreas', 1));
    caso('Responder pela letra mostrada grava a resposta certa (gabarito original)', r && r.acertou && r.marcada === info.gab, { r, info });
    let sorteadas = 0;
    for (let n = 2; n <= 21; n++) {
      await p.evaluate((n) => window.__T.abrirQuestao('cirurgia-pancreas', n), n); await p.waitForTimeout(60);
      const o = await p.evaluate(() => [...document.querySelectorAll('#v-quiz .alts [data-hl^="alt-"]')].map((x) => x.dataset.hl.slice(4)).join(''));
      if (o && o !== 'ABCDE') sorteadas++;
    }
    caso('Em 20 questões inéditas, a ordem das alternativas é sorteada', sorteadas >= 15, sorteadas);
    const semAviso = await p.evaluate(() => !/embaralhadas nesta revis/.test(document.querySelector('#v-quiz').innerText));
    caso('O aviso "embaralhadas nesta revisão" não aparece na primeira vez', semAviso, semAviso);
    // reportar
    await p.evaluate(() => window.__T.abrirQuestao('cirurgia-pancreas', 1)); await p.waitForTimeout(300);
    const temBotao = await p.$('.rp-abrir');
    caso('Depois de responder, aparece "Reportar erro nesta questão"', !!temBotao, !!temBotao);
    if (temBotao) {
      await temBotao.click(); await p.waitForTimeout(200);
      await p.selectOption('.rp-motivo', 'gabarito'); await p.fill('.rp-texto', 'Acho que é C pela diretriz de 2024');
      await p.click('.reportar .btn.primary'); await p.waitForTimeout(400);
      const rp = await p.evaluate(() => window.__T.RP.lista.get('cirurgia-pancreas__1'));
      caso('O reporte fica salvo com motivo, texto e status aberto', rp && rp.motivo === 'gabarito' && /diretriz/.test(rp.texto) && rp.status === 'aberto', rp);
      const feito = await p.evaluate(() => document.querySelector('.reportar')?.innerText || '');
      caso('A questão mostra que já foi reportada', /Você reportou/.test(feito), feito);
      await p.click('#grp-revisar'); await p.click('#tab-caderno'); await p.waitForTimeout(300);
      const cad = await p.evaluate(() => document.querySelector('#v-caderno').innerText);
      caso('O Caderno lista as questões reportadas', /reportou/i.test(cad) && /Q001/.test(cad), cad.slice(0, 200));
    }
    // v94: Banco R1 — reportar antes de responder tira a questão do banco; Desfazer traz de volta
    {
      const n1 = await p.evaluate(() => window.__T.S.bancos.find((b) => b.id === 'banco-r1').questoes[0].n);
      const antes = await p.evaluate(() => window.__T.S.bancos.find((b) => b.id === 'banco-r1').total);
      await p.evaluate((n) => window.__T.abrirQuestao('banco-r1', n), n1); await p.waitForTimeout(300);
      const bt = await p.$('#v-quiz .rp-abrir');
      caso('No Banco R1 dá para reportar antes de responder', !!bt, !!bt);
      if (bt) {
        await bt.click(); await p.waitForTimeout(200);
        const mot = await p.evaluate(() => document.querySelector('.rp-motivo').value);
        caso('No Banco R1 o motivo já vem "Falta imagem"', mot === 'imagem', mot);
        await p.click('.reportar .btn.primary'); await p.waitForTimeout(400);
        const st = await p.evaluate((n) => { const b = window.__T.S.bancos.find((x) => x.id === 'banco-r1'); return { total: b.total, dentro: b.questoes.some((q) => q.n === n), porN: b.porN.has(n), naLista: window.__T.S.lista.includes(n) }; }, n1);
        caso('A questão reportada sai do Banco R1 (listas e contagem)', st.total === antes - 1 && !st.dentro && !st.naLista && st.porN, st);
        await p.evaluate((n) => window.__T.abrirQuestao('banco-r1', n), n1); await p.waitForTimeout(300);
        const des = [...await p.$$('#v-quiz .reportar .linkbtn')];
        if (des[0]) { await des[0].click(); await p.waitForTimeout(300); }
        const volta = await p.evaluate(() => window.__T.S.bancos.find((b) => b.id === 'banco-r1').total);
        caso('"Desfazer" devolve a questão ao Banco R1', volta === antes, { volta, antes });
      }
    }
    caso('Sem erro de JavaScript ao reportar', !erros.length, erros);
    junta('Conteúdo', casos);
    await ctx.close();
  }

  // 4) navegação em 5 grupos (v63)
  {
    const { ctx, p, erros } = await novaPagina(browser);
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    const estado = () => p.evaluate(() => ({
      view: window.__T.S.view,
      grupo: [...document.querySelectorAll('.tab.grp')].find((x) => x.getAttribute('aria-current') === 'true')?.dataset.grupo || null,
      subs: [...document.querySelectorAll('.subtab')].filter((x) => !x.hidden).map((x) => x.dataset.go),
      atual: [...document.querySelectorAll('.subtab')].find((x) => x.getAttribute('aria-current') === 'true')?.dataset.go || null,
    }));
    const casos = [];
    const caso = (nome, cond, info) => casos.push({ nome, ok: !!cond, erro: JSON.stringify(info) });
    const barra = await p.evaluate(() => [...document.querySelectorAll('.tabs > .tab')].map((x) => x.textContent.trim()));
    caso('A barra principal tem 6 botões (Início + 5 grupos)', barra.length === 6, barra);
    await p.click('#grp-revisar'); let e = await estado();
    caso('Revisar abre o Cronograma e mostra Cronograma, Ponto fraco e Caderno', e.view === 'cronograma' && e.grupo === 'revisar' && e.subs.join() === 'cronograma,pontofraco,caderno', e);
    await p.click('#tab-caderno'); e = await estado();
    caso('Sub-aba Caderno abre o Caderno e fica marcada', e.view === 'caderno' && e.atual === 'caderno', e);
    await p.click('#grp-estudar'); e = await estado();
    caso('Estudar abre o Resolver', e.view === 'quiz' && e.grupo === 'estudar', e);
    await p.click('#grp-revisar'); e = await estado();
    caso('Voltar a Revisar reabre a última tela usada (Caderno)', e.view === 'caderno', e);
    await p.click('#grp-consultar'); e = await estado();
    caso('Consultar tem Pesquisar, Anatomia, Classificações e Apostilas', e.subs.join() === 'busca,anatomia,classificacoes,apostilas', e);
    await p.click('#grp-desempenho'); await p.click('#tab-prova'); e = await estado();
    caso('Desempenho → Prova', e.view === 'prova' && e.grupo === 'desempenho', e);
    await p.goto('http://localhost:8790/#apostilas'); await p.waitForTimeout(800); e = await estado();
    caso('Link direto #apostilas marca o grupo Consultar', e.view === 'apostilas' && e.grupo === 'consultar', e);
    await p.click('#tab-inicio'); e = await estado();
    caso('Início esconde as sub-abas', e.view === 'inicio' && e.grupo === null, e);
    // v98: Banco R1, Cirurgia ilustrada e Prova IAMSPE 2026 ficam na aba Outros bancos, fora da tela inicial
    const APARTE = ['Banco R1', 'Cirurgia ilustrada', 'Prova IAMSPE 2026', 'Prova IAMSPE 2025']; // v99: + IAMSPE 2025
    const ini = await p.evaluate(() => ({ h: [...document.querySelectorAll('#banks .bank h2')].map((x) => x.textContent), atalho: !document.querySelector('#home-aparte').hidden, nomes: document.querySelector('#home-aparte-nomes').textContent }));
    caso('Tela inicial sem Banco R1, Cirurgia ilustrada e IAMSPE 2026, com atalho para Outros bancos', ini.h.length >= 8 && !ini.h.some((t) => APARTE.some((n) => t.includes(n))) && ini.atalho && APARTE.every((n) => ini.nomes.includes(n)), ini);
    await p.click('#home-aparte'); e = await estado();
    const ap = await p.evaluate(() => [...document.querySelectorAll('#v-aparte .bank h2')].map((x) => x.textContent));
    caso('Atalho abre Outros bancos (Estudar) com os quatro bancos', e.view === 'aparte' && e.grupo === 'estudar' && e.subs.includes('aparte') && ap.length === APARTE.length + 1 && APARTE.every((n) => ap.some((t) => t.includes(n))), { e, ap });
    // v103: banco Engenharia Reversa em Outros bancos, vazio, com "Criar questões" que leva à aba de geração
    const erv = await p.evaluate(() => { const c = document.querySelector('#v-aparte .bank[data-banco="iamspe"]'); return c ? { txt: c.textContent, btn: c.querySelector('.actions .btn.primary')?.textContent } : null; });
    caso('Outros bancos mostra o banco Engenharia Reversa vazio com "Criar questões"', erv && /Engenharia Reversa/.test(erv.txt) && erv.btn === 'Criar questões' && ini.nomes.includes('Engenharia Reversa'), erv);
    await p.click('#v-aparte .bank .actions .btn.primary'); e = await estado();
    caso('Começar num banco de Outros bancos abre o Resolver', e.view === 'quiz', e);
    await p.click('#tab-inicio'); e = await estado();
    for (const v of ['quiz', 'simulados', 'cronograma', 'pontofraco', 'caderno', 'busca', 'anatomia', 'classificacoes', 'apostilas', 'pdfquiz', 'iamspe', 'estatisticas', 'prova', 'aparte']) {
      await p.goto('http://localhost:8790/#' + v); await p.waitForTimeout(300);
    }
    caso('As 14 telas abrem sem erro de JavaScript', !erros.length, erros);
    await p.goto('http://localhost:8790/#flashcards'); await p.waitForTimeout(300); e = await estado();
    const fc = await p.evaluate(() => ({ aba: !!document.querySelector('[data-go="flashcards"]'), txt: /flashcard/i.test(document.body.innerText) }));
    caso('Flashcards retirados: sem aba, link antigo volta ao Início', e.view === 'inicio' && !fc.aba && !fc.txt, { e, fc });
    junta('Navegação', casos);
    await ctx.close();
  }

  // 7) Engenharia Reversa (antiga IAMSPE): nome novo, fora da aba Bancos, resolvível como os outros bancos
  {
    const { ctx, p, erros } = await novaPagina(browser, { bancoFalso: true });
    await p.addInitScript(() => {
      const alt = { A: 'Alternativa A', B: 'Alternativa B', C: 'Alternativa C', D: 'Alternativa D', E: 'Alternativa E' };
      for (let n = 1; n <= 3; n++) window.__store.set(`iamquestoes/iamspe__${n}`, { banco: 'iamspe', imp: 'iam-teste', n, ordem: n, tema: 'Hérnias — Perda de domicílio', enunciado: `Enunciado ${n}. Assinale a alternativa CORRETA.`, alternativas: alt, gabarito: 'B', raciocinio: 'Conceito-chave: teste', analise: { B: 'Correta — b' } });
      window.__store.set('iamimports/iam-teste', { id: 'iam-teste', em: '2026-12-13T12:00:00Z', tema: 'Hérnias', subtema: 'Perda de domicílio', base: [], coment: {}, ns: [1, 2, 3], status: 'pronto' });
    });
    await p.goto('http://localhost:8790/'); await esperarBancos(p);
    await p.waitForFunction(() => window.__T.S.bancos.some((b) => b.id === 'iamspe'), null, { timeout: 10000 }).catch(() => {});
    const casos = [];
    const caso = (nome, cond, info) => casos.push({ nome, ok: !!cond, erro: JSON.stringify(info) });
    const tit = await p.evaluate(() => window.__T.S.bancos.find((b) => b.id === 'iamspe')?.titulo);
    caso('O banco gerado se chama "Engenharia Reversa"', tit === 'Engenharia Reversa', tit);
    const home = await p.evaluate(() => [...document.querySelectorAll('#banks .bank h2')].map((h) => h.textContent));
    caso('A aba Bancos não lista a Engenharia Reversa', !home.some((t) => /Engenharia/.test(t) || t === 'IAMSPE'), home);
    const rot = await p.evaluate(() => document.querySelector('#tab-iamspe').textContent);
    caso('A sub-aba se chama Engenharia Reversa', /Engenharia Reversa/.test(rot) && !/IAMSPE/.test(rot), rot);
    await p.goto('http://localhost:8790/#iamspe'); await p.waitForTimeout(500);
    const tela = await p.evaluate(() => ({ h1: document.querySelector('#v-iamspe h1')?.textContent, card: !!document.querySelector('#v-iamspe .bank .actions .btn.primary') }));
    caso('A tela mostra o título novo e o cartão do banco com "Começar"', tela.h1 === 'Engenharia Reversa' && tela.card, tela);
    await p.click('#v-iamspe .bank .actions .btn.primary'); await p.waitForTimeout(400);
    const rz = await p.evaluate(() => ({ view: window.__T.S.view, banco: window.__T.S.bancoId, n: window.__T.S.lista.length }));
    caso('"Começar" abre o Resolver normal com as questões do banco', rz.view === 'quiz' && rz.banco === 'iamspe' && rz.n === 3, rz);
    await p.click('#grp-estudar'); await p.click('#tab-simulados'); await p.waitForTimeout(300);
    const sim = await p.evaluate(() => { const l = [...document.querySelectorAll('#v-simulados .check')].find((x) => /Engenharia Reversa/.test(x.textContent)); return l ? { tem: true, marcado: l.querySelector('input').checked } : { tem: false }; });
    caso('Simulados oferecem a Engenharia Reversa como opção desmarcada', sim.tem && !sim.marcado, sim);
    // v103: as questões criadas entram sozinhas no banco Engenharia Reversa da aba Outros bancos
    await p.goto('http://localhost:8790/#aparte'); await p.waitForTimeout(400);
    const ob = await p.evaluate(() => { const c = document.querySelector('#v-aparte .bank[data-banco="iamspe"]'); return c ? { tot: c.querySelector('.bank-stats .num')?.textContent, btns: [...c.querySelectorAll('.actions .btn')].map((b) => b.textContent) } : null; });
    caso('Outros bancos mostra o banco Engenharia Reversa com as questões salvas', ob && ob.tot === '0/3' && ob.btns.includes('Criar mais'), ob);
    const ini2 = await p.evaluate(() => [...document.querySelectorAll('#banks .bank h2')].map((h) => h.textContent));
    caso('A tela inicial continua sem a Engenharia Reversa', !ini2.some((t) => /Engenharia/.test(t)), ini2);
    await p.click('#v-aparte .bank[data-banco="iamspe"] .actions .btn.primary'); await p.waitForTimeout(400);
    const rz2 = await p.evaluate(() => ({ view: window.__T.S.view, banco: window.__T.S.bancoId, n: window.__T.S.lista.length }));
    caso('"Começar" no banco de Outros bancos abre as 3 questões no Resolver', rz2.view === 'quiz' && rz2.banco === 'iamspe' && rz2.n === 3, rz2);
    caso('Sem erro de JavaScript na Engenharia Reversa', !erros.length, erros);
    junta('Engenharia Reversa', casos);
    await ctx.close();
  }

  // 7b) Engenharia Reversa: seletor de modelo de IA (v102)
  {
    const { ctx, p, erros } = await novaPagina(browser, { bancoFalso: true });
    await p.addInitScript(() => {
      window.__pedidos = [];
      const sample = { json: async (prompt, opts) => { window.__pedidos.push({ model: opts.model || null, modelTier: opts.modelTier }); throw { code: 'refused', message: 'teste' }; }, limits: async () => ({ images: { maxCount: 4 } }) };
      const use0 = window.claude.use;
      window.claude = { use: async (n) => (n === 'sample' ? sample : use0(n)) };
    });
    await p.goto('http://localhost:8790/#iamspe'); await esperarBancos(p);
    await p.waitForSelector('#iam-modelo', { timeout: 10000 }).catch(() => {});
    const casos = [];
    const caso = (nome, cond, info) => casos.push({ nome, ok: !!cond, erro: JSON.stringify(info) });
    const ini = await p.evaluate(() => ({ ops: [...document.querySelectorAll('#iam-modelo option')].map((o) => o.value), v: document.querySelector('#iam-modelo')?.value, op: window.__T.iamOpcoesModelo() }));
    caso('O seletor lista o automático e 5 modelos, começando no automático', ini.ops.length === 6 && ini.ops[0] === '' && ini.v === '' && !ini.op.model && ini.op.modelTier === 'complex', ini);
    await p.selectOption('#iam-modelo', 'claude-opus-5-6'); await p.waitForTimeout(200);
    const esc = await p.evaluate(() => ({ ls: localStorage.getItem('arccore-iam-modelo'), v: document.querySelector('#iam-modelo')?.value }));
    caso('A escolha fica salva e continua marcada', esc.ls === 'claude-opus-5-6' && esc.v === 'claude-opus-5-6', esc);
    await p.fill('#iam-txt', 'Paciente de 60 anos com hérnia inguinoescrotal gigante. Qual a conduta mais adequada? A) x B) y C) z D) w E) v');
    await p.click('#iam-go'); await p.waitForFunction(() => window.__pedidos.length > 0 && !window.__T.IAM.job, null, { timeout: 10000 }).catch(() => {});
    const ped = await p.evaluate(() => window.__pedidos[0]);
    caso('A geração pede o modelo escolhido ao Claude', ped && ped.model === 'claude-opus-5-6' && ped.modelTier === 'complex', ped);
    await p.selectOption('#iam-modelo', ''); await p.waitForTimeout(200);
    const volta = await p.evaluate(() => ({ ls: localStorage.getItem('arccore-iam-modelo'), op: window.__T.iamOpcoesModelo() }));
    caso('Voltar ao automático tira o modelo fixo', volta.ls === null && !volta.op.model, volta);
    caso('Sem erro de JavaScript no seletor de modelo', !erros.length, erros);
    junta('Engenharia Reversa: modelo', casos);
    await ctx.close();
  }

  await browser.close(); srv.close();
  let grupo = '';
  for (const x of resultados) {
    if (x.grupo !== grupo) { grupo = x.grupo; console.log('\n' + grupo); }
    console.log(`  ${x.ok ? 'OK   ' : 'FALHA'} ${x.nome}${x.ok ? '' : '\n        ' + x.erro}`);
  }
  const falhas = resultados.filter((x) => !x.ok).length;
  console.log(`\n${resultados.length - falhas} de ${resultados.length} testes passaram.`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
