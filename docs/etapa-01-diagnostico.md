# AnnA EduPlay — etapa 1: linha de base e preservação
Data: 26/12/2026. Base: main 3870b558c8bac6210f6a01fb02a223f596d70205.
Escopo: EduPlay é a plataforma; GameLab é o estúdio do professor.

## Levantamento do código publicado
- 29 arquivos rastreados na linha de base, 13 páginas HTML de entrada; domínio CNAME eduplay.annaone.com.br.
- GameLab: cadastro/edição de quizzes, biblioteca de questões, prévia, rascunho, JSON e compartilhamento de cópia por postMessage com Classroom. Quizzes e biblioteca são locais ao navegador; não há sincronização institucional demonstrada. A tela consulta a autorização do Worker de homologação.
- Quiz Arena: jogo individual, modos de exibição locais, pontuação, timer, histórico local, importação/exportação e CSV.
- Live: interfaces host/aluno e Worker Durable Object; PIN, WebSocket e modos individual/equipe. O código ainda usa autorização de homologação; persistência do estado parcial, placar e reconexão exigem revisão. A consulta pública de saúde retornou HTTP 503 em 26/12; não comprova prontidão.
- Stop Arena: individual, LAN, online, entrada por PIN, quadro de salas, eventos e chaveamento; online usa Worker do AnnA Virtual. O teste LAN existente validou o ciclo com duas sessões em loopback. Limite multi-dispositivo real e disponibilidade online ainda precisam de teste autorizado.
- Interactive Games, CardScan, Mission Lab, Interactive Lessons, Study Lab: cartões de roteiro presentes na home; não há página de núcleo correspondente nesta árvore. Não considerar entregues.
- HTTP 200 observado na home e na página do professor (disponibilidade do HTML, não aceite autenticado). Worker de homologação /v1/eduplay/authorize respondeu 401 sem credencial; o mesmo caminho em produção central respondeu 404. Não substituir URL sem alinhar contrato e testes de perfis.
- A origem do Classroom usada para compartilhamento precisa ser comparada com o endereço efetivo de produção e validada sem alterar atividades reais.

## Correções da etapa 1
- GameLab importava JSON substituindo o acervo após confirmação; Quiz Arena filtrava fora registros legados e podia duplicar por normalização inconsistente. Importação unificada, aditiva e idempotente; lê o acervo mais recente, valida todo arquivo, mantém registros existentes sem alteração e só grava após validação. Arquivos inválidos, quota indisponível e colisão não provocam gravação parcial. Arquivo de até 2 MB/500 quizzes. Não há alteração de chave localStorage.
- Host LAN não iniciava quando o sistema operacional não permitia enumerar interfaces. Agora continua atendendo pelo endereço local e informa a indisponibilidade da lista; descoberta LAN real permanece pendente.
- Incluído workflow de regressão sem serviços pagos.

## Sequência recomendada (uma etapa por vez)
2. Identidade e governança: acesso ao estúdio/host exclusivamente pelo Portal, permissões reais Master/admin/professor por organização, revogação e pilotos; aluno por PIN sem cadastro duplicado.
3. Acervo: sincronização institucional aditiva com versionamento, recuperação/exportação e migração voluntária do localStorage; sem apagar conteúdos.
4. GameLab: autoria, revisão, banco de questões, compartilhamento e permissões, tela compacta.
5. Quiz Arena: experiência individual, feedback, resultados e relatórios; histórico em data brasileira.
6. EduPlay Live: API, PIN, autenticação do host, antiabuso, estado e temporizador no servidor, pontuação, reconexão e encerramento, teste simultâneo e publicação.
7. Stop Arena: preservar jogo atual, LAN, modalidades, torneios, revisão manual/IA e testes de concorrência.
8. Interactive Games, CardScan, Mission Lab, Interactive Lessons e Study Lab: implementar conforme planejamento educacional, por núcleos.
9. Classroom, LabPC e demais integrações autorizadas: cópias de atividades, política de dados e relatórios; nenhum compartilhamento automático.
10. Auditoria, acessibilidade, otimização de layout, proteção de dados de menores, testes, piloto interno e manual/fluxogramas.

Nenhuma sala, conta, instituição, banco ou conteúdo de produção alterado nesta etapa; sem ativação de novos serviços ou cobrança. Homologação com perfis reais, rede escolar e dispositivos é etapa distinta dos testes técnicos.
