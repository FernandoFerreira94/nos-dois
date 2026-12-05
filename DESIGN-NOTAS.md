# Notas para o repo do design system

Coisas que faltaram ou atrapalharam ao montar o Nós Dois com os componentes `@webcode` (v1.52.0).

- `ListGroup`: `title?: React.ReactNode` cruza com o `title` (string) de `React.ComponentProps<"section">`, então um título com elemento (bolinha da pessoa + nome) não passa no `tsc`. Sugestão: `Omit<React.ComponentProps<"section">, "title">`.
- `npx shadcn add` precisa de `ui.shadcn.com` (cores base) mesmo para itens só do `@webcode`; atrás de proxy restrito não instala. Aqui foi usado `scripts/instalar-webcode.mjs` (mesmo resultado, sem `webcode-ds.lock.json`).
- `PullToRefresh`: sem altura limitada, `h-full overflow-y-auto overscroll-y-contain` vira um scrollport que não rola (a caixa cresce com a lista, `scrollTop` fica 0) e o `touchmove` com `preventDefault` engole o gesto de voltar para cima. O puxão tem que olhar a rolagem real (a página, se o miolo não transborda). `overflow: hidden` no contêiner também cria scrollport; `overflow: clip` recorta o elástico sem prender a rolagem.
