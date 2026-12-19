# Histórico de versões

Versões anteriores ao repositório, reconstruídas das anotações do projeto (resumo).

| Versão | Data | Mudança |
| --- | --- | --- |
| v81 | 2026-12-19 | Revisão do dia funciona como o Resolver (pedido do Miguel): marcar a alternativa não mostra mais a resposta; depois de marcar aparecem **Tenho certeza / Dúvida / Chutei** (atalhos J K L) e só ao escolher vêm o gabarito e o comentário, com "Sua certeza: ..." acima do veredito. Os outros simulados no modo tutor não mudam |
| v80 | 2026-12-19 | Revisão do dia sempre no **modo tutor** (pedido do Miguel): o cabeçalho passa a dizer "modo tutor" e uma revisão do dia salva de outro jeito reabre no modo tutor, sem limite de tempo |
| v79 | 2026-12-19 | **Revisão do dia** (pedido do Miguel): subtópico novo na aba Estudar, entre Resolver e Simulados. Um toque abre sozinho 20 questões em modo tutor (doc `simulados/sim-revd-AAAA-MM-DD`, a mesma o dia todo). Parte delas são questões cuja última resposta foi com dúvida ou no chute (chutes primeiro, depois as vistas há mais tempo): começa em 2 (10%) e sobe 1 a cada revisão do dia entregue, até 10 (50%). O resto firma todos os temas, um por tema, do tema visto há mais tempo (ou nunca visto) para o mais recente, inéditas primeiro. Na entrega, questão de dúvida/chute sem certeza marcada continua na fila. js/20c; 5 testes novos |
| site-7 | 2026-12-14 | **Tela de entrar com visual moderno** (pedido do Miguel): foto cirúrgica de fundo com véu verde, logo do bisturi, chamada e 3 destaques do produto à esquerda (no celular só a marca e a chamada), cartão de vidro fosco com ícones nos campos, botão de mostrar senha e animação de entrada. Vale também para "Acesso não ativo" e "Senha nova". Ids dos campos mantidos |
| v76 | 2026-12-15 | No celular, a barra **Certeza / Dúvida / Chute** volta a ficar presa no rodapé da tela (desde a v71 o vidro fosco da folha da questão a prendia dentro da folha, por cima das alternativas; vale também para Simulados). **Voltar para Quiz de PDF** vira botão com ícone numa linha só (no celular, em linha própria acima das abas) |
| v74 | 2026-12-14 | Texto do ícone do banco considera também a apostila anexada pelo usuário (antes dizia "ainda não há" em Cólon e Reto e Estômago, que têm PDF anexado); a tela inicial se refaz quando as apostilas anexadas chegam. 1 teste novo |
| v73 | 2026-12-14 | Ícone de cada subespecialidade vira botão que **abre a apostila** daquele banco (pedido do Miguel); banco sem apostila abre a aba Apostilas nele, com a opção de anexar um PDF. 1 teste novo |
| v72 | 2026-12-14 | **Capa e ícone por subespecialidade** (pedido do Miguel, aprovado após simulação de antes e depois): cada cartão de banco ganhou foto de capa (Unsplash, uso comercial liberado, em `estilos/capas.css`) e ícone próprio na cor do banco (`ICONE_BANCO` em js/04); bancos sem foto (Quiz de PDF etc.) mostram um ícone genérico |
| v71 | 2026-12-14 | **Visual moderno** (pedido do Miguel, após auditoria visual): fotografia real no fundo (Unsplash, licença gratuita com uso comercial; uma para o tema escuro, outra para o claro, em `estilos/fotos.css`) com véu e desfoque por tela, mais suave no Resolver e desligada no modo foco e no leitor; cartões de vidro fosco; ícones em todas as abas no computador e nas 13 sub-abas; faixas do início viram cartões com ícone e botões; painel Hoje em 4 cartões com ícone; números em Plex Sans; alternativa errada mais leve; topo enxuto no celular. `html[data-view]` marca a tela aberta |
| site-6 | 2026-12-14 | **Painel do gestor** em `/painel` (pedido do Miguel, para vender a faculdades): turmas com alunos e gestores; o dono vê tudo e monta as turmas, o gestor indicado vê só as turmas dele. Relatório da turma (resumo, evolução semanal, por banco, temas mais errados, alunos que precisam de atenção, planilha CSV, imprimir/PDF) e relatório individual (comparação com a média da turma, constância de 60 dias, temas a reforçar). SQL parte 4 (`turmas`, `turma_alunos`, `turma_gestores`, `painel_docs`, `painel_contas`); `api/painel.js` e `api/_relatorio.js`; 18 testes novos |
| site-5 | 2026-12-14 | Botão **Sair** no canto superior esquerdo, antes da logo (pedido do Miguel): pede confirmação com o e-mail da conta, desloga e volta para a tela de entrar; no celular aparece só o ícone; escondido no artifact (lá não há login) e nos modos foco/leitura. 1 teste novo do app e 2 do site |
| v70 | 2026-12-13 | Simulados (pedido do Miguel): modos renomeados para **Padrão** (como na prova, correção no fim) e **Tutor** (gabarito e comentário aparecem assim que marca, sem clicar em Ver resposta); Refazer erradas e Simulado do dia pedem o modo antes de começar. Correção: as questões abertas na correção do simulado fechavam sozinhas porque a tela era refeita quando as respostas eram gravadas logo após a entrega; agora continuam abertas e a rolagem fica no lugar. 3 testes novos |
| v69 | 2026-12-13 | Simulado do dia (pedido do Miguel): 5 questões sorteadas de cada banco revisado (8 bancos = 40), sem Engenharia Reversa nem Quiz de PDF; sorteio com a data como semente, então é o mesmo o dia todo e em qualquer aparelho; doc `simulados/sim-dia-AAAA-MM-DD`; faixa na tela inicial e cartão no topo de Simulados (real com 2 min/questão ou modo estudo); 3 testes novos |
| v68 | 2026-12-13 | Engenharia Reversa: "Dez flashcards de recuperação ativa" retirado do prompt fixo e da revisão (pedido do Miguel); revisões antigas não mostram mais esse bloco |
| v67 | 2026-12-13 | Flashcards retirados (pedido do Miguel): sem aba, sem link no painel Hoje e sem passo no plano da Prova; cartões já salvos continuam no banco e no backup; 1 teste novo |
| site-4 | 2026-12-13 | Quiz de PDF liberado para alunos por créditos (1 crédito = 10 questões, devolução se o lote falhar); saldo também na tela do Quiz; PDF no cache entre os lotes; 7 testes novos do servidor e 1 do site |
| site-3 | 2026-12-13 | Hotmart: webhook libera 12 meses de acesso e créditos da Engenharia Reversa (R$ 15 por uso), com reembolso/chargeback; alunos usam IA só na Engenharia Reversa; saldo de créditos na tela; grants no SQL; 15 testes novos do servidor e 1 do site |
| site-2 | 2026-12-13 | Acesso pago: tabela `acessos`, tela "Acesso não ativo", questões e apostilas só pela `api/banco` (com login e acesso), IA também exige acesso; "Esqueci minha senha"; 4 testes novos do site e 9 do servidor |
| site-1 | 2026-12-13 | Começo do site próprio (Fase 2), sem mexer no app nem no artifact: pasta `site/` com a ponte para Supabase (login, dados, arquivos) e a função `api/ia.js` (IA com a chave da Anthropic no servidor); `vercel.json`; `site/supabase.sql`; 13 testes do site com Supabase e IA falsos no `verificar.py` |
| v66 | 2026-12-13 | Aba IAMSPE renomeada para Engenharia Reversa (ids e dados internos mantidos como iamspe); a tela ganhou o mesmo cartão de banco da aba Bancos (Começar/Continuar, Sortear inéditas, Revisar erradas, Estatísticas) no Resolver normal; Simulados oferecem o banco como opção desmarcada; 7 testes novos |
| v65 | 2026-12-13 | Botão "Reportar erro" em cada questão (coleção reportes) e lista no Caderno; alternativas em ordem sorteada também na primeira vez (o gabarito 30 por letra deixa de ser pista); Estatísticas "Todos os bancos revisados" sem IAMSPE; 9 testes novos |
| v64 | 2026-12-13 | Abertura rápida: bancos divididos em parte leve (abre a tela) e comentários (chegam logo depois); redesenho agrupado por quadro; em 4G simulado a tela inicial caiu de 6,8 s para 2,7 s (3,3 s para 2,0 s com compressão); 7 testes novos |
| v63 | 2026-12-13 | Navegação em 5 grupos (Estudar, Revisar, Consultar, Gerar, Desempenho) com sub-abas; cada grupo lembra a última tela; barra do celular com 6 botões fixos; topo do computador numa linha só; passo novo no tour; 10 testes de navegação |
| v62 | 2026-12-13 | Falhas de gravação aparecem na tela e ficam registradas (33 pontos que eram calados); um banco de questões com defeito fica de fora sem derrubar o app; 48 testes automáticos e o comando `ferramentas/verificar.py` antes de publicar |
| v61 | 2026-12-13 | Respostas lidas em fatias (fim do teto de 1.000); aviso na tela quando uma leitura chega a 90% do teto; falhas de leitura não ficam mais silenciosas; botões Baixar backup e Restaurar backup no rodapé da home |
| v60 | 2026-12-13 | Estado em que o código entrou no repositório (dividido em partes, sem mudança de comportamento) |
| v59 | 2026-12 | Revisão do e-mail abre 10 questões direto |
| v58 | 2026-12-09 | Banco Cirurgia Torácica |
| v55 | 2026-12 | Aba IAMSPE |
| v52–v54 | 2026-12-06 | Simulado modo real/estudo; comentário logo abaixo das alternativas |
| v47 | 2026-12-04 | Revisão rápida em PDF |
| v46 | 2026-12-01 | Banco Uro-Oncologia |
| v42–v45 | 2026-11 | E-mail diário de revisão, cronômetro, tempo de uso |
| v40 | 2026-11-27 | Banco Vias Biliares |
| v38 | 2026-11-26 | Aba Cronograma |
| v37 | 2026-11-25 | Banco Tumores de Pele e Sarcomas |
| v33–v36 | 2026-11-20 | Recompensas, busca, contador do dia |
| v32 | 2026-11-20 | Abas Prova e Flashcards |
| v27–v29 | 2026-11-17 | Ponto fraco, Anatomia cirúrgica, Classificações |
| v20 | 2026-11-14 | Banco Pâncreas |
| v15 | 2026-11-02 | Quiz de PDF |
| v10 | 2026-10-31 | Onda 1 de ciência do aprendizado (ordem mista, SRS ampliado) |
| v1 | 2026-10-27 | Primeira versão: Vascular II, Cólon e Reto |
