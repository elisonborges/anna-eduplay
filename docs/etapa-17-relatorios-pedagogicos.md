# Etapa 17 — relatórios pedagógicos

## Acesso e limites
GameLab → Portal → AnnA One → Relatórios pedagógicos. Exibe somente registros locais da conta/organização selecionada, com piloto exclusivo. Sem consultar histórico anônimo de terceiros, sem enviar dados novos para servidor ou Classroom, sem nota oficial. A troca de organização/sessão remove a projeção privada da página. Filtros de finalidade (operacional ou simulação), ambiente, situação, busca e período em horário de Brasília. O padrão é operacional e sessões encerradas; simulação é uma visão e um CSV separados.

## Fontes
- **CardScan:** sessões já existentes, integrais quando encerradas. Total previsto = cartões × questões. Cobertura = respostas efetivas / previstas. Acerto = corretas / respostas efetivas. Erros e ausências separados; zero denominador é "Sem base", nunca 0% inventado. Sessões abertas não fazem parte das métricas. Detalhamento por número da questão, sem cartão individual, nome, enunciado ou gabarito.
- **EduPlay Live:** após encerrar, anfitrião Master autorizado usa Guardar resumo anônimo. Nova autorização antes da gravação. O relatório guarda somente metadados de atividade, modo, finalidade, questões alcançadas, contagem, soma/média/mínimo/máximo dos pontos. Não guarda PIN, apelidos, ID de participante, respostas, lista de jogadores ou credencial. Repetição da mesma solicitação é idempotente; conflito preserva o registro original. A data é a do registro do resumo, não uma data de encerramento presumida. Encerramento antes da última questão claramente identificado; atingir a última questão não prova que todos responderam. Pontos ponderados não equivalem a percentual de acerto. Equipes e participações individuais não são somadas como alunos únicos.
- **Quiz Arena individual:** histórico anônimo no navegador em que foi jogado, acessível no próprio núcleo. Não é automaticamente associado à organização docente.
- **Stop Arena:** relatórios próprios. Interactive Games, Mission Lab, Interactive Lessons e Study Lab mantêm progresso local, sem rastreamento institucional adicional. Os links orientam aos ambientes de origem.
- **Classroom:** permanece a fonte única de turmas, entregas e avaliações/notas oficiais.

## Exportações
CSV de sessões e CSV de questões CardScan, filtrados; nomes, PIN e gabaritos não incluídos. Fórmulas de planilha escapadas; mantenha títulos e conteúdo sem dados pessoais. Não combine as duas finalidades. Resumos Live são locais, até 200; nenhuma remoção automática. Backups do acervo local incluem os campos existentes; a restauração histórica de quizzes não importa automaticamente relatórios Live. Para preservação/exportação institucional use o CSV, sem transferir credenciais ou dados de alunos.

## Validação
Testes isolados com sessões fictícias; 3 cartões, 2 questões: 4/6 respostas, 3 acertos, 1 erro, 2 ausências, cobertura 66,7%, acerto 75%. Live por simulação com encerramento e repetição de gravação. Filtros, CSV, troca de escopo, datas, seis resoluções e regressão completa. Sem mudança de API, Neon, permissões, dados de alunos ou custo. A homologação de uso em sala permanece pendente.
