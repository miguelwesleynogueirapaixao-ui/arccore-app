// Função do servidor (Vercel) que gera texto com o Claude para o Quiz de PDF, a Engenharia Reversa,
// a Revisão rápida e a importação de Classificações. A chave da Anthropic fica só aqui, no servidor.
// Só atende quem está logado e com acesso ativo. Dono: tudo, sem limite. Aluno, por créditos:
//   Engenharia Reversa: 1 crédito por uso. Quiz de PDF: 1 crédito a cada 10 questões. O resto da IA fica só para o dono.
// GET devolve o saldo do aluno: {creditos, questoes}.
// Resposta: uma linha JSON por evento -> {"t":"pedaço de texto"} ... {"fim":true,"uso":{...}} ou {"erro":"codigo","mensagem":"..."}
import Anthropic from '@anthropic-ai/sdk';
import { quemEsta } from './_acesso.js';
import { rest, moverCreditos, temChaveSecreta } from './_servidor.js';

const MODELO = process.env.ARCCORE_MODELO || 'claude-opus-5-5';
const ESFORCO = process.env.ARCCORE_ESFORCO || 'medium';
const PRECO = process.env.ARCCORE_PRECO_CREDITO || '15';
const MODELO_ALUNO = process.env.ARCCORE_MODELO_ALUNO || MODELO;
const MARCA_ENGENHARIA = 'ARCCORE — IAMSPE ENGINE';   // todo pedido da Engenharia Reversa começa com o prompt fixo
const MARCA_INICIO = 'Nesta ETAPA 1 de 3';            // só a 1ª etapa (análise + matriz) gasta 1 crédito
const JANELA_HORAS = 6;                                // as etapas seguintes (e "Completar") valem por 6 h após gastar o crédito
const ETAPAS_POR_USO = 8;                              // 3 grupos + revisão + novas tentativas e "Completar"
const MARCAS_QUIZ = ['Você é professor titular de Cirurgia, especialista na elaboração de questões', 'você é um professor titular de cirurgia']; // todo lote do Quiz de PDF começa com o prompt fixo (atual e o anterior)
const QUESTOES_POR_CREDITO = 10;
const MIN_POR_LOTE = 3;                                 // cada chamada do Quiz conta pelo menos 3 questões (o lote normal é 3 ou 4)
const MAX_PROMPT_ALUNO = 240000;                        // o Quiz manda até 190 mil caracteres do PDF por lote
const CORTE_CACHE = '\n\n=== TAREFA DESTA ETAPA';         // prompt + PDF se repetem entre os lotes: vão para o cache
const falha = (res, status, erro, mensagem) => res.status(status).json({ erro, mensagem });

function codigoDoErro(e) {
  if (e instanceof Anthropic.APIUserAbortError) return ['cancelled', 'cancelado'];
  const st = e?.status, msg = String(e?.message || '');
  if (st === 400 && /too long|too many tokens|exceeds/i.test(msg)) return ['prompt_too_large', 'O texto enviado é grande demais.'];
  if (st === 400 && /image/i.test(msg)) return ['image_rejected', 'A imagem não foi aceita.'];
  if (st === 400) return ['invalid_request', msg.slice(0, 300)];
  if (st === 401 || st === 403) return ['api_key', 'A chave da Anthropic no servidor não foi aceita.'];
  if (st === 402 || /credit balance/i.test(msg)) return ['api_sem_credito', 'Acabaram os créditos da conta da Anthropic do ARCCORE. Avise o suporte.'];
  return ['upstream_error', msg.slice(0, 300) || 'falha temporária'];
}

