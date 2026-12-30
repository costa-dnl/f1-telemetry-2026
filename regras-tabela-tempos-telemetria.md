# Regras da tabela de tempos da telemetria

## Objetivo

Exibir a posição dos pilotos, o tempo da volta e os tempos de cada setor, permitindo comparar o resultado atual com o melhor resultado já registrado pelo próprio piloto e com o melhor resultado geral da sessão.

## Exemplo visual

> As cores abaixo usam HTML embutido no Markdown. Caso o visualizador não aceite cores, consulte a legenda textual depois da tabela.

| POS | Piloto | Tempo | S1 | S2 | S3 |
| ---: | --- | --- | --- | --- | --- |
| 1 | Leclerc | <span style="color:#FFD43B">0:35.343</span><br><sub><span style="color:#00D26A">1:32.466</span></sub> | <span style="color:#B14CFF">31.820</span><br><sub><span style="color:#B14CFF">31.820</span></sub> | <span style="color:#FFD43B">40.023</span><br><sub><span style="color:#00D26A">37.955</span></sub> | <span style="color:#9CA3AF">--.---</span><br><sub><span style="color:#00D26A">25.653</span></sub> |
| 2 | Antonelli | <span style="color:#00D26A">1:19.232</span><br><sub><span style="color:#00D26A">1:19.232</span></sub> | <span style="color:#00D26A">31.725</span><br><sub><span style="color:#00D26A">31.725</span></sub> | <span style="color:#B14CFF">37.800</span><br><sub><span style="color:#B14CFF">37.800</span></sub> | <span style="color:#FFD43B">25.900</span><br><sub><span style="color:#00D26A">25.653</span></sub> |

## Significado dos valores

Cada célula de tempo pode conter dois valores:

1. **Valor superior:** tempo atual ou último tempo concluído pelo piloto.
2. **Valor inferior:** melhor tempo registrado pelo próprio piloto na sessão.

Exemplo:

```html
40.023<br>
<sub>37.955</sub>
```

Nesse exemplo, `40.023` é o resultado atual e `37.955` é o melhor resultado anterior do piloto.

Enquanto um setor ainda não tiver sido concluído, mostrar:

```text
--.---
```

O valor inferior pode continuar exibindo o melhor tempo anterior, caso já exista.

## Esquema de cores

| Resultado | Cor | Hexadecimal | Aplicação |
| --- | --- | --- | --- |
| Melhor tempo geral da sessão | Roxo | `#B14CFF` | O tempo é o mais rápido entre todos os pilotos. |
| Melhor tempo pessoal do piloto | Verde | `#00D26A` | O piloto melhorou o próprio recorde, mas não fez o melhor tempo geral. |
| Não melhorou o próprio tempo | Amarelo | `#FFD43B` | O resultado atual foi igual ou mais lento que o melhor tempo pessoal anterior. |
| Sem resultado disponível | Cinza | `#9CA3AF` | Setor ou volta ainda não concluído, exibido como `--.---`. |

### Prioridade das cores

Quando mais de uma condição for verdadeira, usar esta ordem:

1. **Roxo:** melhor tempo geral da sessão.
2. **Verde:** melhor tempo pessoal do piloto.
3. **Amarelo:** não melhorou o tempo pessoal.
4. **Cinza:** ainda não existe tempo válido.

O roxo tem prioridade sobre o verde. Portanto, se o piloto fizer simultaneamente seu melhor tempo pessoal e o melhor tempo de toda a sessão, o valor deve ficar roxo.

### Valor inferior

O valor inferior representa o melhor tempo pessoal armazenado:

- usar roxo quando esse tempo também for o melhor geral da sessão;
- usar verde quando for apenas o melhor tempo daquele piloto;
- nunca usar amarelo no valor inferior, pois ele já representa o melhor resultado pessoal válido.

## Retenção do resultado por 7 segundos

Quando o piloto concluir uma volta e iniciar uma nova:

1. Manter na linha superior o tempo final da volta anterior e seus três setores.
2. Manter também as cores calculadas para esses resultados.
3. Não substituir imediatamente os valores por `0:00.000`, `--.---` ou pelos tempos parciais da nova volta.
4. Manter o resultado concluído visível durante **7 segundos**.
5. Depois dos 7 segundos, passar a exibir os dados da volta atual.

A retenção deve ser controlada separadamente para cada piloto. A posição e o nome do piloto podem continuar sendo atualizados normalmente durante esse período; somente os campos `Tempo`, `S1`, `S2` e `S3` ficam temporariamente congelados.

### Regra de estado sugerida

```text
volta concluída
    → salvar tempo e setores exibidos
    → calcular e salvar as cores
    → definir visibleUntil = horário atual + 7 segundos
    → ignorar a limpeza dos tempos causada pelo início da nova volta
    → após visibleUntil, voltar aos dados ao vivo
```

## Regras de comparação

- Comparar tempos internamente em milissegundos, nunca como texto formatado.
- Atualizar o melhor tempo pessoal somente quando o novo valor for menor que o anterior.
- Atualizar o melhor tempo geral da sessão somente quando o novo valor for menor que todos os tempos válidos anteriores.
- Não considerar `0`, valores negativos, `null`, `undefined` ou `--.---` como tempos válidos.
- Se dois resultados tiverem exatamente o mesmo valor, o primeiro tempo registrado permanece como referência; o resultado posterior não é considerado uma melhora.
- Formatar voltas como `m:ss.mmm` e setores como `ss.mmm`.

## Critérios de aceitação

- A tabela mostra sempre o tempo atual em cima e o melhor tempo pessoal embaixo.
- O melhor tempo geral aparece em roxo.
- Uma nova melhor marca pessoal que não seja a melhor geral aparece em verde.
- Um tempo que não melhora a marca pessoal aparece em amarelo.
- Campos sem tempo válido aparecem em cinza como `--.---`.
- Ao começar outra volta, o resultado da volta anterior permanece visível por exatamente 7 segundos.
- A retenção de um piloto não congela os dados dos demais pilotos.
- Após os 7 segundos, os dados atuais substituem automaticamente o resultado retido.
