# methodmesh-fe

Interface web espacial (*Code Bubbles* / Fluxo de Código) do **MethodMesh** (Java Spatial Code Explorer), construída com **Vite**, **React**, **TypeScript**, **Tailwind CSS**, **`@xyflow/react`** e **Shiki** com design system *Linear Obsidian Precision*.

## Recursos

- **Workspace & Live Reload:** carregamento de projetos locais com histórico recente, File Watcher em tempo real via SSE e persistência automática do canvas por projeto + **Saved Flows** nomeados na sidebar.
- **Busca rápida (`Ctrl+K`) & Entry Points categorizados:** filtro instantâneo por HTTP (`GET`/`POST`/etc.), `EVT` (`@EventListener`), `CRON` (`@Scheduled`), `KFK` (`@KafkaListener`), `AMQP` (`@RabbitListener`) e `MAIN`.
- **Exploração Bidirecional:** expansão linha-a-nó para frente (com suporte a múltiplas implementações e eventos assíncronos em **arestas tracejadas**), navegação reversa (**Incoming Callers** `← N` à esquerda) e **Auto-expandir** (`+1`, `+2`, cadeia completa).
- **Contexto & Inspeção de Tipos:** badges de efeitos colaterais (`@Transactional`, `@Async`, `@Cache*`, `@PreAuthorize`), painel de campos da classe, **Type Inspector** com Shiki e abertura direta na IDE (`idea://` / `vscode://`).
- **Debugging & Code Review Espacial:** **Stacktrace → Grafo** (destaque da linha exata da exceção), **Path Finder A→B** e **Modo PR / Git Diff Espacial** (`ADDED` / `MOD` com destaque inline de linhas adicionadas).
- **Documentação & Organização:** **Sticky Notes**, agrupamento dinâmico por **Módulo** ou **Pacote**, e exportação/importação em **PNG 2x**, **SVG**, **Mermaid** (`Flowchart LR` / `Sequence Diagram`) e **`.methodmesh.json`**.

## Pré-requisitos

- Node.js 20+ (`npm`)
- `methodmesh-api` rodando localmente em `http://localhost:8080`

## Executando localmente

```bash
npm install
npm run dev
```

A aplicação sobe em `http://localhost:5173` com proxy automático `/api` → `http://localhost:8080` (sobrescrevível via `VITE_API_BASE_URL`, veja `.env.example`).

## Testes e Build de produção

```bash
npm test
npm run build
```

Para empacotar frontend + backend num único executável `methodmesh .`, execute `../methodmesh-api/scripts/build-standalone.ps1` (ou `.sh`).
