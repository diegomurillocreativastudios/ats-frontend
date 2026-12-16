# `.agents` — Antigravity (equipo)

Configuración de workspace para [Google Antigravity](https://antigravity.google/). Quienes usen Antigravity App, IDE o CLI cargan esto al abrir el repo.

Quienes usen **Cursor** siguen usando `.cursor/rules` y `.cursor/skills`. Mantén ambos alineados cuando cambies convenciones del producto.

## Estructura

| Ruta | Qué es |
|------|--------|
| `AGENTS.md` | Contexto de producto siempre activo |
| `rules/*.md` | Reglas con `trigger` (glob / model_decision / always_on / manual) |
| `skills/<nombre>/SKILL.md` | Flujos reutilizables (push dual, merge, Confluence, …) |
| `agents/` | Agentes custom (opcional; vacío por ahora) |

## Docs oficiales

- [Customization discovery](https://antigravity.google/docs/customization-discovery/)
- [Rules](https://antigravity.google/docs/rules/)
- [Skills](https://antigravity.google/docs/skills/)

## Cómo añadir algo

1. **Regla nueva:** `.agents/rules/<nombre>.md` con frontmatter YAML (`trigger` obligatorio).
2. **Skill nueva:** carpeta `.agents/skills/<nombre>/SKILL.md` con `name` y `description`.
3. Si también hay Cursor en el equipo, replica el cambio en `.cursor/`.
