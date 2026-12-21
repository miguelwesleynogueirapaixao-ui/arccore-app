// Entrega as questões e as apostilas só para quem está logado e com acesso ativo.
// O app pede /bancos/... e /apostilas/...; o adaptador do site troca isso por /api/banco?p=<caminho> com o login.
// Imagens das questões: bancos/img/<banco>/<n>.jpg|png.
// Bancos: bancos/index.json, bancos/<id>.json (completo), bancos/<id>.leve.json e bancos/<id>.detalhes.json
// (as duas partes são geradas aqui a partir do completo, como o ferramentas/montar.py faz).
import fs from 'node:fs'; import path from 'node:path';
import { quemEsta } from './_acesso.js';

const RAIZ = process.cwd();
const DETALHES = ['raciocinio', 'analise', 'perola', 'resumo', 'apostila', 'evidencias', 'pegadinhas'];
const memoria = new Map();
const ler = (rel) => { if (!memoria.has(rel)) memoria.set(rel, JSON.parse(fs.readFileSync(path.join(RAIZ, rel), 'utf8'))); return memoria.get(rel); };

export function conteudo(p) {
  if (p === 'bancos/index.json') {
    const idx = structuredClone(ler('bancos/index.json'));
    for (const b of idx.bancos) { b.leve = `bancos/${b.id}.leve.json`; b.detalhes = `bancos/${b.id}.detalhes.json`; }
    return { tipo: 'application/json; charset=utf-8', corpo: JSON.stringify(idx) };
  }
  let m = p.match(/^bancos\/([a-z0-9-]+)(\.leve|\.detalhes)?\.json$/);
  if (m) {
    const b = ler('bancos/index.json').bancos.find((x) => x.id === m[1]);
    if (!b) return null;
    const qs = ler(b.arquivo);
    const dados = !m[2] ? qs
      : m[2] === '.leve' ? qs.map((q) => Object.fromEntries(Object.entries(q).filter(([k]) => !DETALHES.includes(k))))
      : qs.map((q) => ({ n: q.n, ...Object.fromEntries(DETALHES.filter((k) => k in q).map((k) => [k, q[k]])) }));
    return { tipo: 'application/json; charset=utf-8', corpo: JSON.stringify(dados) };
  }
  // v93: imagens das questões (banco Cirurgia ilustrada): bancos/img/<banco>/<n>.jpg|png
  m = p.match(/^bancos\/img\/([a-z0-9-]+)\/(\d+)\.(jpg|png)$/);
  if (m) {
    const f = path.join(RAIZ, 'bancos', 'img', m[1], m[2] + '.' + m[3]);
    if (!fs.existsSync(f)) return null;
    return { tipo: m[3] === 'png' ? 'image/png' : 'image/jpeg', corpo: fs.readFileSync(f) };
  }
  m = p.match(/^apostilas\/([a-z0-9-]+)\.pdf$/);
  if (m) {
    const f = path.join(RAIZ, 'apostilas', m[1] + '.pdf');
    if (!fs.existsSync(f)) return null;
    return { tipo: 'application/pdf', corpo: fs.readFileSync(f) };
  }
  return null;
}

export default async function handler(req, res) {
  const p = String(req.query.p || '');
  const c = conteudo(p);
  if (!c) { res.status(404).json({ erro: 'nao_encontrado' }); return; }
  const q = await quemEsta(req).catch(() => null);
  if (!q) { res.status(401).json({ erro: 'unauthorized', mensagem: 'Entre no site de novo.' }); return; }
  if (!q.ativo) { res.status(403).json({ erro: 'sem_acesso', mensagem: 'Seu acesso não está ativo.' }); return; }
  res.setHeader('content-type', c.tipo);
  res.setHeader('cache-control', 'private, max-age=600');
  res.status(200).send(c.corpo);
}
