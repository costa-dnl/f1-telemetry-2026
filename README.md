# F1 Telemetry 2026

Painel em tempo real para a telemetria UDP do F1 25 com o 2026 Season Pack. O backend Node.js recebe e normaliza os datagramas; o painel exibe visão global da corrida, análise por piloto, minimapa, relatórios, danos, estratégia e engenheiro de voz.

## Recursos

- protocolo UDP 2026 isolado e validado antes de acessar offsets;
- painel geral e painel de piloto via WebSocket;
- telemetria, classificação, voltas, pneus, eventos e replay;
- simulador UDP a 60 Hz para trabalhar sem abrir o jogo;
- gravação protegida e opt-in, sempre fora do Git;
- voz local com arquivos MP3 ou síntese do navegador.

## Executar

Requer Node.js 22.12 ou superior.

```bash
npm install
npm run dev
```

No próprio computador, abra `http://127.0.0.1:3000`. Em outro dispositivo na mesma rede, abra `http://<IPv4-do-computador>:3000`. Configure o jogo com UDP habilitado, porta `20777` e formato `2026`; use `127.0.0.1` quando jogo e servidor estiverem no mesmo PC ou o IPv4 do computador quando o jogo estiver em um console.

## Configuração

Variáveis opcionais: `HTTP_HOST`, `HTTP_PORT`, `UDP_HOST`, `UDP_PORT`, `TELEMETRY_TIMEOUT_MS`, `SNAPSHOT_RATE_HZ` e `TELEMETRY_CAPTURE_FILE`. O HTTP escuta em `0.0.0.0` por padrão para permitir acesso pela rede local. Para restringir novamente ao próprio computador, defina `HTTP_HOST=127.0.0.1`.

O painel ainda não possui autenticação. Use-o apenas em uma rede local confiável e não encaminhe a porta `3000` no roteador. Se outro dispositivo não conseguir conectar, autorize o Node.js para redes privadas no Firewall do Windows ou crie uma regra de entrada TCP limitada ao perfil privado para a porta `3000`.

Endpoints: `/api/health`, `/api/diagnostics` e WebSocket `/ws`.

## Validar

```powershell
npm ci
npm run build
npm test
```

Consulte [CONTRIBUTING.md](CONTRIBUTING.md), [PRIVACY.md](PRIVACY.md), [SECURITY.md](SECURITY.md) e [project-info/README.md](project-info/README.md).

## Testar sem abrir o jogo

Com o servidor em execução, abra outro terminal:

```powershell
npm run simulate
```

O simulador envia pacotes UDP 2026 binários a 60 Hz por 120 segundos. É possível alterar duração, frequência e destino:

```powershell
npm run simulate -- --duration 300 --rate 60 --host 127.0.0.1 --port 20777
```

## Gravar e reproduzir telemetria real

A gravação é opt-in. Antes de iniciar o servidor:

```powershell
$env:TELEMETRY_CAPTURE_FILE = "captures/minha-sessao.f1tr"
npm run dev
```

O arquivo contém os datagramas UDP brutos e seus tempos relativos. Capturas podem conter nomes de participantes e ficam ignoradas pelo Git por padrão.

Para reproduzir sem o jogo:

```powershell
npm run replay -- --file captures/minha-sessao.f1tr
npm run replay -- --file captures/minha-sessao.f1tr --speed 2
```

## Privacidade das capturas

Arquivos `.f1tr`, `captures/` e `recordings-protected/` são ignorados independentemente da localização. Eles podem conter nomes de participantes e nunca devem ser anexados a issues ou pull requests sem anonimização e consentimento.

## Licença

Copyright (C) 2026 costa-dnl

Este projeto é distribuído sob a [GNU General Public License v3.0](LICENSE) (`GPL-3.0-only`), sem qualquer garantia.

Exceção: os traçados em `assets/tracks/` são baseados em [f1-circuits-svg](https://github.com/julesr0y/f1-circuits-svg), de ROY Jules (julesr0y), e permanecem sob a licença [CC BY 4.0](assets/tracks/LICENSE-CC-BY-4.0.txt). Detalhes em [assets/tracks/README.md](assets/tracks/README.md).
