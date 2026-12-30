# Traçados — temporada 2026 do jogo

Pacote com 24 circuitos em SVG separados, preparado para minimapas de telemetria.

## Padrão visual

- Traçado branco (`#fff`)
- Fundo transparente
- Canvas e `viewBox` de `500 × 500`
- Sem nomes, bandeiras, logotipos ou marcas dentro da imagem
- Um arquivo independente por circuito

O arquivo `tracks.json` relaciona cada nome de arquivo ao circuito e ao identificador do traçado usado como referência.

## Escopo

O pacote acompanha o calendário de 24 pistas usado pelo F1 25: 2026 Season Pack, frequentemente chamado informalmente de “F1 26”. Inclui MADRING, Bahrain e Jeddah. Sepang não foi incluído porque a alteração excepcional do calendário real aconteceu depois e não foi anunciada como nova pista do pacote do jogo.

As versões invertidas de Silverstone, Zandvoort e Red Bull Ring não foram duplicadas: visualmente, o minimapa usa a mesma geometria, mudando apenas o sentido de circulação.

## Licença e atribuição

Geometria baseada no projeto `julesr0y/f1-circuits-svg`, criado por ROY Jules, sob licença Creative Commons Attribution 4.0. Esta distribuição preserva a atribuição nos próprios SVGs e inclui a licença integral em `LICENSE-CC-BY-4.0.txt`.

Fonte: https://github.com/julesr0y/f1-circuits-svg

## Integração no F1 Telemetry 2026

Os arquivos foram incorporados em `assets/tracks` com nomes estáveis por circuito. O arquivo `source-catalog.json` preserva o catálogo original por etapa e `catalog.json` registra a associação utilizada pelo painel com o `trackId` do protocolo UDP 2026.

O MADRING está incluído como `madring.svg`, mas permanece com `trackId: null` até que o identificador seja confirmado por bytes reais ou pela tabela oficial acessível. O painel não tenta adivinhar esse ID: quando uma pista não estiver associada, utiliza o traçado aprendido pela telemetria de movimento.

As variantes invertidas reutilizam a mesma geometria. Ajustes de direção e deslocamento dos marcadores devem ser calibrados com replay real, sem modificar o SVG de origem.
