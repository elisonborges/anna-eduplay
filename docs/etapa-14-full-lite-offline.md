# AnnA EduPlay — etapa 14: acessibilidade, Full/Lite e continuidade

## Preferências de exibição
No EduPlay, GameLab e ambientes de participação compatíveis, abra "Acessibilidade e modo leve". Automático usa a preferência de redução de movimento do navegador; Full preserva os efeitos; Lite reduz animações, filtros e sombras. Opções para texto maior, alto contraste e redução de movimento; configuração local sem nome ou perfil. Melhorias de foco dos quizzes interativos e Study Lab. Layout responsivo.

## Prática offline → /offline/
1. Abra a página com internet. Clique em Preparar uso offline e aguarde "Pronto para uso offline". O pacote estático contém somente 25 arquivos públicos e é independente do Portal. A instalação não muda DNS nem dados.
2. Abra um exemplo (quiz, Interactive Games, Mission Lab, Interactive Lessons ou Study Lab). Selecione Lite em computadores simples. Sem autenticação, sem placar oficial e sem dependência de API externa.
3. Professor: depois de entrar no GameLab pelo Portal, use **Pacote offline** em um quiz, jogo, missão, aula ou baralho ativo. O JSON sanitizado (até 64 KB) contém conteúdo e respostas, não dados de conta, organização ou estudantes. É uma cópia não revogável, destinada à prática, não prova oficial. Não inclua informações pessoais no conteúdo; transfira pelo meio institucional autorizado.
4. Aluno: abra o arquivo JSON no ambiente offline. Não é enviado nem armazenado pelo pacote. Links externos de LabPC, se presentes, exigem sua própria conexão. Não importe backups privados.
5. Opcional: marque "Guardar revisões desta atividade no navegador" antes de abrir missão/aula/estudo. Somente o estado local por hash do conteúdo é preservado ao reabrir o mesmo pacote. Em computador compartilhado deixe desmarcado ou limpe apenas o progresso daquela atividade. Não há identificação individual ou notas.
6. Remover pacote offline elimina apenas o cache público da prática, sem limpar acervos, progresso ou login.

O Service Worker tem escopo /offline/ e lista exata de arquivos públicos. Não cacheia APIs, identidade, acervo privado, Classroom, salas ao vivo, publicação online ou links revogáveis. Sem conexão essas funcionalidades permanecem indisponíveis. Um navegador incompatível pode manter a prática enquanto a página estiver carregada; não se presume instalação offline. A configuração Full/Lite física no Windows/Raspberry Pi, câmera CardScan e rede escolar permanecem para homologação institucional.

Validação: fixtures com service worker real, desconexão de rede, cinco núcleos, exportação/importação local, foco teclado, seis resoluções incluindo 320 px, persistência opt-in, rejeição de backups, remoção específica do cache.
