import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import deMessages from "@/messages/de.json"
import enMessages from "@/messages/en.json"
import esMessages from "@/messages/es.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"

/**
 * docs/candidate-restrictions.md (ats-backend) — textos en los 5 idiomas (§5.2) y CA-47
 * (el portal del candidato no muestra nada de restricciones).
 */

type Tree = { [key: string]: string | Tree }

function keys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === "string" ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`),
  )
}

const locales = { es: esMessages, en: enMessages, de: deMessages, fr: frMessages, it: itMessages }

describe("textos de restricciones en los 5 idiomas", () => {
  it("el namespace CandidateRestrictions existe y tiene las mismas claves en todos", () => {
    const esKeys = keys((esMessages as unknown as Tree).CandidateRestrictions as Tree).sort()
    expect(esKeys.length).toBeGreaterThan(0)
    for (const [locale, messages] of Object.entries(locales)) {
      const tree = (messages as unknown as Tree).CandidateRestrictions as Tree | undefined
      expect(tree, `${locale} sin CandidateRestrictions`).toBeDefined()
      expect(keys(tree!).sort(), locale).toEqual(esKeys)
    }
  })

  it("las entradas de menú existen en los 5 idiomas", () => {
    for (const [locale, messages] of Object.entries(locales)) {
      const nav = (messages as unknown as Tree).Navigation as Tree
      expect(typeof nav.restricted, `${locale} Navigation.restricted`).toBe("string")
      expect(typeof nav.restrictionReasons, `${locale} Navigation.restrictionReasons`).toBe("string")
    }
  })
})

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return /\.(tsx?|jsx?)$/.test(name) ? [full] : []
  })
}

describe("CA-47: portal del candidato", () => {
  it("ningún archivo del portal del candidato usa restricciones", () => {
    const root = path.resolve(__dirname, "../..")
    const offenders = sourceFiles(path.join(root, "app/portal-candidato")).filter((file) =>
      /candidate-restrictions|restrictions\/|CandidateRestrictions|possibleRestrictionMatch/.test(
        readFileSync(file, "utf8"),
      ),
    )
    expect(offenders).toEqual([])
  })

  it("los textos del portal del candidato no mencionan restricciones", () => {
    const candidatePortal = JSON.stringify((esMessages as unknown as Tree).CandidatePortal ?? {})
    expect(candidatePortal.toLowerCase()).not.toMatch(/restringid|restricci/)
  })
})
