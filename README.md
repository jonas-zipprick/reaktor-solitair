# Reaktor Solitair

Playable solo Vite + React + TypeScript prototype of **Reaktor-Architekten** (Kraftwerk, 8 rounds).

Rules source of truth in-repo: [`gameRules.md`](./gameRules.md) (synced from Spielanleitung v0.2).

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Playtest scope

- Kraftwerk solo (§18.2 start layout, §19 external partner)
- Buy coal, sort/move stacks along exits, oven → heat, generator → power, export, round end
- Soft rules where noted in the UI footer / PR description
