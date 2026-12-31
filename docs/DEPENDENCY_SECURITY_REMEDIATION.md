# Remediação de vulnerabilidades de dependências

A branch `security/update-vulnerable-deps-2026-12-31` corrige os pacotes que o inventário OSV marcou como vulneráveis na árvore pré-existente.

| Pacote | Versão corrigida mínima / alvo |
|---|---:|
| `@grpc/grpc-js` | 1.13.7 |
| `body-parser` | 1.20.9 |
| `sharp` | 0.35.5 |
| `tar` | 8.2.2 |
| `vite` | 8.3.7 ou superior dentro do intervalo compatível |
| `websocket-driver` | 0.8.3 |
| `ws` | 8.23.4 |

Os overrides ficam em `package.json`. `bun.lock` e `package-lock.json` são regenerados pelo workflow dedicado; não se editam hashes nem integridades manualmente.

## Validação

O workflow de regeneração passou pelos testes, TypeScript e build com Bun e npm. A instalação npm usa `--ignore-scripts` no runner de validação devido ao postinstall upstream do `onnxruntime-node@1.21.0`, que tenta baixar um binário GPU e falha no runner. O site usa o runtime Web do Transformers; o build de produção e a suíte de testes passaram sem esses lifecycle scripts.

A comparação OSV deve ser executada novamente no head final da PR antes do merge para confirmar que o conjunto de dependências não contém vulnerabilidades corrigíveis adicionais.
