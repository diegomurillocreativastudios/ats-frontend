/**
 * Backend simulado del flujo post-aplicación (solo desarrollo, datos en memoria).
 * Cumple los contratos propuestos, incluidas las fases que el backend real aún no tiene.
 *
 *   node scripts/mock-post-apply-backend.mjs
 *   NEXT_PUBLIC_POST_APPLY_ACCESS=true NEXT_PUBLIC_API_URL=http://localhost:5055 \
 *     API_URL=http://localhost:5055 npm run dev -- -p 3100
 *
 * Vacante: http://localhost:3100/portal-oportunidades/desarrollador-demo
 * Los "correos" (código y confirmación) se imprimen en esta terminal.
 * Cuenta ya activa: activa@ejemplo.com / ClaveSegura1!
 */
import { createServer } from "node:http"
import { randomInt, randomUUID } from "node:crypto"

const PORT = Number(process.env.MOCK_PORT ?? 5055)
const APP_URL = process.env.MOCK_APP_URL ?? "http://localhost:3100"

const vacancy = {
  id: "91de0000-0000-4000-8000-000000000001",
  publicSlug: "desarrollador-demo",
  title: "Desarrollador demo",
  description: "Vacante simulada para probar el flujo post-aplicación.",
  company: { id: "c1", name: "Empresa demo", hasLogo: false },
  countryCode: "SV",
  stateCode: "SS",
  department: { id: "d1", code: "it", displayName: "Tecnología" },
  modality: { id: "m1", code: "remote", displayName: "Remoto" },
  dataProtectionLaws: [],
}

/** correo → { id, email, password, firstName, lastName, applications } */
const users = new Map()
const codes = new Map()
const sessions = new Map()

function createUser(email, extra = {}) {
  const user = {
    id: randomUUID(),
    email,
    password: null,
    firstName: "",
    lastName: "",
    applications: [],
    ...extra,
  }
  users.set(email, user)
  return user
}

function createApplication(user, jobTitle, vacancyId, appliedAt = new Date()) {
  const names = ["Applied", "Screening", "Interview", "Offer"]
  const row = {
    id: randomUUID(),
    vacancyId,
    applicationSource: 1,
    jobTitle,
    companyLine: vacancy.company.name,
    statusLabel: "Active",
    statusKey: "Active",
    progressCurrent: 1,
    totalStages: names.length,
    currentStageId: "s1",
    currentStageName: names[0],
    canWithdraw: true,
    appliedAt: appliedAt.toISOString(),
    stages: names.map((name, i) => ({
      id: `s${i + 1}`,
      name,
      order: i + 1,
      status: i === 0 ? "current" : "pending",
    })),
  }
  user.applications.unshift(row)
  return row
}

const active = createUser("activa@ejemplo.com", {
  password: "ClaveSegura1!",
  firstName: "Ana",
  lastName: "Activa",
})
createApplication(active, "Analista demo", randomUUID(), new Date("2026-11-03T15:00:00Z"))

function sendMail(to, subject, body) {
  console.log(`\n[correo] para: ${to}\n  asunto: ${subject}\n  ${body}`)
}

function openSession(user) {
  const accessToken = randomUUID()
  sessions.set(accessToken, user)
  return { accessToken, refreshToken: randomUUID(), expiresIn: 3600 }
}

const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase()

