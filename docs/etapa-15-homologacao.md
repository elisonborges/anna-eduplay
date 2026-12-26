# Etapa 15 — homologação técnica e matriz operacional

Data de referência: 26/12/2026. Piloto institucional exclusivo AnnA One, sem liberação de terceiros. 
O ciclo de teste usa dados sintéticos e armazenamento isolado; a homologação em laboratório, com estudantes e professores reais, permanece pendente. Nenhuma migração ou alteração de infraestrutura é necessária.

| Ambiente | Jornada coberta na regressão | Limite de aceitação |
|---|---|---|
| GameLab | Portal, seleção da organização, isolamento de acervo, importação idempotente, rascunho, banco de questões, arquivo/restauração, cópia de atividade | Professor/administrador real e política de backup da escola |
| Quiz Arena | Criação e reutilização, importação, treino/desafio, resultado, histórico, retomada e CSV | Resultado local; não é nota oficial |
| EduPlay Live | Anfitrião autorizado, PIN, participação, comando de sala, respostas únicas, revelação, reconexão, pontuação e encerramento | Rede escolar, projeção e capacidade simultânea real |
| Stop Arena | Individual, online e LAN, configuração, rodadas, validação, placar, controle autorizado, recuperação e encerramento | Rede física e servidor local |
| Interactive Games | Autoria de memória, associação e classificação, prévia, compartilhamento/revogação, resposta e revisão | Participação real |
| CardScan | Quiz, cartões numerados, detecção por imagem/câmera de teste, confirmação do professor, sessão e histórico | Impressora, cartões e câmera física |
| Mission Lab | Missões por etapas, reaproveitamento de quizzes e jogos, prévia, publicação, retomada e revogação | Participação real |
| Interactive Lessons | Leitura, exemplos, reflexão, quiz e jogo, apresentação, progressão/revisão, revogação | Participação real |
| Study Lab | Baralhos, reutilização, revisão espaçada, prática sem alterar agenda, progresso, revogação | Dispositivo compartilhado e acompanhamento pedagógico real |
| Classroom | Vinculação com origem/nonce, autorização e escopo, revisão de atividade no Classroom, sem nota automática | Turmas reais e publicação por perfil autorizado |
| Full/Lite | Preferências de exibição, cinco núcleos offline, pacote público cacheado, importação voluntária | Windows/Raspberry Pi, desempenho e aceitação operacional |

## Verificação de publicação
A regressão registra os testes Node, LAN e SQL isolado, os fluxos de navegador Chromium e o teste adicional de caminhos/âncoras. Os testes de apresentação verificam 13 atalhos a partir da raiz, seis resoluções para três páginas e impossibilidade de abrir o CardScan sem autorização. Também há regressão do atalho CardScan após liberação da organização (evita que o usuário permaneça no topo de uma página protegida quando o fragmento inicialmente está oculto). A publicação não altera o Worker Live nem configurações do banco.

O status público é de piloto AnnA One, não de homologação escolar. Não confundir link de prática com concessão institucional ou resultados locais com avaliação oficial. Os links revogáveis dependem de conexão; os pacotes offline são cópias explícitas não revogáveis, sem dados de conta. Não distribuir conteúdo com gabarito em avaliação formal.

## Roteiro do aceite real (a executar quando o laboratório estiver disponível)
1. Master libera apenas a organização e os perfis de piloto; confirmar troca de organização e revogação.
2. Professor autentica no Portal, cria materiais e valida a prévia de cada núcleo.
3. Alunos usam dispositivos distintos para entrar por PIN/link; professor confirma pontuação, revisão, encerramento e bloqueio após revogação.
4. CardScan: imprimir cartões, testar luz, distância, leitura de imagem/câmera e conferência manual.
5. Stop LAN: testar conectividade local em máquinas independentes e reconexão.
6. Conferir Full/Lite Windows e Raspberry Pi com rede interrompida, sem salvar dados pessoais de estudante.
7. Em turmas reais autorizadas, vincular conteúdo no Classroom e conferir permissões de publicação e notas; não criar registros de turma fictícios em produção.
8. Registrar aceite, limitações, dispositivos e autorização do responsável antes de ampliar o piloto.
