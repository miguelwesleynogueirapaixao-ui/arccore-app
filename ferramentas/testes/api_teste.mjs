// Testa as funções do servidor (api/banco.js e api/ia.js) contra um Supabase falso local.
// Uso (na raiz): node ferramentas/testes/api_teste.mjs
import http from 'node:http';
const contas = { 'tok-ativo': { email: 'a@x.com', acesso: { ativo: true, papel: 'aluno' } }, 'tok-sem': { email: 'b@x.com', acesso: null },
  'tok-vencido': { email: 'c@x.com', acesso: { ativo: true, validade: '2020-01-01T00:00:00Z' } }, 'tok-bloqueado': { email: 'd@x.com', acesso: { ativo: false } } };
const srv = http.createServer((q, r) => {
  const c = contas[String(q.headers.authorization || '').replace('Bearer ', '')];
  if (!c) { r.writeHead(401); return r.end('{}'); }
  r.writeHead(200, { 'content-type': 'application/json' });
  r.end(JSON.stringify(q.url.startsWith('/auth/v1/user') ? { email: c.email } : c.acesso ? [c.acesso] : []));
}).listen(8798);
process.env.SUPABASE_URL = 'http://localhost:8798'; process.env.SUPABASE_PUBLISHABLE_KEY = 'k'; process.env.ANTHROPIC_API_KEY = 'x';
process.env.ARCCORE_EMAILS = 'outro@x.com';
const banco = (await import('../../api/banco.js')).default; const ia = (await import('../../api/ia.js')).default;
const chamar = async (fn, tok, query = {}, body = {}) => {
  const res = { s: 0, h: {}, corpo: '', status(c) { this.s = c; return this; }, json(o) { this.corpo = JSON.stringify(o); }, send(b) { this.corpo = b; },
    setHeader(k, v) { this.h[k] = v; }, writeHead(c) { this.s = c; }, write(x) { this.corpo += x; }, end() {}, on() {} };
  await fn({ method: 'POST', query, body, headers: tok ? { authorization: 'Bearer ' + tok } : {} }, res); return res;
};
const res = [];
const t = async (nome, fn) => { try { const x = await fn(); res.push([nome, x === true, x]); } catch (e) { res.push([nome, false, e.message]); } };
const P = { p: 'bancos/cirurgia-pancreas.leve.json' };
await t('Banco sem login → 401', async () => (await chamar(banco, null, P)).s === 401);
await t('Banco com login sem acesso → 403', async () => (await chamar(banco, 'tok-sem', P)).s === 403);
await t('Banco com acesso vencido → 403', async () => (await chamar(banco, 'tok-vencido', P)).s === 403);
await t('Banco com acesso bloqueado → 403', async () => (await chamar(banco, 'tok-bloqueado', P)).s === 403);
await t('Banco com acesso ativo → 200 com 150 questões sem comentários', async () => { const r = await chamar(banco, 'tok-ativo', P); const qs = JSON.parse(r.corpo); return r.s === 200 && qs.length === 150 && !qs[0].raciocinio || JSON.stringify([r.s, qs.length]); });
await t('Caminho fora da lista → 404 (não lê outros arquivos)', async () => (await chamar(banco, 'tok-ativo', { p: '../package.json' })).s === 404);
await t('Apostila com acesso ativo → PDF', async () => { const r = await chamar(banco, 'tok-ativo', { p: 'apostilas/cirurgia-vascular-2.pdf' }); return r.s === 200 && r.h['content-type'] === 'application/pdf'; });
await t('IA sem acesso → 403', async () => (await chamar(ia, 'tok-sem', {}, { prompt: 'x' })).s === 403);
await t('IA com acesso mas fora de ARCCORE_EMAILS → 403', async () => (await chamar(ia, 'tok-ativo', {}, { prompt: 'x' })).s === 403);
srv.close();
let f = 0; for (const [n, ok, x] of res) { console.log(`${ok ? 'OK   ' : 'FALHOU'} ${n}${ok ? '' : ' -> ' + x}`); if (!ok) f++; }
console.log(`\n${res.length - f} de ${res.length} testes do servidor passaram.`); process.exit(f ? 1 : 0);
