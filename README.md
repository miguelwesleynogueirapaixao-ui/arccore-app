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

## Publicar uma versão nova

1. `python3 ferramentas/validar_bancos.py` (tem que terminar com 0 erros)
2. `python3 ferramentas/montar.py` (gera `dist/index.html`)
3. Publicar `dist/index.html` + `bancos/` + `apostilas/` no artifact
4. Registrar a mudança no `CHANGELOG.md` e fazer o commit

Nunca edite `dist/index.html` direto: ele é refeito a partir de `src/` a cada montagem.
