# methodmesh-fe

Interface web espacial (*Code Bubbles* / Fluxo de Código) do **MethodMesh** (Java Spatial Code Explorer), construída com **Vite**, **React**, **TypeScript**, **Tailwind CSS**, **`@xyflow/react`** e **Shiki**.

## Recursos

- **Carregamento de projetos locais** com histórico de caminhos recentes (`localStorage`), estatísticas e botão de reindexação ao vivo.
- **Busca rápida de métodos (`Ctrl+K`)** com filtro por pontos de entrada (`@RestController`, rotas HTTP, `main`) e navegação por teclado (`↑`, `↓`, `Enter`, `Esc`).
- **Canvas espacial infinito (`@xyflow/react`)** com zoom, pan, MiniMap colorido por camada (Controller/Service/Repository), Controls e auto-organização em camadas (`Organizar`).
- **Blocos de código reais com Shiki** (`shiki/core` + engine JS pura para Java), renderizados linha a linha com numeração real e chamadas internas clicáveis nas colunas exatas.
- **Conexões linha-a-nó:** setas saem da linha exata da chamada até o cabeçalho do método chamado, com destaque animado no hover de nós e linhas.
- **Resolução inteligente:** abre automaticamente implementações únicas de interfaces, exibe seletor para múltiplas implementações (incluindo "Abrir todas"), evita duplicar nós em ciclos/serviços compartilhados, e permite colapsar nós ou fechar subárvores.

## Pré-requisitos

- Node.js 20+ (`npm`)
- `methodmesh-api` rodando localmente em `http://localhost:8080`

## Executando localmente

```bash
npm install
npm run dev
```

A aplicação sobe em `http://localhost:5173` com proxy automático `/api` → `http://localhost:8080` (sobrescrevível via `VITE_API_BASE_URL`, veja `.env.example`).

## Build de produção

```bash
npm run build
```