// Questões de Quiz de PDF que o aluno ainda tem: 10 por crédito gasto ("quiz"), menos as usadas ("qz-N"), mais as devolvidas ("qz+N").
async function questoesRestantes(email) {
  const movs = await rest(`movimentos?email=eq.${encodeURIComponent(email)}&motivo=like.q*&select=motivo`);
  let n = 0;
  for (const { motivo } of movs) {
    if (motivo === 'quiz') n += QUESTOES_POR_CREDITO;
    else { const m = /^qz([+-]\d+)$/.exec(motivo); if (m) n += Number(m[1]); }
  }
  return n;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const u = await quemEsta(req).catch(() => null);
    if (!u) { res.status(401).json({ erro: 'unauthorized' }); return; }
    if (!temChaveSecreta()) { res.status(200).json({ creditos: null, questoes: null }); return; }
    const [c, questoes] = await Promise.all([rest(`creditos?email=eq.${encodeURIComponent(u.email)}&select=saldo`), questoesRestantes(u.email)]);
    res.setHeader('cache-control', 'no-store');
    res.status(200).json({ creditos: c[0]?.saldo ?? 0, questoes, admin: !!u.admin, preco: PRECO, questoesPorCredito: QUESTOES_POR_CREDITO });
    return;
  }
  if (req.method !== 'POST') { res.status(405).json({ erro: 'metodo' }); return; }
  if (!process.env.ANTHROPIC_API_KEY) { res.status(503).json({ erro: 'api_key', mensagem: 'Falta a chave da Anthropic na Vercel.' }); return; }
  const u = await quemEsta(req).catch(() => null);
  if (!u) { res.status(401).json({ erro: 'unauthorized', mensagem: 'Entre no site de novo.' }); return; }
  if (!u.ativo) { falha(res, 403, 'sem_acesso', 'Seu acesso não está ativo.'); return; }
  const { prompt, imagens = [] } = req.body || {};
  if (typeof prompt !== 'string' || !prompt.trim()) { falha(res, 400, 'invalid_request', 'pedido vazio'); return; }

  // Dono (papel admin, ou e-mail em ARCCORE_EMAILS) usa tudo sem limite. Aluno: só a Engenharia Reversa, por créditos.
  const extras = String(process.env.ARCCORE_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
  const livre = u.admin || extras.includes(u.email);
  let gastou = false, questoesUsadas = 0;
  if (!livre) {
    const engenharia = prompt.startsWith(MARCA_ENGENHARIA), quiz = MARCAS_QUIZ.some((m) => prompt.startsWith(m));
    if (!engenharia && !quiz) { falha(res, 403, 'so_engenharia', 'No seu plano, a IA está disponível na Engenharia Reversa e no Quiz de PDF.'); return; }
    if (prompt.length > MAX_PROMPT_ALUNO) { falha(res, 413, 'prompt_too_large', 'O texto enviado é grande demais.'); return; }
    if (!temChaveSecreta()) { falha(res, 503, 'upstream_error', 'Créditos indisponíveis no momento. Tente mais tarde.'); return; }
    if (quiz) {
      const k = Number(/Crie exatamente (\d+) quest/.exec(prompt)?.[1]);
      if (!(k >= 1 && k <= 10)) { falha(res, 400, 'invalid_request', 'Pedido do Quiz de PDF fora do formato.'); return; }
      const conta = Math.max(k, MIN_POR_LOTE);
      if (await questoesRestantes(u.email) < conta) {
        const saldo = await moverCreditos(u.email, -1, 'quiz');
        if (saldo === -1) { falha(res, 402, 'sem_credito', `Seus créditos acabaram. No Quiz de PDF, 1 crédito (R$ ${PRECO}) gera ${QUESTOES_POR_CREDITO} questões. As questões prontas foram salvas: compre créditos e use "Completar".`); return; }
      }
      await moverCreditos(u.email, 0, 'qz-' + conta);
      questoesUsadas = conta;
    } else if (prompt.includes(MARCA_INICIO)) {
      const saldo = await moverCreditos(u.email, -1, 'uso');
      if (saldo === -1) { falha(res, 402, 'sem_credito', 'Você não tem créditos. Cada uso da Engenharia Reversa custa 1 crédito (R$ ' + PRECO + ').'); return; }
      gastou = true;
    } else {
      const desde = new Date(Date.now() - JANELA_HORAS * 3600e3).toISOString();
      const movs = await rest(`movimentos?email=eq.${encodeURIComponent(u.email)}&motivo=in.(uso,etapa)&em=gte.${encodeURIComponent(desde)}&select=motivo`);
      const usos = movs.filter((m) => m.motivo === 'uso').length, etapas = movs.length - usos;
      if (!usos || etapas >= ETAPAS_POR_USO * usos) { falha(res, 402, 'sem_credito', 'Esta etapa precisa de um uso ativo da Engenharia Reversa (válido por 6 horas). Gere de novo com 1 crédito.'); return; }
      await moverCreditos(u.email, 0, 'etapa');
    }
  }
  const devolver = async () => {
    if (gastou) { gastou = false; await moverCreditos(u.email, 1, 'devolucao').catch(() => {}); }
    if (questoesUsadas) { const n = questoesUsadas; questoesUsadas = 0; await moverCreditos(u.email, 0, 'qz+' + n).catch(() => {}); }
  };

  const conteudo = [
    ...imagens.slice(0, 10).map((im) => (im.url
      ? { type: 'image', source: { type: 'url', url: im.url } }
      : { type: 'image', source: { type: 'base64', media_type: im.tipo || 'image/png', data: im.dados } })),
    ...(prompt.includes(CORTE_CACHE)
      ? [{ type: 'text', text: prompt.slice(0, prompt.indexOf(CORTE_CACHE)), cache_control: { type: 'ephemeral' } }, { type: 'text', text: prompt.slice(prompt.indexOf(CORTE_CACHE)) }]
      : [{ type: 'text', text: prompt }]),
  ];

  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const linha = (o) => res.write(JSON.stringify(o) + '\n');
  const ctrl = new AbortController();
  res.on('close', () => { if (!res.writableEnded) ctrl.abort(); });
  try {
    const cliente = new Anthropic({ maxRetries: 2 });
    const stream = cliente.beta.messages.stream({
      model: livre ? MODELO : MODELO_ALUNO,
      max_tokens: 64000,
      output_config: { effort: ESFORCO },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: conteudo }],
    }, { signal: ctrl.signal });
    stream.on('text', (t) => linha({ t }));
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') { await devolver(); linha({ erro: 'refused', mensagem: final.stop_details?.explanation || 'recusado' }); }
    else if (final.stop_reason === 'max_tokens') { await devolver(); linha({ erro: 'invalid_json', mensagem: 'A resposta passou do tamanho máximo.' }); }
    else linha({ fim: true, modelo: final.model, uso: final.usage });
  } catch (e) {
    const [erro, mensagem] = codigoDoErro(e);
    await devolver(); // a 1ª etapa falhou: o crédito volta
    if (erro !== 'cancelled') console.error('[ia]', e?.status, e?.message);
    linha({ erro, mensagem });
  }
  res.end();
}
