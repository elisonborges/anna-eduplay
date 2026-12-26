# Study Lab — r12b

Estudo individual com recuperação ativa, cartões de memória e questões de múltipla escolha ou verdadeiro/falso. Piloto exclusivo AnnA One, autoria no GameLab pelo Portal central. Até 40 baralhos privados por conta/organização e 30 cartões por baralho.

## Professor
1. Em GameLab selecione AnnA One. Abra Study Lab, Novo baralho ou Usar exemplo. Informe título, objetivo, disciplina e série.
2. Crie cartões de memória ou questões com explicação opcional; reutilize quizzes inteiros (até 30), verificações de aulas e questões do banco. A reutilização cria uma cópia; não muda o acervo de origem.
3. Salve, pré-visualize, exporte backup aditivo se desejar. Sincronize acervo, publique versão ativa por 1, 7, 30, 90, 180 ou 365 dias (90 por padrão; recomende 90 ou mais para estudar continuamente) e compartilhe link. Revogação é independente do arquivamento.
4. O link opaco identifica a versão do baralho. A nuvem não guarda o token em texto puro e o acesso autoral exige autorização central.

## Estudante
- Revise cartões previstos para hoje: primeiro os já estudados que precisam de revisão, depois os novos. Tente lembrar antes de revelar, autorrelate a lembrança ou responda a questão. Veja resposta e explicação.
- Lembrança/acerto agenda revisão em 1, 3, 7, 14 ou 30 dias conforme sequência de acertos. Erro/dúvida reinicia a sequência para revisão no mesmo dia. Uma sessão visita cada cartão devido no início uma vez; dúvidas permanecem para a próxima sessão.
- Pratique todos sem alterar a agenda. Volte ao resumo sem perder revisões registradas. Reabra o mesmo link no mesmo navegador para retomar as revisões pendentes; datas são DD/MM/AAAA com dia civil de Brasília. Progresso é local por link, não nota oficial nem registro pessoal institucional. Se outra aba atualizou o progresso, recarregue antes de registrar. O botão reiniciar exige confirmação.
- Demonstração pública sem conta; acesso ao link publicado e validade exigem internet. Não há cadastro de alunos, coleta de notas, ranking ou integração automática com Classroom. Em dispositivos compartilhados, o progresso corresponde ao navegador, não a cada aluno.

## Infraestrutura
Worker Live existente, Durable Object nomeado separado, nenhuma migração destrutiva, nenhum serviço adicional. A nuvem aparece apenas com health r12b. Regressões anteriores preservadas. Ajustes de tipagem no editor Cloudflare (TextDecoder e tipos dinâmicos de armazenamento) sem alteração de semântica. Dados reais permanecem intactos; testes usam fixtures e baralho sintético arquivado após revogação. Homologação física Full/Lite e integração institucional permanecem etapas próprias.
