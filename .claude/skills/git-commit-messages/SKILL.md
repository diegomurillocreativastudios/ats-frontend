---
name: git-commit-messages
description: Crea un commit con mensaje en inglés (Conventional Commits + emoji) a partir de los cambios pendientes. Úsala cuando el usuario pida hacer commit, "commitea", guardar cambios en git, o invoque /git-commit-messages.
disable-model-invocation: true
---

# Commit con convención del proyecto

## Cuándo aplicar

El usuario pide **hacer un commit** de lo pendiente en la rama actual. Solo commit: **no** push, merge ni cambio de rama (para eso: `push-ats-*`, `merge-into-develop`).

## Flujo

1. **Revisar** desde la raíz del repo: `git status -sb`, `git diff` y `git diff --staged`.
2. **Bloquear secretos.** No stagear `.env*`, claves, `*.pem`, `settings.local.json` ni credenciales. Si aparece uno, avisar y dejarlo fuera.
3. **Stagear solo lo que pertenece al cambio.** Preferir rutas explícitas sobre `git add .`. Si hay archivos ajenos al cambio (otro tema, ruido de herramientas), dejarlos fuera y decirlo.
4. Si no hay nada que commitear, informarlo; **no** crear commits vacíos.
5. **Escribir el mensaje** (abajo) y crear el commit.
6. Si un hook falla: corregir la causa y crear un commit **nuevo**. Nada de `--amend` ni `--no-verify` salvo que el usuario lo pida.
7. Confirmar: `git log -1 --stat --format='%h %s'`.

## Formato del mensaje

```
<emoji> <type>(<scope>): <summary>

<body opcional>
```

- Idioma: **inglés**. Resumen en imperativo, minúscula, sin punto final, ≤ 72 caracteres.
- `scope` = módulo o portal tocado (`pruebas`, `rrhh`, `auth`, `ui`, `i18n`, `claude`…).
- Cuerpo solo si aporta el **porqué** o cambios que el resumen no cubre; en viñetas cortas.

| Emoji | Tipo | Uso |
|-------|------|-----|
| 🚀 | `feat` | Funcionalidad nueva |
| 🐛 | `fix` | Corrección de bug |
| ♻️ | `refactor` | Reestructura sin cambiar comportamiento |
| ✅ | `test` | Tests |
| 🔧 | `chore` | Config, tooling, mantenimiento |
| 📝 | `docs` | Documentación |
| 💄 | `style` | Estilos / UI sin lógica |

Ejemplos reales del repo:

- `🚀 feat(pruebas): compare technical results on resultados`
- `🐛 fix(opportunities): fold Spanish accents in client vacancy search`
- `♻️ refactor(pruebas): remove candidate demo take route`

## Qué no hacer

- No hacer push, merge ni checkout.
- No mezclar temas distintos en un solo commit: si el diff tiene dos cambios independientes, proponer dividirlo.
- No editar `git config`.
