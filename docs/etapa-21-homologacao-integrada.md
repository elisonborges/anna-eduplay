# Etapa 21 — homologação operacional integrada
## Cenário de aceite
Turma, conta, dados, PIN, resposta IA e nomes inteiramente fictícios em navegadores isolados. Portal e transportes remotos substituídos por fixtures, sem credencial de produção ou lançamento de dados escolares. Não equivale a aceite institucional, teste de carga físico ou entrega oficial de notas.
1. Portal bloqueia a autoria antes da autorização da organização.
2. Assistente de preparação: avaliar aprendizagem, Online/Live; nenhum quiz ativo.
3. GameLab: autoria assistida (resposta fictícia da IA, consentimento, revisão, rascunho, salvamento explícito), banco de questões, autoria dos outros quatro formatos, acervo geral.
4. Mesmo quiz exportado pelo professor ao modo offline; outro navegador prepara pacote estático e desconecta. Aluno conclui duas questões corretamente; nenhum acervo privado no navegador do aluno.
5. Mesmo quiz reaproveitado pelo CardScan com três cartões fictícios e duas questões: quatro respostas em seis oportunidades, três corretas, uma errada, duas ausentes (66,7% de cobertura, 75% de acerto).
6. Mesmo quiz selecionado no Live do anfitrião Master. Organização não-piloto bloqueada; participante fictício entra por PIN, confirma resposta, reconecta, responde segunda pergunta e encerra com 2.000 pontos no transporte simulado. Guarda resumo anônimo explicitamente; repetir não duplica.
7. Relatórios consolidados, CSV sem PIN nem apelido. Backup inclui os cinco formatos, duas questões de banco e os dois históricos; restaurar em navegador separado. Prévia antes de gravar, nove registros recuperados, repetição idempotente, sem acesso de outra organização.
 
## Cobertura complementar da regressão
- Auth e vínculo Portal; núcleos Quiz, Interactive Games, Mission Lab, Interactive Lessons, Study Lab (autoria, compartilhamento, execução, arquivamento/versões); runtime Live real testado isoladamente, idempotência e conexão, até 100 em motor; Stop online e servidor LAN loopback; CardScan detector/câmera sintética, imagem e impressão simulada; pacotes estáticos Full/Lite offline, acessibilidade; ponte Classroom (contrato, origem, autorização e rascunho; Classroom v0.3.8 homologado tecnicamente na etapa 13); relatórios, IA, backup e preparação.
- Os testes Chromium do transporte Live usam fixture; o motor e o Durable Object reais têm sua própria suíte. IA real foi validada na etapa 18 com conteúdo genérico, não é chamada durante esta suíte. Não são criados estudantes/salas/links em produção.
- A autorização para pilotar permanece restrita à AnnA One nas áreas avançadas. Nenhuma concessão, matrícula, gasto ou alteração de banco.
 
## Pendências para homologação institucional
- Professor, coordenador, administrador e alunos reais liberados pelo Portal em instituição aprovada; aceite pedagógico (incluindo classificação e revisão humana de IA).
- Rede escolar e concorrência física, Raspberry Pi/Windows, Wi-Fi/LAN, projetor, impressão A4/legibilidade e câmera CardScan. Limites técnicos não garantem capacidade real.
- Classe e atividade reais do Classroom, aprovação do professor e políticas de publicação; sem notas oficiais automáticas.
- Backup protegido em HD externo/computador institucional e restauração supervisionada.
 
O ciclo técnico é contínuo e reexecutável; qualquer falha deve bloquear novas versões até correção. A documentação operacional e fluxogramas devem distinguir estas pendências.
