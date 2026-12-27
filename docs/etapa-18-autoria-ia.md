# Etapa 18 — autoria assistida por IA

Piloto exclusivo AnnA One. O professor entra pelo Portal, seleciona organização autorizada e abre **Autoria com IA**. O recurso não concede acesso, não cria usuário, não publica atividade e não substitui nota ou conteúdo existente.

1. Escolha quiz, jogo (associação, memória ou classificação), missão prática com checklist, aula de leitura ou baralho de memória. Informe tema, disciplina, série, dificuldade, objetivo opcional e 2 a 5 itens.
2. Não informe dados pessoais, nomes de alunos, documentos, contatos, links, anexos ou materiais sensíveis. A geração direta exige consentimento explícito e autorização central e utiliza exclusivamente a configuração Gemini existente da AnnA Virtual. Um pedido, sem navegação/pesquisa, sem tentativas automáticas e com limites do Worker. Não há novo serviço contratado; a disponibilidade depende da cota/configuração existente.
3. Se o provedor estiver indisponível, prepare a instrução manual, copie para uma IA já autorizada pela instituição e cole o JSON para validação. O sistema não envia automaticamente informações a outra plataforma.
4. Confira o rascunho completo, inclusive as respostas sugeridas, adequação à série e correção factual. É possível ajustar o JSON e validar novamente. A confirmação de revisão é obrigatória; alterações invalidam a confirmação.
5. **Enviar rascunho ao editor** exige acesso confirmado e não sobrescreve rascunho anterior. Os cinco editores originais permanecem responsáveis por salvar, duplicar, arquivar, pré-visualizar e publicar. Nenhum conteúdo é cadastrado automaticamente. O professor pode acrescentar tipos mais complexos depois de abrir o editor.

A API /gamelab/ai/draft rejeita origem diferente, sessão ausente, organização fora do piloto, consentimento ausente, texto excessivo/identificadores óbvios, quantidade inválida e cota esgotada. O contrato aceita apenas campos conhecidos; nenhuma credencial, ID, link, HTML ou texto de participante é projetado. O campo livre não é uma ferramenta de anonimização: o professor precisa inserir apenas conteúdo genérico. A resposta da IA é uma proposta, não uma certificação de qualidade. A recuperação de rascunho nativo segue a política local existente.

Teste sintético com provider mockado, validação de cinco formatos, falha de cota, revisão obrigatória, bloqueio de rascunho existente, escopo, seis resoluções e regressões. Não envolve dados de alunos ou terceiros. Homologação escolar permanece pendente.
