import { describe, expect, it } from "vitest"
import {
  formatApplicationSourceBadge,
  isPersonalApplicationSource,
  mapApplicationSourceLabel,
} from "@/lib/application-source"
import {
  buildPublicApplyFormData,
  formatPublicApplyMinSalaryDisplay,
  getPublicApplyErrorMessage,
  isAllowedCvFile,
  isAlreadyAppliedConflict,
  isCvFileWithinSizeLimit,
  isValidEmailFormat,
  parsePublicApplyFieldErrors,
  parsePublicApplyMinSalary,
  PUBLIC_CV_MAX_BYTES,
  sanitizePublicApplySalaryInput,
} from "@/lib/public-vacancy-apply"

describe("application source labels", () => {
  it("maps 1 to Personal and 0 to Recruiter", () => {
    expect(mapApplicationSourceLabel(1)).toBe("Personal")
    expect(mapApplicationSourceLabel(0)).toBe("Recruiter")
  })

  it("formats badge for Personal when applicationSource = 1", () => {
    expect(formatApplicationSourceBadge(1)).toBe("Personal")
  })

  it("formats badge for Recruiter when applicationSource = 0", () => {
    expect(formatApplicationSourceBadge(0)).toBe("Recruiter")
  })

  it("defaults missing source to Recruiter", () => {
    expect(formatApplicationSourceBadge(undefined)).toBe("Recruiter")
  })

  it("returns Origen desconocido for unexpected numeric values", () => {
    expect(formatApplicationSourceBadge(99)).toBe("Origen desconocido")
  })

  it("detects personal application source for icon badges", () => {
    expect(isPersonalApplicationSource(1)).toBe(true)
    expect(isPersonalApplicationSource(0)).toBe(false)
    expect(isPersonalApplicationSource(undefined)).toBe(false)
  })
})

