# Integração EduPlay → Classroom — r13

Jogos, Mission Lab, Interactive Lessons e Study Lab oferecem **Vincular ao Classroom** junto ao link revogável. Links portáteis não revogáveis de jogos não são aceitos. Quiz Arena mantém a cópia de quiz existente; CardScan permanece operação local mediada pelo professor.

O GameLab abre a ponte do Classroom com nonce aleatório. Origem, janela e nonce são verificados e somente o link e a organização de origem são transferidos. O docente seleciona uma aula autorizada, pode conferir título, versão e validade ou colar o link manualmente. O Classroom verifica a sessão Portal, instituição e atribuição docente. A API consulta a rota autenticada /inspect do Worker EduPlay com a instituição e o mesmo token de sessão; o Worker fornece apenas metadados da publicação ativa na organização, ao autor ou Master. Respostas e notas de estudantes não são transferidas.

O vínculo utiliza a tabela de recursos existente, sem migração, com prevenção de duplicidade concorrente, prazo compatível com a validade e rascunho não visível por padrão. A administração libera explicitamente aos matriculados. Quem recebe o link pode encaminhá-lo; a revogação no GameLab bloqueia novos acessos, a retirada no Classroom remove a atividade da visão dos alunos. Nenhuma ação revoga a outra automaticamente. Não há lançamento automático de nota; entregas e avaliação oficial permanecem no Classroom. Piloto exclusivo AnnA One.

Testes isolados de origem/organização, autor e Master, revogação/expiração, links inválidos, duplicidade e acesso estudante. Aceite institucional de turmas reais, laboratório Full/Lite e integração automática de resultados são etapas próprias.
