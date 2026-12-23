# ARCCORE R+ de Cirurgia

App de questões para R+ de Cirurgia: bancos de 150 questões comentadas, revisão espaçada, simulados, cronograma, flashcards dos erros e geração de questões por IA.

Hoje o app roda como um artifact do Claude (banco de dados e IA vêm do próprio Claude). Este repositório guarda o código-fonte e o histórico de cada versão.

## Como o código está organizado

| Pasta | O que tem |
| --- | --- |
| `src/pagina/` | O começo e o fim do HTML e a estrutura das telas |
| `src/estilos/estilo.css` | Todo o visual |
| `src/js/` | A lógica, um arquivo por parte do app (resolver, simulados, cronograma, IAMSPE...) |
| `src/ordem.txt` | A ordem em que as partes são juntadas |
| `bancos/` | As questões (um JSON por banco) e o `index.json` com a lista de bancos |
| `apostilas/` | PDFs teóricos ligados aos bancos |
| `ferramentas/` | `montar.py`, `validar_bancos.py`, os parsers de PDF e o prompt IAMSPE |
| `relatorio/` | Script do relatório semanal por e-mail |
| `site/`, `api/`, `vercel.json` | Site próprio (Vercel + Supabase), em construção ao lado do artifact. Ver `site/LEIAME.md` |

## Adicionar um banco novo

1. Salvar o JSON completo em `bancos/<id>.json` e acrescentar a entrada em `bancos/index.json` (`id`, `titulo`, `pdf`, `arquivo`, `total`).
2. Rodar `python3 ferramentas/verificar.py`. O `montar.py` gera sozinho, em `dist/bancos/`, a parte leve e a parte de comentários de cada banco e um `index.json` que aponta para elas.
3. Publicar `dist/index.html`, todo o `dist/bancos/` e o `bancos/<id>.json` completo (o app usa o completo como reserva).

Questões com imagem (banco Cirurgia ilustrada): cada questão tem `imagem: {arquivo: "bancos/img/<banco>/<n>.jpg", credito, tipo}`. O `montar.py` copia `bancos/img/` para `dist/bancos/img/`, então publicar o `dist/bancos/` inteiro já leva as imagens. Para somar um PDF novo: `python3 ferramentas/parsers/parser_cirurgia_ilustrada.py bancos/cirurgia-ilustrada.json bancos/img/cirurgia-ilustrada <PDF 1> <PDF 2> ...` (sempre todos, na ordem) e atualizar o `total` no `index.json`.

Banco Cirurgia Plástica (um PDF por capítulo do livro): `python3 ferramentas/parsers/parser_cirurgia_plastica.py bancos/cirurgia-plastica.json bancos/img/cirurgia-plastica <PDF cap. 1> <PDF cap. 2> ...` (precisa de `pip install pymupdf`; sempre todos os capítulos), atualizar o `total` no `index.json` e, se o capítulo tiver seções novas, dar nome a elas em `SECOES` no parser.

Se alguém publicar um `index.json` sem os campos `leve` e `detalhes`, o app continua funcionando: só abre mais devagar, porque baixa os bancos completos.

## Publicar uma versão nova

1. `python3 ferramentas/verificar.py` — confere os bancos, monta `dist/index.html`, checa a sintaxe e roda os testes automáticos. Só siga se terminar com **TUDO CERTO**.
2. Publicar `dist/index.html` (e `bancos/` ou `apostilas/` se mudaram) no artifact.
3. Registrar a mudança no `CHANGELOG.md` e fazer o commit.

Nunca edite `dist/index.html` direto: ele é refeito a partir de `src/` a cada montagem.

## Testes automáticos

Ficam em `ferramentas/testes/`. Eles abrem o app de verdade num Chrome sem janela, com o relógio parado em 13/12/2026, e conferem:

- revisão espaçada (cada degrau, chute, dúvida, dominada, respostas antigas);
- refazer no mesmo dia (não apaga o erro nem conta duas vezes);
- meta acumulada e "Colocar em dias";
- previsão de nota;
- cronograma (vencimentos, atrasos, adiamento, próximo tema);
- ordem mista de todos os bancos;
- mais de 1.000 respostas, Baixar backup e Restaurar backup;
- um banco de questões com defeito não derruba o app.

Quando mudar uma regra de propósito, atualize o teste correspondente em `ferramentas/testes/casos.js` no mesmo commit.
