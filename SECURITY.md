# Política de segurança

Somente a versão atual da branch `main` recebe correções. Vulnerabilidades não devem ser publicadas em issues: use **Security > Report a vulnerability** no GitHub ou contate privadamente o mantenedor.

Não inclua tokens, `.env`, IPs privados desnecessários, capturas reais ou nomes de jogadores em relatórios. Se um segredo entrar no histórico, revogue-o imediatamente.

O receptor UDP aceita datagramas na porta configurada, mas rejeita formato, versão, tamanho e índices inválidos. O painel HTTP deve permanecer em rede confiável até existir autenticação. Não exponha as portas `3000` ou `20777` diretamente à internet.

Atualizações de dependências devem passar por instalação limpa, testes e build. Não execute `npm audit fix --force` sem revisar mudanças principais e compatibilidade.
