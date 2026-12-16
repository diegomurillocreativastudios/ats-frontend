# `.claude` — Claude Code (equipo)

Configuración de workspace para [Claude Code](https://code.claude.com/docs). Es la copia
adaptada de `.agents/` (Antigravity) y `.cursor/` (Cursor). Mantén los tres alineados
cuando cambien las convenciones del producto.

## Estructura

| Ruta | Qué es |
|------|--------|
| `rules/ats-product-context.md` | Contexto de producto, siempre cargado (sin `paths`) |
| `rules/*.md` | Reglas con `paths:` — se cargan al trabajar con archivos que coincidan |
| `skills/<nombre>/SKILL.md` | Flujos reutilizables; se invocan como `/<nombre>` |

`CLAUDE.md` (raíz) importa `AGENTS.md`, que mantiene `next dev`.

## Diferencias frente a `.agents/`

- `trigger: glob` → `paths:` (lista de globs). `model_decision` no existe en Claude Code:
  `deployment-ci-pipeline` se acota a `app/`, `components/`, `lib/` y `tests/`.
- Los skills que publican o mergean (`push-ats-*`, `merge-into-develop`) llevan
  `disable-model-invocation: true`: solo corren cuando tú los invocas.
- `git-commit-messages` (`/git-commit-messages`) es nuevo: commit en inglés, Conventional Commits + emoji.
  `merge-into-develop` lo usa en su paso de commit.

## Cómo añadir algo

1. **Regla:** `.claude/rules/<nombre>.md`, con `paths:` si solo aplica a ciertos archivos.
2. **Skill:** `.claude/skills/<nombre>/SKILL.md` con `name` y `description`.
3. Replica el cambio en `.agents/` y `.cursor/` si el equipo usa esas herramientas.

No versiones `.claude/settings.local.json` (preferencias personales).
