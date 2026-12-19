// Testa o site próprio (dist-site/) com um Supabase falso e uma /api/ia falsa, num Chrome sem janela.
// Uso (na raiz): SUPABASE_URL=https://teste.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_teste node site/montar-site.mjs
//                node ferramentas/testes/site_teste.js
const { chromium } = require('playwright-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..'); const SITE = path.join(RAIZ, 'dist-site');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const iaPedidos = []; const bancoPedidos = [];
let conteudo; // função real de api/banco.js (gera index, leve, detalhes e completo)

const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/vendor/supabase.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return fs.createReadStream(path.join(__dirname, 'supabase_falso.js')).pipe(r); }
  if (u === '/api/banco') {
    const pp = new URL(q.url, 'http://x').searchParams.get('p'); bancoPedidos.push({ p: pp, auth: q.headers.authorization });
    if (q.headers.authorization !== 'Bearer tok') { r.writeHead(401); return r.end(); }
    const c = conteudo(pp); if (!c) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': c.tipo }); return r.end(c.corpo);
  }
  if (u === '/api/ia' && q.method === 'GET') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ creditos: 3, questoes: 6, questoesPorCredito: 10 })); }
  if (u === '/api/ia') {
    let corpo = ''; q.on('data', (c) => (corpo += c)); q.on('end', () => {
      const b = JSON.parse(corpo); iaPedidos.push({ auth: q.headers.authorization, ...b });
      r.writeHead(200, { 'content-type': 'application/x-ndjson' });
      if (/RECUSE/.test(b.prompt)) { r.end(JSON.stringify({ erro: 'refused' }) + '\n'); return; }
      const resp = '```json\n[{"tema":"Teste — Sub","enunciado":"Q?","alternativas":{"A":"1","B":"2","C":"3","D":"4","E":"5"},"gabarito":"B"}]\n```';
      for (let i = 0; i < resp.length; i += 20) r.write(JSON.stringify({ t: resp.slice(i, i + 20) }) + '\n');
      r.end(JSON.stringify({ fim: true, uso: { input_tokens: 100, output_tokens: 50 } }) + '\n');
    }); return;
  }
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const tipo = f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.json') ? 'application/json; charset=utf-8' : f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/octet-stream';
  r.writeHead(200, { 'content-type': tipo }); fs.createReadStream(f).pipe(r);
}).listen(8791);

