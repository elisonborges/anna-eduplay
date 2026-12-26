# Etapa 2 — identidade e governança
26/12/2026. O catálogo central não possuía registro EduPlay/GameLab, e a interface consultava uma rota de homologação. A rota de produção equivalente retornava 404.
- Rota central específica GET /v1/eduplay/context com JWT existente, confirmação da identidade verificada e não banida, CORS limitado ao EduPlay/Portal, sem cache e sem exposição de e-mail.
- Master visualiza organizações ativas; professor, coordenador e administrador institucional apenas as organizações com vínculo ativo, módulo efetivo e autorização individual (compatibilidade herdada do administrador institucional segundo política central). Filial exige autorização da matriz. Nenhuma concessão automática.
- Registro aditivo do módulo em public.modules, código anna-eduplay; sem criar conta ou conceder acesso real a terceiros.
- GameLab e host Live exigem escolha da organização quando houver mais de uma atribuição. Token temporário não é inserido no DOM ou salvo; revalidação de identidade e escopo antes de iniciar sala. Entrada pública PIN e Quiz Arena não mudam.
- O Worker Live em repositório passa a exigir organizationId retornado pelo servidor central. Ainda não é implantado nesta etapa: persistência, reconexão, expiração, PIN e estabilidade serão tratados no multiplayer. Nenhuma sala criada nesta etapa.
- O acervo é local, não corresponde ainda a armazenamento segregado por instituição ou usuário. Não liberar perfis reais para operação com conteúdo sensível antes da etapa 3. Não alterar localStorage, nem migrar ou apagar conteúdo automaticamente.
- Código da rota central preservado em integration/central-eduplay-route.mjs; aplicar só a função e o despacho isolado no Worker completo efetivamente publicado, não substituir por fonte parcial.