describe("public vacancy apply helpers", () => {
  it("validates email format", () => {
    expect(isValidEmailFormat("a@b.co")).toBe(true)
    expect(isValidEmailFormat("bad")).toBe(false)
    expect(isValidEmailFormat("")).toBe(false)
  })

  it("accepts pdf by extension or mime and rejects docx", () => {
    expect(isAllowedCvFile(new File([], "cv.pdf", { type: "application/pdf" }))).toBe(true)
    expect(isAllowedCvFile(new File([], "cv.PDF", { type: "" }))).toBe(true)
    expect(isAllowedCvFile(new File([], "cv.docx", { type: "" }))).toBe(false)
    expect(
      isAllowedCvFile(
        new File([], "cv", {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        })
      )
    ).toBe(false)
    expect(isAllowedCvFile(new File([], "cv.doc", { type: "" }))).toBe(false)
  })

  it("rejects files larger than 35 MB", () => {
    const oversized = {
      name: "cv.pdf",
      type: "application/pdf",
      size: PUBLIC_CV_MAX_BYTES + 1,
    } as File
    const ok = {
      name: "cv.pdf",
      type: "application/pdf",
      size: PUBLIC_CV_MAX_BYTES,
    } as File
    expect(isCvFileWithinSizeLimit(oversized)).toBe(false)
    expect(isCvFileWithinSizeLimit(ok)).toBe(true)
  })

  it("returns specific messages for 403, 404, 413, 415, 422 and 429", () => {
    expect(getPublicApplyErrorMessage(403, {})).toContain("coincidir")
    expect(getPublicApplyErrorMessage(404, {})).toContain("disponible")
    expect(getPublicApplyErrorMessage(413, {}, 36 * 1024 * 1024)).toBe(
      "Limite para CVs de Candidatos 35 Mb, este archivo tiene 36 Mb"
    )
    expect(getPublicApplyErrorMessage(415, {})).toMatch(/PDF válido|coincide/)
    expect(getPublicApplyErrorMessage(422, {})).toContain("procesar")
    expect(getPublicApplyErrorMessage(429, {})).toContain("Demasiados intentos")
    expect(
      getPublicApplyErrorMessage(429, {
        message: "Demasiados intentos. Probá de nuevo más tarde.",
      })
    ).toBe("Demasiados intentos. Probá de nuevo más tarde.")
  })

  it("maps 400 to unsupported format fallback instead of size", () => {
    expect(getPublicApplyErrorMessage(400, {})).toContain("Formato")
    expect(
      getPublicApplyErrorMessage(400, { message: "SVG no permitido" })
    ).toBe("SVG no permitido")
  })

  it("falls back to generic unexpected error for unknown statuses", () => {
    expect(getPublicApplyErrorMessage(500, {})).toContain("error inesperado")
  })

  it("maps documentType required 400 without calling it a file format error", () => {
    expect(
      getPublicApplyErrorMessage(
        400,
        "documentTypeCode or documentTypeId is required when nationalId is provided."
      )
    ).toMatch(/tipo de documento/i)
    expect(
      getPublicApplyErrorMessage(
        400,
        '"documentTypeCode or documentTypeId is required when nationalId is provided."'
      )
    ).toMatch(/tipo de documento/i)
    expect(
      getPublicApplyErrorMessage(
        400,
        "documentTypeCode or documentTypeId is required when nationalId is provided."
      )
    ).not.toMatch(/Formato de archivo/i)
  })

  it("maps AUTH_CONSENT error codes from personal-appliance", () => {
    expect(
      getPublicApplyErrorMessage(400, { code: "AUTH_CONSENT_VALIDATION" })
    ).toContain("autorización")
    expect(
      getPublicApplyErrorMessage(400, { code: "AUTH_CONSENT_REQUIRED" })
    ).toContain("aceptar la autorización")
    expect(
      getPublicApplyErrorMessage(400, {
        title: "One or more validation errors occurred.",
        errors: { AuthConsent: ["The AuthConsent field is required."] },
      })
    ).toContain("aceptar la autorización")
    expect(
      getPublicApplyErrorMessage(409, { code: "AUTH_CONSENT_VERSION_MISMATCH" })
    ).toContain("actualizó")
    expect(
      getPublicApplyErrorMessage(409, {
        code: "AUTH_CONSENT_NATIONAL_ID_CONFLICT",
      })
    ).toContain("documento de identidad")
  })

  it("maps ALREADY_APPLIED 409 without treating consent 409 the same", () => {
    expect(
      isAlreadyAppliedConflict(409, { code: "ALREADY_APPLIED", message: "x" })
    ).toBe(true)
    expect(
      isAlreadyAppliedConflict(409, {
        code: "AUTH_CONSENT_VERSION_MISMATCH",
      })
    ).toBe(false)
    expect(
      getPublicApplyErrorMessage(409, {
        code: "ALREADY_APPLIED",
        message: "Candidate has already applied to this vacancy.",
      })
    ).toContain("Ya postulaste")
    expect(
      getPublicApplyErrorMessage(409, {
        message: "Candidate has already applied to this vacancy.",
      })
    ).toContain("Ya postulaste")
  })

  it("prefers backend message on 422 when present", () => {
    expect(
      getPublicApplyErrorMessage(422, {
        message: "Unsupported CV file format. Allowed format: PDF.",
      })
    ).toBe("Unsupported CV file format. Allowed format: PDF.")
  })

  it("returns English fallbacks when locale is en", () => {
    expect(getPublicApplyErrorMessage(403, {}, undefined, "en")).toMatch(
      /must match/i
    )
    expect(getPublicApplyErrorMessage(400, {}, undefined, "en")).toMatch(
      /Unsupported file format/i
    )
    expect(getPublicApplyErrorMessage(500, {}, undefined, "en")).toMatch(
      /unexpected error/i
    )
  })

  it("shows the backend English message as-is on 400", () => {
    expect(
      getPublicApplyErrorMessage(
        400,
        { message: "Country is required." },
        undefined,
        "en"
      )
    ).toBe("Country is required.")
  })

  it("parses ASP.NET-style errors dictionary", () => {
    const parsed = parsePublicApplyFieldErrors({
      errors: { email: ["Correo inválido"], firstName: "Requerido" },
    })
    expect(parsed.email).toBe("Correo inválido")
    expect(parsed.firstName).toBe("Requerido")
  })

  it("sanitizes and parses minSalary helpers", () => {
    expect(sanitizePublicApplySalaryInput("1a2b3.4c5")).toBe("123.45")
    expect(sanitizePublicApplySalaryInput("12.34.56")).toBe("12.3456")
    expect(parsePublicApplyMinSalary("")).toBeNull()
    expect(parsePublicApplyMinSalary("-1")).toBeNull()
    expect(parsePublicApplyMinSalary("1500.50")).toBe(1500.5)
    expect(parsePublicApplyMinSalary("0")).toBe(0)
    expect(formatPublicApplyMinSalaryDisplay("1500.5")).toBe("1500.50")
    expect(formatPublicApplyMinSalaryDisplay("")).toBe("")
  })

  it("builds FormData with expected keys", () => {
    const file = new File(["%PDF"], "x.pdf", { type: "application/pdf" })
    const fd = buildPublicApplyFormData("vacancy-123", {
      firstName: " Ana ",
      lastName: "López",
      email: "a@b.co",
      phone: "",
      linkedinUrl: "https://in",
      websiteUrl: "",
      source: "linkedin",
      notes: "hola",
      cvFile: file,
    }, "EN")
    expect(fd.get("vacancyId")).toBe("vacancy-123")
    expect(fd.get("outputLanguage")).toBe("EN")
    expect(fd.get("cvFile")).toBe(file)
    const candidate = JSON.parse(String(fd.get("candidate") ?? "{}")) as Record<
      string,
      unknown
    >
    expect(candidate.firstName).toBe("Ana")
    expect(candidate.lastName).toBe("López")
    expect(candidate.email).toBe("a@b.co")
    expect(candidate.source).toBe("linkedin")
    expect(candidate.notes).toBe("hola")
    expect(candidate).not.toHaveProperty("outputLanguage")
    expect(candidate).not.toHaveProperty("minSalary")
    expect(candidate).not.toHaveProperty("jobPreferences")
  })

  it("includes minSalary as a number in candidate JSON when provided", () => {
    const file = new File(["%PDF"], "x.pdf", { type: "application/pdf" })
    const fd = buildPublicApplyFormData(
      "vacancy-123",
      {
        firstName: "Ana",
        lastName: "López",
        email: "a@b.co",
        minSalary: 1500.5,
        cvFile: file,
      },
      "ES"
    )
    const candidate = JSON.parse(String(fd.get("candidate") ?? "{}")) as Record<
      string,
      unknown
    >
    expect(candidate.minSalary).toBe(1500.5)
    expect(typeof candidate.minSalary).toBe("number")
    expect(candidate).not.toHaveProperty("jobPreferences")
  })

  it("appends authConsent JSON when provided", () => {
    const file = new File(["%PDF"], "x.pdf", { type: "application/pdf" })
    const authConsent = {
      documentVersion: "v1",
      documentLocale: "es",
      sectionsAccepted: {
        profileUse: true,
        personalData: true,
        confidentiality: true,
        communications: true,
        nonExclusivity: true,
        electronicSignature: true,
        acceptance: true,
      },
      firstNames: "Ana",
      lastNames: "López",
      signature: "Ana López",
      identityDocument: "123",
      phoneCountryIso2: "SV",
      phoneNationalNumber: "77778888",
      clientDeclaredDate: "2026-08-07",
    }
    const fd = buildPublicApplyFormData("vacancy-123", {
      firstName: "Ana",
      lastName: "López",
      email: "a@b.co",
      cvFile: file,
      authConsent,
    }, "EN")
    expect(JSON.parse(String(fd.get("authConsent") ?? "{}"))).toEqual(authConsent)
    expect(fd.get("outputLanguage")).toBe("EN")
  })
})
