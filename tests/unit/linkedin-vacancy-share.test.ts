import { describe, expect, it } from "vitest"
import {
  buildLinkedInShareUrl,
  buildLinkedInVacancyPostText,
  LINKEDIN_POST_MAX_LENGTH,
  toBoldUnicode,
  type LinkedInVacancyPostLabels,
} from "@/lib/vacancies/linkedin-vacancy-share"

const LABELS: LinkedInVacancyPostLabels = {
  requirements: "Perfil requerido",
  responsibilities: "Responsabilidades",
  details: "Detalles",
  advantages: "Ventajas",
  benefits: "Beneficios",
  applyHere: "Postúlate directamente en nuestro portal:",
}

const PUBLIC_URL = "https://ats.example.com/portal-oportunidades/ingeniero-frontend"

describe("toBoldUnicode", () => {
  it("maps ASCII letters and digits to Unicode bold and keeps accents as combining marks", () => {
    expect(toBoldUnicode("Ab0")).toBe("𝐀𝐛𝟎")
    expect(toBoldUnicode("Í")).toBe("𝐈\u0301")
  })
})

describe("buildLinkedInShareUrl", () => {
  it("encodes the public vacancy URL into LinkedIn share-offsite without extra params", () => {
    expect(buildLinkedInShareUrl(PUBLIC_URL)).toBe(
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(PUBLIC_URL)}`
    )
  })
})

describe("buildLinkedInVacancyPostText", () => {
  it("formats the post like a recruiter post, omits empty sections and excludes internal fields", () => {
    const text = buildLinkedInVacancyPostText({
      title: "Ingeniero Frontend",
      companyName: "Acme Labs",
      departmentLabel: "Tecnología",
      modalityLabel: "Remoto",
      description: "Buscamos alguien con foco en producto.",
      requirements: {
        typescript: "3+ años",
        react: "Avanzado",
        additionalProp1: "ignorar",
      },
      responsibilities: ["Diseñar interfaces", "Revisar PRs"],
      details: "Horario flexible y equipo distribuido.",
      advantages: "Capacitación anual.",
      benefits: ["Seguro médico"],
      publicUrl: PUBLIC_URL,
      labels: LABELS,
    })

    const b = toBoldUnicode
    expect(text).toBe(
      [
        `🚀 ${b("Ingeniero Frontend")}\n🏢 Acme Labs\n📍 Tecnología · Remoto`,
        "Buscamos alguien con foco en producto.",
        `📌 ${b("Perfil requerido")}:\n- TypeScript: 3+ años\n- React: Avanzado`,
        `📋 ${b("Responsabilidades")}:\n- Diseñar interfaces\n- Revisar PRs`,
        `🧩 ${b("Detalles")}:\nHorario flexible y equipo distribuido.`,
        `🎁 ${b("Ventajas")}:\nCapacitación anual.`,
        `💼 ${b("Beneficios")}:\n- Seguro médico`,
        `👉 ${b("Postúlate directamente en nuestro portal:")}\n${PUBLIC_URL}`,
        "#ingenierofrontend #tecnologia #remoto #acmelabs",
      ].join("\n\n")
    )
  })

  it("omits details when they duplicate the description", () => {
    const sharedText =
      "Buscamos una persona para liderar la arquitectura frontend del producto principal."
    const text = buildLinkedInVacancyPostText({
      title: "Lead Frontend",
      description: sharedText,
      details: sharedText,
      publicUrl: PUBLIC_URL,
      labels: LABELS,
    })

    expect(text).not.toContain(`${toBoldUnicode("Detalles")}:`)
    expect(text).toContain(sharedText)
    expect(text).toContain(PUBLIC_URL)
  })

  it("truncates long bodies to 3000 characters while keeping the public URL at the end", () => {
    const longDescription = "Descripción detallada del puesto. ".repeat(150)
    const text = buildLinkedInVacancyPostText({
      title: "Rol muy extenso",
      description: longDescription,
      publicUrl: PUBLIC_URL,
      labels: LABELS,
    })

    expect(text.length).toBeLessThanOrEqual(LINKEDIN_POST_MAX_LENGTH)
    expect(
      text.endsWith(`\n\n👉 ${toBoldUnicode(LABELS.applyHere)}\n${PUBLIC_URL}`)
    ).toBe(true)
    expect(text).toContain("…\n\n👉")
    expect(text).not.toContain("#rolmuyextenso")
  })

  it("drops hashtags before truncating the body when only they do not fit", () => {
    const input = {
      title: "Ingeniero Frontend",
      companyName: "Acme Labs",
      description: "Descripción breve del puesto.",
      publicUrl: PUBLIC_URL,
      labels: LABELS,
    }
    const full = buildLinkedInVacancyPostText(input)
    const tailIndex = full.indexOf("\n\n#")
    expect(tailIndex).toBeGreaterThan(0)

    const withoutTags = full.slice(0, tailIndex)
    const trimmed = buildLinkedInVacancyPostText({
      ...input,
      maxLength: full.length - 5,
    })

    expect(trimmed).toBe(withoutTags)
    expect(trimmed).not.toContain("#")
    expect(trimmed).not.toContain("…")
  })

  it("keeps the URL at the start when the link block alone exceeds maxLength", () => {
    const text = buildLinkedInVacancyPostText({
      title: "Rol",
      description: "Descripción",
      publicUrl: PUBLIC_URL,
      labels: LABELS,
      maxLength: 25,
    })

    expect(text.length).toBe(25)
    expect(text).toBe(PUBLIC_URL.slice(0, 25))
  })
})
