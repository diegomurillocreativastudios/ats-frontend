import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")

const SURFACES = [
  "components/navigation/portal-topbar.tsx",
  "components/auth/AuthSplitShell.tsx",
  "components/public/PublicOpportunitiesNavbar.tsx",
  "components/public/privacy-policy-chrome.tsx",
  "app/seleccion-portal/page.tsx",
]

describe("LanguageSwitcher retired", () => {
  it("no monta el selector de idioma en la interfaz", () => {
    for (const relative of SURFACES) {
      const source = readFileSync(join(ROOT, relative), "utf8")
      expect(source, relative).not.toMatch(/LanguageSwitcher|language-switcher/)
    }
  })

  it("no escribe la cookie NEXT_LOCALE desde un selector", () => {
    const request = readFileSync(join(ROOT, "i18n/request.ts"), "utf8")
    expect(request).not.toMatch(/NEXT_LOCALE|localeCookieName/)
    expect(request).toMatch(/resolvePlatformLocale/)
  })
})
