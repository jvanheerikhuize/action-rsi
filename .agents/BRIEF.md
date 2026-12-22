# Brief: action-rsi

Composable GitHub Actions that audit repositories for security, quality, documentation and innovation with LLM
passes (S.E.N.T.R.Y., P.R.O.B.E., G.U.I.D.E., S.P.A.R.K. from Agent-Roles) and open the findings as a pull request.

## Map
```text
action-rsi/
├── actions/                   six sub-actions: discover, static-analysis, context-build, bootstrap, llm-analyze, publish-results
├── lib/                       shared TypeScript: llm/ providers, prompts/, roles/, analyzers/, formats/
├── lib/prompts/dimensions.ts  built-in prompts, used when the submodule is absent
├── submodules/                agent-roledefinitions git submodule (role prompts)
├── .github/workflows/         rsi-audit.yml matrix workflow
├── .github/scripts/           save-history.sh: audit results to branch audit-history
├── tests/                     runs the committed llm-analyze bundle against a stand-in provider
├── specs/features/            feature specs
└── .agents/CONTEXT.md         architecture notes for agents; keep it current
```

## Check
`npm ci && npm run lint && npm test`

## Do not edit
1. `actions/*/dist/`: bundled with `npm run bundle` (ncc); rebuild after changing an action's `src/`.
2. `submodules/agent-roledefinitions`: change roles upstream, then bump the submodule.

## Rules
1. Run `git submodule update --init` before working on prompts.
2. Update `.agents/CONTEXT.md` when architecture or entry points change.
3. Audit run history lives on the orphan branch `audit-history` (`logs/history/<date>/<repo>.json`). Never merge or delete it.
