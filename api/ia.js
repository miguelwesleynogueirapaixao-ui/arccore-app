// Função do servidor (Vercel) que gera texto com o Claude para o Quiz de PDF, a Engenharia Reversa,
// a Revisão rápida e a importação de Classificações. A chave da Anthropic fica só aqui, no servidor.
// Só atende quem está logado no site (token do Supabase) e, se ARCCORE_EMAILS estiver definida, só esses e-mails.
// Resposta: uma linha JSON por evento -> {"t":"pedaço de texto"} ... {"fim":true,"uso":{...}} ou {"erro":"codigo","mensagem":"..."}
import Anthropic from '@anthropic-ai/sdk';

const MODELO = process.env.ARCCORE_MODELO || 'claude-opus-5-5';
const ESFORCO = process.env.ARCCORE_ESFORCO || 'medium';

async function quemEsta(req) {
  const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!tok) return null;
  const r = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${tok}` } });
  if (!r.ok) return null;
  return r.json();
}

function codigoDoErro(e) {
  if (e instanceof Anthropic.APIUserAbortError) return ['cancelled', 'cancelado'];
  const st = e?.status, msg = String(e?.message || '');
  if (st === 400 && /too long|too many tokens|exceeds/i.test(msg)) return ['prompt_too_large', 'O texto enviado é grande demais.'];
  if (st === 400 && /image/i.test(msg)) return ['image_rejected', 'A imagem não foi aceita.'];
  if (st === 400) return ['invalid_request', msg.slice(0, 300)];
  if (st === 401 || st === 403) return ['api_key', 'A chave da Anthropic no servidor não foi aceita.'];
  if (st === 402 || /credit balance/i.test(msg)) return ['sem_credito', 'Acabaram os créditos da conta da Anthropic.'];
  return ['upstream_error', msg.slice(0, 300) || 'falha temporária'];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ erro: 'metodo' }); return; }
  if (!process.env.ANTHROPIC_API_KEY) { res.status(503).json({ erro: 'api_key', mensagem: 'Falta a chave da Anthropic na Vercel.' }); return; }
  const u = await quemEsta(req).catch(() => null);
  if (!u?.email) { res.status(401).json({ erro: 'unauthorized', mensagem: 'Entre no site de novo.' }); return; }
  const permitidos = String(process.env.ARCCORE_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (permitidos.length && !permitidos.includes(u.email.toLowerCase())) { res.status(403).json({ erro: 'unauthorized', mensagem: 'Este e-mail não pode usar a IA.' }); return; }

  const { prompt, imagens = [] } = req.body || {};
  if (typeof prompt !== 'string' || !prompt.trim()) { res.status(400).json({ erro: 'invalid_request', mensagem: 'pedido vazio' }); return; }
  const conteudo = [
    ...imagens.slice(0, 10).map((im) => (im.url
      ? { type: 'image', source: { type: 'url', url: im.url } }
      : { type: 'image', source: { type: 'base64', media_type: im.tipo || 'image/png', data: im.dados } })),
    { type: 'text', text: prompt },
  ];

  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const linha = (o) => res.write(JSON.stringify(o) + '\n');
  const ctrl = new AbortController();
  res.on('close', () => { if (!res.writableEnded) ctrl.abort(); });
  try {
    const cliente = new Anthropic({ maxRetries: 2 });
    const stream = cliente.beta.messages.stream({
      model: MODELO,
      max_tokens: 64000,
      output_config: { effort: ESFORCO },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: conteudo }],
    }, { signal: ctrl.signal });
    stream.on('text', (t) => linha({ t }));
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') linha({ erro: 'refused', mensagem: final.stop_details?.explanation || 'recusado' });
    else if (final.stop_reason === 'max_tokens') linha({ erro: 'invalid_json', mensagem: 'A resposta passou do tamanho máximo.' });
    else linha({ fim: true, modelo: final.model, uso: final.usage });
  } catch (e) {
    const [erro, mensagem] = codigoDoErro(e);
    if (erro !== 'cancelled') console.error('[ia]', e?.status, e?.message);
    linha({ erro, mensagem });
  }
  res.end();
}
