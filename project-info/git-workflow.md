# Padrão de Git e GitHub

Use branches focadas e Conventional Commits em português: `tipo(escopo): mensagem no imperativo`. Escopos preferidos: `protocolo`, `servidor`, `painel`, `replay`, `gravador`, `engenheiro`, `testes` e `repo`.

Antes do commit: revise a lógica, execute `npm test`, `npm run build`, teste manualmente mudanças executáveis e rode `git diff --check`. Parsers precisam de testes positivos e negativos; alterações visuais devem considerar desktop e celular; gravações protegidas nunca entram no Git.

Abra um PR como rascunho para `main`, aguarde o CI e informe compatibilidade UDP, replay, privacidade e validações. Merge somente com autorização explícita e verificações aprovadas.
