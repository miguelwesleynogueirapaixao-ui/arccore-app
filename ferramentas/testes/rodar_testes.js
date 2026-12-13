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
    const f = u === '/' ? path.join(RAIZ, 'dist', 'index.html') : path.join(RAIZ, u);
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

  // 3) um banco de questões com defeito não derruba o app
  {
    const { ctx, p, erros } = await novaPagina(browser);
    await p.route('**/bancos/vias-biliares.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{ isto não é json' }));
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