const publicRoutes = {
  "GET /api/vacantes": () => [
    200,
    { items: [vacancy], page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
  ],
  [`GET /api/vacantes/by-public-slug/${vacancy.publicSlug}`]: () => [200, vacancy],
  [`GET /api/vacantes/${vacancy.id}`]: () => [200, vacancy],
  "GET /api/identity-document-types": () => [
    200,
    [{ id: "11111111-1111-4111-8111-111111111111", code: "DUI", name: "DUI" }],
  ],
  "POST /api/candidate/personal-appliance": ({ form }) => {
    const data = JSON.parse(String(form.get("candidate")))
    const email = normalizeEmail(data.email)
    const user = users.get(email) ?? createUser(email)
    if (user.applications.some((a) => a.vacancyId === vacancy.id)) {
      return [409, { code: "ALREADY_APPLIED", message: "Already applied." }]
    }
    if (!user.password) {
      user.firstName = data.firstName
      user.lastName = data.lastName
    }
    const row = createApplication(user, vacancy.title, vacancy.id)
    const portal = `/portal-candidato?postulacion=${row.id}`
    const path = user.password
      ? portal
      : `/auth/registrarse?from=${encodeURIComponent(portal)}`
    sendMail(email, `Recibimos tu postulación a ${vacancy.title}`, `${APP_URL}${path}`)
    return [
      200,
      {
        message: "Tu postulación fue recibida.",
        authAndConsentVerification: true,
        consentId: randomUUID(),
        applicationId: row.id,
        vacancyId: vacancy.id,
        appliedAt: row.appliedAt,
      },
    ]
  },
  "POST /auth/register/otp/request": ({ json }) => {
    const email = normalizeEmail(json.email)
    if (users.get(email)?.password) {
      sendMail(email, "Ya tienes cuenta", `${APP_URL}/auth/iniciar-sesion`)
    } else {
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0")
      codes.set(email, code)
      sendMail(email, "Tu código de registro", code)
    }
    return [200, { message: "Si el correo es válido, te enviamos un código." }]
  },
  "POST /auth/register/otp/check": ({ json }) =>
    codes.get(normalizeEmail(json.email)) === json.code
      ? [200, { message: "ok" }]
      : [401, { detail: "invalid" }],
  "POST /auth/register/otp/verify": ({ json }) => {
    const email = normalizeEmail(json.email)
    if (!codes.has(email) || codes.get(email) !== json.code) {
      return [401, { detail: "invalid" }]
    }
    codes.delete(email)
    const user = users.get(email) ?? createUser(email)
    user.password = json.password
    return [200, openSession(user)]
  },
  "POST /login": ({ json }) => {
    const user = users.get(normalizeEmail(json.email))
    return user?.password && user.password === json.password
      ? [200, openSession(user)]
      : [401, { message: "Credenciales inválidas." }]
  },
}

const DEMO_CV = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF")

const candidateRoutes = {
  "GET /api/candidate/profile/cv": () => [200, DEMO_CV],
  "GET /api/auth/session": ({ user }) => [
    200,
    {
      user: {
        id: user.id,
        email: user.email,
        name: `${user.firstName} ${user.lastName}`.trim() || user.email,
        role: "Candidate",
      },
    },
  ],
  "GET /api/candidate/dashboard": ({ user }) => [
    200,
    {
      greetingName: user.firstName || null,
      stats: {
        activeApplications: user.applications.length,
        pendingEvaluations: 2,
        upcomingInterviews: 0,
        unreadMessages: 0,
      },
      applications: user.applications,
      activities: [],
    },
  ],
  "GET /api/candidate/profile": ({ user }) => [
    200,
    {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: "77778888",
      country: "SV",
      nationalId: "01234567-8",
      identityDocumentTypeId: "11111111-1111-4111-8111-111111111111",
      minSalary: 1500,
      hasCvFile: true,
      authAndConsentVerification: true,
    },
  ],
  "GET /api/candidate/auth-consent": () => [
    200,
    {
      authAndConsentVerification: true,
      currentDocumentVersion: "v1",
      acceptedDocumentVersion: "v1",
      requiresReacceptance: false,
    },
  ],
  [`GET /api/candidate/applications/by-vacancy/${vacancy.id}`]: ({ user }) => {
    const row = user.applications.find((a) => a.vacancyId === vacancy.id)
    return [
      200,
      { hasApplied: Boolean(row), applicationId: row?.id, statusKey: row?.statusKey },
    ]
  },
}

async function readBody(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  const type = request.headers["content-type"] ?? ""
  if (type.includes("multipart/form-data")) {
    return { form: await new Response(body, { headers: { "content-type": type } }).formData() }
  }
  try {
    return { json: JSON.parse(body.toString() || "{}") }
  } catch {
    return { json: {} }
  }
}

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, `http://localhost:${PORT}`)
  const key = `${request.method} ${pathname}`
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, "")
  const user = sessions.get(token)

  let result = [404, { message: `Sin simular: ${key}` }]
  try {
    const body = await readBody(request)
    if (publicRoutes[key]) result = publicRoutes[key](body)
    else if (candidateRoutes[key]) {
      result = user ? candidateRoutes[key]({ ...body, user }) : [401, {}]
    }
  } catch (error) {
    result = [500, { message: String(error) }]
  }

  console.log(result[0], key)
  const isFile = Buffer.isBuffer(result[1])
  response.writeHead(result[0], {
    "Content-Type": isFile ? "application/pdf" : "application/json",
  })
  response.end(isFile ? result[1] : JSON.stringify(result[1]))
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Backend simulado en http://localhost:${PORT}`)
})
