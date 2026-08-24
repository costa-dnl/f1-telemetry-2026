---
name: git-workflow-pt
description: Padroniza validação e publicação do F1 Telemetry 2026 no GitHub com Conventional Commits em português, proteção de capturas, testes npm, CI, pull request focado e merge seguro.
---

# Fluxo Git do F1 Telemetry 2026

Antes de publicar, inspecione status, branch, remoto e diff. Preserve alterações locais e mantenha uma intenção por branch. Nunca inclua `captures/`, `recordings-protected/`, arquivos `.f1tr`, nomes reais, tokens ou `.env`.

Valide na ordem aplicável: revisão lógica; integridade de offsets e tamanhos do protocolo; `npm test`; `npm run build`; teste manual com simulador ou replay; equivalência entre replay e execução ao vivo; `git diff --check`.

Use `tipo(escopo): mensagem no imperativo` em português. Abra PR focado como rascunho para `main`, registre testes, compatibilidade UDP, privacidade e riscos. Merge somente com autorização explícita, CI aprovado e nenhuma revisão pendente.