(async () => {
  process.chdir(RAIZ); conteudo = (await import(path.join(RAIZ, 'api', 'banco.js'))).conteudo;
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ timezoneId: 'America/Fortaleza', viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); const erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('questr-tour', '1'); } catch {} window.__ARCCORE_TESTE__ = (api) => { window.__T = api; }; });
  const res = []; const t = async (nome, fn) => { try { const x = await fn(); res.push({ nome, ok: x !== false && typeof x !== 'string', erro: typeof x === 'string' ? x : '' }); } catch (e) { res.push({ nome, ok: false, erro: e.message }); } };

  await p.goto('http://localhost:8791/#quiz'); // simula quem saiu estando no Resolver
  await t('Sem login, aparece a tela de entrar', async () => { await p.waitForSelector('#arc-login', { timeout: 10000 }); return true; });
  await t('"Esqueci minha senha" envia o link', async () => {
    await p.fill('#arc-email', 'miguel@exemplo.com'); await p.click('#arc-esqueci');
    await p.waitForFunction(() => /chegou um link/.test(document.querySelector('#arc-msg')?.textContent || ''));
    return true;
  });
  await t('Senha errada mostra aviso e não entra', async () => {
    await p.fill('#arc-email', 'miguel@exemplo.com'); await p.fill('#arc-senha', 'senha-errada'); await p.click('#arc-login button[type=submit]');
    await p.waitForFunction(() => /não conferem/.test(document.querySelector('#arc-msg')?.textContent || ''));
    return !(await p.evaluate(() => window.__T?.S?.db));
  });
  await t('As questões não ficam soltas no site (só pela /api/banco)', async () => {
    return !fs.existsSync(path.join(SITE, 'bancos')) && !fs.existsSync(path.join(SITE, 'apostilas')) ? true : 'dist-site ainda tem bancos/ ou apostilas/';
  });
  await t('Senha certa mas sem acesso pago: mostra "Acesso não ativo" e não carrega questões', async () => {
    await p.fill('#arc-senha', 'senha-certa'); await p.click('#arc-login button[type=submit]');
    await p.waitForFunction(() => /Acesso não ativo/.test(document.querySelector('#arc-login')?.textContent || ''), null, { timeout: 10000 });
    await p.click('#arc-verificar'); await p.waitForFunction(() => /Ainda não encontramos/.test(document.querySelector('#arc-msg')?.textContent || ''));
    return bancoPedidos.length === 0 ? true : 'pediu ' + bancoPedidos.length + ' arquivos de banco';
  });
  await t('Depois que o acesso é liberado, "verificar de novo" abre o app com os dados', async () => {
    await p.evaluate(() => window.__sb.liberar('miguel@exemplo.com'));
    await p.click('#arc-verificar');
    await p.waitForFunction(() => !document.querySelector('#arc-login') && window.__T?.S?.db && window.__T.S.respPronta && window.__T.S.bancos.length, null, { timeout: 15000 });
    return true;
  });
  await t('Depois de entrar pela tela de login, abre a página inicial (não o Resolver)', async () => {
    const r = await p.evaluate(() => [window.__T.S.view, location.hash]);
    return r[0] === 'inicio' && r[1] === '#inicio' ? true : JSON.stringify(r);
  });
  await t('Os 8 bancos chegam pela /api/banco com o login (index, leve e comentários)', async () => {
    await p.waitForFunction(() => window.__T.S.bancos.filter((b) => b.questoes?.length === 150).length >= 8, null, { timeout: 15000 });
    const tipos = new Set(bancoPedidos.map((x) => (x.p.endsWith('index.json') ? 'index' : x.p.includes('.leve.') ? 'leve' : x.p.includes('.detalhes.') ? 'detalhes' : 'outro')));
    const semLogin = bancoPedidos.filter((x) => x.auth !== 'Bearer tok').length;
    await p.waitForFunction(() => window.__T.S.bancos[0].questoes[0].raciocinio || window.__T.S.bancos[0].questoes[0].analise, null, { timeout: 15000 });
    return tipos.has('index') && tipos.has('leve') && tipos.has('detalhes') && !semLogin ? true : JSON.stringify({ tipos: [...tipos], semLogin });
  });

  await t('Lê as 1.500 respostas em páginas de no máximo 1.000', async () => {
    const [n, maior] = await p.evaluate(() => [window.__T.S.resp.size, window.__sb.maiorPagina]);
    return n === 1500 && maior === 1000 && maior <= 1000 ? true : `viu ${n}, maior página ${maior}`;
  });
  await t('Gravar uma resposta vai para o Supabase e aparece no app', async () => {
    await p.evaluate(() => window.__T.S.db.doc('respostas/teste__1').set({ banco: 'teste', n: 1, acertou: true, em: new Date().toISOString() }));
    await p.waitForFunction(() => window.__T.S.resp.has('teste__1'));
    return await p.evaluate(() => window.__sb.linhas.get('respostas/teste__1')?.dados?.banco === 'teste');
  });
  await t('Apagar remove do Supabase e do app', async () => {
    await p.evaluate(() => window.__T.S.db.doc('respostas/teste__1').delete());
    await p.waitForFunction(() => !window.__T.S.resp.has('teste__1'));
    return await p.evaluate(() => !window.__sb.linhas.has('respostas/teste__1'));
  });
  await t('Mudança feita em outro aparelho aparece ao voltar para a aba', async () => {
    await p.evaluate(() => { window.__sb.linhas.set('dias/2026-12-01', { colecao: 'dias', id: '2026-12-01', dados: { feitas: 7, certas: 5 } }); });
    await p.evaluate(() => { Date.now = ((n) => () => n() + 60000)(Date.now); Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForFunction(() => window.__T.S.dias?.get?.('2026-12-01')?.feitas === 7, null, { timeout: 5000 });
    return true;
  });
  await t('IA: gera JSON pela /api/ia com o login, mostra o progresso e soma o uso do mês', async () => {
    const r = await p.evaluate(async () => {
      const s = await window.claude.use('sample'); let partes = 0;
      const arr = await s.json('gere', { modelTier: 'complex', onText: () => partes++ });
      await new Promise((ok) => setTimeout(ok, 300));
      const uso = (await window.__T.S.db.doc('iauso/' + new Date().toISOString().slice(0, 7)).get()).data();
      return { g: arr[0]?.gabarito, partes, uso };
    });
    const ped = iaPedidos[iaPedidos.length - 1];
    return r.g === 'B' && r.partes > 3 && ped.auth === 'Bearer tok' && r.uso?.saida === 50 ? true : JSON.stringify({ r, auth: ped?.auth });
  });
  await t('IA: recusa vira erro com código "refused"', async () => {
    const c = await p.evaluate(async () => { try { await (await window.claude.use('sample')).json('RECUSE'); return 'sem erro'; } catch (e) { return e.code; } });
    return c === 'refused' ? true : c;
  });
  await t('Quiz de PDF e Engenharia Reversa ficam liberados (IA disponível)', async () => await p.evaluate(() => window.__T.GQ ? window.__T.GQ.sampleOk === true : true));
  await t('Arquivo enviado vai para o Storage', async () => {
    const id = await p.evaluate(async () => (await (await window.claude.use('assets')).upload(new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }))).id);
    return await p.evaluate((i) => window.__sb.arquivos.has(i), id);
  });
  await t('Aluno vê o saldo de créditos na Engenharia Reversa (R$ 15 por uso)', async () => {
    await p.evaluate(() => { const b = document.querySelector('#tab-iamspe'); if (b) b.click(); else window.__T.go?.('iamspe'); });
    await p.waitForSelector('#arc-creditos', { timeout: 8000 });
    const txt = await p.textContent('#arc-creditos');
    return /Seus créditos: 3/.test(txt) && /R\$ 15/.test(txt) ? true : txt;
  });
  await t('Aluno vê o saldo no Quiz de PDF (10 questões por crédito)', async () => {
    await p.evaluate(() => { const b = document.querySelector('#tab-pdfquiz') || [...document.querySelectorAll('.subtab,.tab')].find((x) => /Quiz de PDF/.test(x.textContent)); if (b) b.click(); });
    await p.waitForSelector('#arc-creditos-quiz', { state: 'attached', timeout: 8000 });
    const txt = await p.textContent('#arc-creditos-quiz');
    return /Seus créditos: 3 \+ 6 questões já pagas/.test(txt) && /gera 10 questões/.test(txt) ? true : txt;
  });
  await t('Ao recarregar a página continua logado', async () => {
    await p.reload(); await p.waitForFunction(() => window.__T?.S?.respPronta, null, { timeout: 15000 });
    return !(await p.$('#arc-login'));
  });
  await t('Botão Sair fica no canto superior direito, depois do contador do dia', async () => {
    const r = await p.evaluate(() => { const b = document.querySelector('#btn-sair'), d = document.querySelector('#dia-btn'); if (!b || b.hidden) return 'sem botão'; const rb = b.getBoundingClientRect(), rd = d.getBoundingClientRect(); return rb.left >= rd.right - 1 && rb.right <= innerWidth + 1 && rb.right > innerWidth - 80 && rb.top < 80 ? true : JSON.stringify({ rb, rd, w: innerWidth }); });
    return r;
  });
  await t('Sair pede confirmação, desloga e volta para a tela de entrar', async () => {
    let msg = ''; p.once('dialog', (d) => { msg = d.message(); d.accept(); });
    await p.click('#btn-sair');
    await p.waitForSelector('#arc-login', { timeout: 10000 });
    const sessao = await p.evaluate(() => sessionStorage.getItem('sb-falso'));
    return /Sair da conta miguel@exemplo\.com\?/.test(msg) && !sessao ? true : JSON.stringify({ msg, sessao });
  });
  res.push({ nome: 'A página abre sem erro de JavaScript', ok: !erros.length, erro: erros.join(' | ') });

  let falhas = 0;
  for (const x of res) { console.log(`${x.ok ? 'OK   ' : 'FALHOU'} ${x.nome}${x.ok ? '' : ' -> ' + x.erro}`); if (!x.ok) falhas++; }
  console.log(`\n${res.length - falhas} de ${res.length} testes do site passaram.`);
  await browser.close(); srv.close(); process.exit(falhas ? 1 : 0);
})();
