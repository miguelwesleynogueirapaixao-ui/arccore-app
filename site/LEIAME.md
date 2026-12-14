# Site próprio do ARCCORE

O mesmo app do artifact, rodando fora do Claude. Nada do código do app (`src/`) muda: o site acrescenta uma "ponte" que
troca o que o Claude oferecia por serviços próprios.

| No artifact (Claude) | No site |
| --- | --- |
| Banco de dados do artifact | Tabela `docs` no **Supabase** (login por e-mail e senha; cada um só vê o que é seu) |
| IA do Claude (Quiz de PDF, Engenharia Reversa, Revisão rápida, Classificações) | `api/ia.js` na **Vercel**, com a chave da **Anthropic** guardada só no servidor |
| Arquivos (apostilas, PDFs, prints) | Balde `arquivos` no Storage do Supabase; `/_blob/<id>` redireciona para lá |
| Downloads | Download comum do navegador |

## Acesso pago

- Tabela `acessos` (parte 2 do `supabase.sql`): uma linha por e-mail com `ativo`, `validade`, `papel` e `plano`.
- Sem linha ativa, o site mostra "Acesso não ativo" (com botão de compra se `ARCCORE_COMPRA_URL` existir) e não baixa nada.
- Questões e apostilas não ficam soltas no site: saem só por `api/banco.js`, que confere login e acesso.
- Liberar alguém à mão: Supabase → Table Editor → `acessos` → Insert row (e-mail em minúsculas).

## Hotmart e créditos

- Webhook da Hotmart (versão 2) → `https://<site>/api/hotmart`. Confere o hottok.
- Produto de acesso: compra aprovada dá 12 meses (soma ao que faltava); reembolso ou chargeback bloqueia.
- Produtos de créditos: cada aprovação soma a quantidade; estorno tira o que sobrou. Tudo registrado em `vendas` e `movimentos`.
- Aluno: IA só na Engenharia Reversa e no Quiz de PDF, por créditos.
  - Engenharia Reversa: a 1ª etapa gasta 1 crédito (volta se falhar); as etapas seguintes valem por 6 h (até 8).
  - Quiz de PDF: 1 crédito vira 10 questões (cada lote conta no mínimo 3; lote que falha devolve as questões). A sobra fica guardada (movimentos `quiz`, `qz-N`, `qz+N`).
  - O texto do PDF vai para o cache da Anthropic entre os lotes (mais barato).
  - `GET /api/ia` devolve o saldo do aluno ({creditos, questoes}).
- Dono (`papel = admin`): tudo liberado, sem crédito.

## Painel do gestor (`/painel`)

Relatórios de desempenho para vender a turmas (faculdades, cursos). Abre em `https://<site>/painel`, com o mesmo login do app.

- **Dono** (`papel = admin` em `acessos`): vê todas as turmas e "Todos os assinantes"; em **Gerenciar turmas** cria turmas,
  cola os e-mails dos alunos e indica os **gestores** (quem pode ver os relatórios daquela turma).
- **Gestor** (e-mail em `turma_gestores`): vê só as turmas dele, sem mudar nada. Precisa de uma conta no site com esse e-mail
  (Supabase → Authentication → Add user, ou "Primeiro acesso"); não precisa de acesso pago.
- **Relatório da turma**: alunos, quem estudou nos últimos 7 dias, questões, acerto (geral e na 1ª tentativa), tempo de estudo,
  evolução por semana, desempenho por banco, temas que a turma mais erra e mais acerta, lista de alunos com situação
  ("Sem estudar há N dias", "Acerto abaixo de 60%", "Ainda não começou"). Baixar planilha (CSV para Excel) e Imprimir/PDF.
- **Relatório individual**: os mesmos números do aluno ao lado da média da turma, constância dos últimos 60 dias,
  evolução por semana, desempenho por banco (traço = média da turma) e temas a reforçar.
- Período: 30 dias, 90 dias, 1 ano ou tudo.
- De onde vêm os números: `dias/<dia>` (questões resolvidas, certas e tempo, todas as tentativas) e `respostas` (a última resposta
  de cada questão: questões diferentes, acerto de primeira, temas). As questões geradas por IA aparecem juntas como "Quiz de PDF" e
  "Engenharia Reversa".
- Tabelas `turmas`, `turma_alunos`, `turma_gestores` e funções `painel_docs`/`painel_contas` (parte 4 do `supabase.sql`):
  só o servidor (chave secreta) lê e grava. Arquivos: `api/painel.js`, `api/_relatorio.js`, `site/publico/painel.*`.

## Arquivos

- `site/publico/adaptador.js` — a ponte e a tela de login.
- `site/publico/vendor/supabase.js` — biblioteca oficial do Supabase (versão fixa, servida pelo próprio site).
- `site/montar-site.mjs` — monta `dist-site/` (a Vercel roda isso a cada commit).
- `site/supabase.sql` — cria a tabela, as regras de acesso e o balde de arquivos. Rodar uma vez no SQL Editor do Supabase.
- `api/ia.js`, `api/banco.js`, `api/blob.js` e `api/_acesso.js` — funções do servidor.
- `vercel.json` — diz à Vercel como montar e publicar.

## Variáveis na Vercel (Settings → Environment Variables)

| Nome | O que é | Secreta? |
| --- | --- | --- |
| `SUPABASE_URL` | Project URL do Supabase (`https://xxxx.supabase.co`) | não |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key do Supabase (`sb_publishable_...`) | não |
| `ANTHROPIC_API_KEY` | Chave da API da Anthropic (`sk-ant-...`) | **sim** |
| `ARCCORE_EMAILS` | E-mails que podem usar a IA enquanto não houver limite por aluno (separados por vírgula) | não |
| `ARCCORE_COMPRA_URL` | Opcional. Link da página de compra mostrado a quem não tem acesso | não |
| `SUPABASE_SECRET_KEY` | Secret key do Supabase (`sb_secret_...`), para o servidor gravar acessos e créditos | **sim** |
| `HOTMART_HOTTOK` | Hottok da Hotmart (Ferramentas → Webhook) | **sim** |
| `ARCCORE_HOTMART_ACESSO` | Id do produto da Hotmart que dá 12 meses de acesso | não |
| `ARCCORE_HOTMART_CREDITOS` | Produtos de créditos: `id=quantidade`, separados por vírgula | não |
| `ARCCORE_CREDITOS_URL` | Link de compra de créditos mostrado na Engenharia Reversa | não |
| `ARCCORE_PRECO_CREDITO` | Preço mostrado por crédito (padrão `15`) | não |
| `ARCCORE_MODELO_ALUNO` | Opcional. Modelo da IA para alunos (padrão: o mesmo do dono) | não |
| `ARCCORE_MODELO` | Opcional. Padrão `claude-opus-5-5` | não |
| `ARCCORE_ESFORCO` | Opcional. `low`, `medium` (padrão) ou `high` | não |

## Uso da IA

Cada chamada soma os tokens do mês no documento `iauso/<AAAA-MM>` (coleção do próprio app), para acompanhar o custo.

## Testar

`python3 ferramentas/verificar.py` também monta o site e roda `ferramentas/testes/site_teste.js`, que usa um Supabase falso
(`ferramentas/testes/supabase_falso.js`) e uma IA falsa, e `ferramentas/testes/api_teste.mjs`, que testa quem o servidor deixa passar.
