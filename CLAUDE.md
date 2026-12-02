# WebCode Design System

Este projeto usa o design system da WebCodeFF (repo `FernandoFerreira94/webcode-design`). Siga estas regras em toda UI. Se as skills `webcode-design-language`, `webcode-ui-patterns`, `webcode-components`, `webcode-interface-craft`, `webcode-design-review` e `webcode-logo` estiverem em `~/.claude/skills`, use-as: elas têm os detalhes.

## Projeto
- Tipo de produto (blueprint): `mobile-app` → siga `blueprints/<id>.md` pela skill `webcode-ui-patterns`.
- Tema: `nos-dois` (Grafite e brasa, base clean-saas, abre no escuro), com modo claro e escuro. Fernando = `--chart-1`, Fernanda = `--chart-2`; cor de pessoa sempre com o nome.
- Stack: Vite + React 19 + Tailwind v4 + shadcn/ui (PWA), API Hono + Postgres. Componentes em `web/components/ui/`, import por `@/components/ui/<nome>`.

## Componentes
1. Existe em `@webcode`? Instale: `npx shadcn@latest add @webcode/<nome>` (namespace `"@webcode": "https://webcode-design.vercel.app/r/{name}.json"` no `components.json`, sem token).
2. Não existe? Use `@shadcn/<nome>`: herda o tema pela ponte de tokens.
3. Tela inteira (hero, checkout, kanban, dashboard…)? Parta do padrão da skill `webcode-ui-patterns`.
- Pedido com nome de padrão ("skeleton", "scope bar", "holy grail", "bilhete", "tab bar que encolhe")? Traduza pelo vocabulário (`data/vocabulary.json` da skill `webcode-ui-patterns` ou `find_term` do MCP) antes de criar algo.
- Recebeu print ou referência visual? Siga o método da skill `webcode-interface-craft` (seção "Recriar a partir de referência"): mapeie cada peça para o DS e recrie com tokens, sem copiar marca, ilustração ou texto.
- **Composição (uma receita por tela, não o manual):** `find_recipe({ query })` → `find_recipe({ id })` no MCP, ou `data/composicao/INDICE.md` → `receitas/<id>.md` da skill `webcode-ui-patterns`. Nunca componente solto: contêiner certo, estados, comando perto do que afeta, uma primária por contêiner.
4. Não edite a API dos componentes; acrescente props. Não crie uma segunda versão de um componente que já existe.
5. Atualizar componente que já existe: não reinstale por cima (perde customização). A sincronização é feita pelo `npm run sync` do repo do design system, que mostra o diff e registra a base em `webcode-ds.lock.json` (não edite esse arquivo).
- Dados brasileiros: `input-document` (CPF/CNPJ), `input-cep`, `input-currency` (R$ em centavos), `input-date`, `price-tag` (Pix e parcelas), formatação em `@/lib/br`.

## Regras fixas
- Cor só por token: classes Tailwind do tema (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `text-brand`, `border`). Nada de hex, rgb ou cor nomeada do Tailwind (`bg-blue-500`).
- Sem `dark:`: os tokens já trocam no escuro.
- `accent` é fundo de hover do shadcn; a cor da marca é `brand`.
- Altura de controle e texto pelos tokens do tema (`h-(--wc-density-control-*)`, `text-*`); não fixe `h-10` nem px.
- Foco visível: `focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring`.
- Contraste WCAG AA, alvo de toque ≥ 44px no celular, estado nunca só por cor.
- Movimento só em `transform`/`opacity`, durações e curvas do tema, desligado com movimento reduzido. Motion (lib) só quando o componente `@webcode` já usa.
- Vidro: só via `variant="glass"`/`material="glass"` dos componentes; nada de vidro dentro de vidro.
- Textos da interface em pt-BR.

## Ao terminar uma tela
- Confira claro e escuro e largura de celular (sem rolagem horizontal).
- Revise com a skill `webcode-design-review` quando ela estiver instalada.
- Logo ou identidade de marca: siga a skill `webcode-logo` (ou `get_logo_method` do MCP), uma etapa por vez, com portões e 3 direções.
- Faltou componente/padrão ou algo do sistema atrapalhou? Anote em `DESIGN-NOTAS.md` para levar ao repo do design system.

# Nós Dois (este app)
- Plano: `docs/superpowers/plans/2026-12-02-nos-dois-pwa.md`. Fonte de verdade: Notion "Nós Dois — PWA de Contas do Casal".
- Comandos: `npm test` (Vitest; integração usa `DATABASE_URL_TESTE`), `npm run typecheck`, `npm run build`, `npm run e2e`, `npm run migrar`, `npm run codigo:novo`, `npm run seed:demo`.
- Dinheiro sempre em centavos inteiros; regras puras em `shared/dinheiro.ts` (servidor e app usam as mesmas).
- Nunca commite `.env`, chave VAPID privada ou o código do casal.
