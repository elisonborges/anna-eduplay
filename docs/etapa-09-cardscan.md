# Etapa 9 — CardScan (piloto interno AnnA One)

O CardScan usa quizzes ativos do GameLab, com cópia do conteúdo e gabarito no início da sessão (1–50 perguntas). Não cria outro editor. Professores autorizados selecionam a organização pelo Portal; Master/AnnA One é o piloto, sem concessões automáticas.

## Operação
1. Escolher quiz e quantidade (1–100 cartões), preparar cartões A4, imprimir em escala 100% ou salvar em PDF pelo navegador. Distribuir um número por aluno; A/B/C/D aparecem nos quatro lados. Para verdadeiro/falso, A = verdadeiro e B = falso.
2. Iniciar sessão; apresentar pergunta e opções no modo de apresentação sem gabarito. A câmera é ativada explicitamente, sem áudio. O detector local reconhece IDs e orientação; três quadros estáveis para vídeo, confirmação do professor para vídeo ou imagem. Cartões duplicados e inclinações ambíguas são rejeitados; correção manual disponível.
3. Registrar respostas, fechar cada questão e avançar; não permite alteração de questões encerradas. Respostas detectadas não sobrescrevem respostas já registradas. Correções manuais preservam o histórico anterior.
4. Finalizar e consultar acertos, erros, ausências e distribuição por questão/cartão; CSV compatível com pt-BR, simulações claramente identificadas. Histórico privado local, retomada de sessão, backup JSON com importação aditiva e revisão por versão; exportação de resultados não altera quizzes ou jogos existentes.

## Infraestrutura e privacidade
Leitor local js-aruco2 2.0.0 (MIT e avisos upstream em assets/vendor/cardscan/LICENSE.txt, pacote fixo). Sem API de visão externa, fotos/vídeo não armazenados, áudio desligado, sem cadastro de alunos ou dados biométricos. Sessões locais no acervo por usuário/organização; não são sincronizadas com quizzes na nuvem. Cartões usam marcadores ARUCO_MIP_36h12 e layout original AnnA; não usam cartões proprietários. Permissão de câmera depende do navegador, HTTPS e dispositivo. A leitura em arquivo e registro manual são alternativas.

## Validação e limites
Teste do detector real com 400 combinações (100 IDs × 4 orientações), múltiplos cartões, inclinação, dano e duplicidade; vídeo de câmera sintético, imagem, registros, fechamento, exportação e cinco resoluções pelo navegador. Um teste físico de impressora e câmeras reais, distância, iluminação e múltiplos cartões em sala continua indispensável antes da homologação institucional. Sem coleta de imagens, custos ou dados reais.
