# Contributing to CutLab

Thank you for your interest in contributing to CutLab! CutLab is licensed under the [MIT License](LICENSE).

## Local setup

```bash
npm install
npm run dev
```

See [README.md](README.md) and [ARCHITECTURE.md](ARCHITECTURE.md) for how the app is structured.

## Checks

Scripts from `package.json`:

```bash
npm run lint    # oxlint
npm test        # vitest run
npm run build   # tsc -b && vite build
```

Run all three before opening a pull request.

## Pull request guidelines

1. Keep each pull request focused on a single issue or change.
2. Create a branch from `main` and link the relevant issue in your PR description.
3. Add or update tests in Vitest when changing behavior.
4. Update documentation (`README.md`, `ARCHITECTURE.md`, or `docs/`) when adding features or changing workflows.
5. Never commit secrets or `.env` files (use `.env.example` as a template).
