// Monta o site próprio em dist-site/ (é o que a Vercel roda a cada commit).
// Junta src/ na ordem de src/ordem.txt, como o ferramentas/montar.py (os bancos saem pela /api/banco, não ficam soltos no site)
// e acrescenta no topo da página o login e a "ponte" (site/publico/adaptador.js) que troca o Claude pelo Supabase e pela /api/ia.
// Precisa das variáveis SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY (na Vercel: Settings > Environment Variables).
// Uso local: SUPABASE_URL=... SUPABASE_PUBLISHABLE_KEY=... node site/montar-site.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = path.join(RAIZ, 'dist-site');
const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const chave = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !chave) {
  console.error('Faltam SUPABASE_URL (https://xxxx.supabase.co) e SUPABASE_PUBLISHABLE_KEY nas variáveis de ambiente.');
  process.exit(1);
}
if (/^sb_secret_|service_role/.test(chave)) { console.error('SUPABASE_PUBLISHABLE_KEY recebeu a chave SECRETA. Use a publishable.'); process.exit(1); }

fs.rmSync(SAIDA, { recursive: true, force: true });
fs.mkdirSync(SAIDA, { recursive: true });

// 1) página
const ordem = fs.readFileSync(path.join(RAIZ, 'src', 'ordem.txt'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
const app = ordem.map((p) => fs.readFileSync(path.join(RAIZ, 'src', p), 'utf8')).join('\n');
const topo = `<!DOCTYPE html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1f7a5a">
<link rel="icon" href="/icone.svg" type="image/svg+xml">
<script src="/vendor/supabase.js"></script>
<script>window.ARCCORE_SITE = ${JSON.stringify({ url, key: chave, compra: (process.env.ARCCORE_COMPRA_URL || '').trim(), creditos: (process.env.ARCCORE_CREDITOS_URL || '').trim(), preco: (process.env.ARCCORE_PRECO_CREDITO || '15').trim() })};</script>
<script src="/adaptador.js"></script>
`;
fs.writeFileSync(path.join(SAIDA, 'index.html'), topo + app);

// 2) as questões e as apostilas NÃO vão para dist-site: só saem pela /api/banco, para quem tem acesso ativo.
const idx = JSON.parse(fs.readFileSync(path.join(RAIZ, 'bancos', 'index.json'), 'utf8'));

// 3) arquivos do site (adaptador, supabase-js, ícone)
fs.cpSync(path.join(RAIZ, 'site', 'publico'), SAIDA, { recursive: true });
// 4) configuração pública (URL e chave publishable do Supabase) para o painel do gestor (/painel)
fs.writeFileSync(path.join(SAIDA, 'config.js'), `window.ARCCORE_SITE = ${JSON.stringify({ url, key: chave })};\n`);
console.log(`site montado em dist-site/ (${idx.bancos.length} bancos, página com ${Math.round(Buffer.byteLength(topo + app) / 1024)} KB)`);
