# Como contribuir

## Preparação

Use Node.js 22.12 ou superior e execute `npm ci`, `npm test` e `npm run build`. Mudanças visíveis também devem ser testadas no navegador com o simulador ou replay.

## Regras de dados

Nunca envie `.env`, `node_modules`, builds, capturas `.f1tr` ou `recordings-protected/`. Fixtures reais só podem ser pequenas, anonimizadas e revisadas. Preserve gravações protegidas locais: o projeto não oferece operação de exclusão.

## Branches, commits e PRs

Mantenha uma intenção por branch. Commits usam Conventional Commits em português, por exemplo `feat(engenheiro): adiciona fila de mensagens`. Abra pull requests inicialmente como rascunho e preencha o template.

Antes de publicar, revise o diff completo, execute `npm test`, `npm run build`, `git diff --check` e valide manualmente os fluxos afetados. Mudanças de parser exigem testes de offsets, tamanho e buffers inválidos. Mudanças de replay devem produzir o mesmo estado da execução ao vivo.

O merge exige autorização explícita, CI aprovado, ausência de conflitos e conclusão das validações aplicáveis.
