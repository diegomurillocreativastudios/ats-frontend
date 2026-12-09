import {
  buildVacancyStory,
  type VacancyContentBlock,
} from "@/lib/public-vacancy-content"
import { formatRequirementKey } from "@/lib/vacancies/format-requirement-key"

export const LINKEDIN_POST_MAX_LENGTH = 3000
const LINKEDIN_SHARE_OFFSITE_BASE =
  "https://www.linkedin.com/sharing/share-offsite/"
const MAX_HASHTAGS = 5

const EMOJI = {
  title: "🚀",
  company: "🏢",
  location: "📍",
  requirements: "📌",
  responsibilities: "📋",
  details: "🧩",
  advantages: "🎁",
  benefits: "💼",
  apply: "👉",
} as const

const BOLD_UPPER_A = 0x1d400
const BOLD_LOWER_A = 0x1d41a
const BOLD_DIGIT_ZERO = 0x1d7ce

export interface LinkedInVacancyPostLabels {
  requirements: string
  responsibilities: string
  details: string
  advantages: string
  benefits: string
  applyHere: string
}

export interface LinkedInVacancyShareInput {
  title?: string | null
  companyName?: string | null
  departmentLabel?: string | null
  modalityLabel?: string | null
  description?: string | null
  requirements?: unknown
  responsibilities?: unknown
  details?: string | null
  advantages?: string | null
  benefits?: unknown
  publicUrl: string
  labels: LinkedInVacancyPostLabels
  maxLength?: number
}

function readTrimmedString(value: unknown): string {
  if (value == null) return ""
  return String(value).trim()
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function joinNonEmpty(parts: string[], separator: string): string {
  return parts.filter(Boolean).join(separator)
}

/**
 * Maps ASCII letters and digits to Unicode Mathematical Bold so the text stays
 * bold after copying. Accents are kept as combining marks on the bold base letter.
 */
export function toBoldUnicode(value: string): string {
  return value.normalize("NFD").replace(/[A-Za-z0-9]/g, (char) => {
    const code = char.charCodeAt(0)
    if (code >= 65 && code <= 90) {
      return String.fromCodePoint(BOLD_UPPER_A + code - 65)
    }
    if (code >= 97 && code <= 122) {
      return String.fromCodePoint(BOLD_LOWER_A + code - 97)
    }
    return String.fromCodePoint(BOLD_DIGIT_ZERO + code - 48)
  })
}

function toHashtag(value: string): string {
  const compact = readTrimmedString(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toLowerCase()
  return compact ? `#${compact}` : ""
}

function buildHashtags(values: string[]): string {
  const tags: string[] = []
  for (const value of values) {
    const tag = toHashtag(value)
    if (tag && !tags.includes(tag)) tags.push(tag)
    if (tags.length >= MAX_HASHTAGS) break
  }
  return tags.join(" ")
}

function normalizeStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => readTrimmedString(item))
      .filter(Boolean)
  }
  if (typeof value === "string") {
    return value
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•–]\s+/, "").trim())
      .filter(Boolean)
  }
  return []
}

function formatRequirementValue(value: unknown): string {
  if (value == null) return ""
  if (typeof value === "string") return value.trim()
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value)
  }
  if (Array.isArray(value)) {
    return value
      .map((entry) => formatRequirementValue(entry))
      .filter(Boolean)
      .join(", ")
  }
  if (isPlainRecord(value)) {
    return Object.entries(value)
      .map(([key, nested]) => {
        const nestedText = formatRequirementValue(nested)
        if (!nestedText) return ""
        const label = formatRequirementKey(key)
        return label ? `${label}: ${nestedText}` : nestedText
      })
      .filter(Boolean)
      .join(", ")
  }
  return ""
}

function normalizeRequirementsList(value: unknown): string[] {
  if (Array.isArray(value) || typeof value === "string") {
    return normalizeStringList(value)
  }
  if (!isPlainRecord(value)) return []

  return Object.entries(value)
    .filter(([key]) => {
      const normalized = key.trim()
      return normalized !== "" && !normalized.startsWith("additionalProp")
    })
    .map(([key, entry]) => {
      const label = formatRequirementKey(key)
      const text = formatRequirementValue(entry)
      if (!label) return text
      if (!text) return label
      return `${label}: ${text}`
    })
    .filter(Boolean)
}

function blocksToPlainText(blocks: VacancyContentBlock[]): string {
  if (blocks.length === 0) return ""
  const parts: string[] = []
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index]
    const previous = index > 0 ? blocks[index - 1] : null
    const separator =
      index === 0 ? "" : previous?.kind === "heading" ? "\n" : "\n\n"

    if (block.kind === "heading") {
      parts.push(`${separator}${toBoldUnicode(block.text)}`)
    } else if (block.kind === "paragraph") {
      parts.push(`${separator}${block.text}`)
    } else if (block.kind === "list" && block.items.length > 0) {
      const lines = block.items.map((item) => `- ${item}`).join("\n")
      parts.push(`${separator}${lines}`)
    }
  }
  return parts.join("").trim()
}

function formatSectionHeading(emoji: string, label: string): string {
  const text = readTrimmedString(label)
  return text ? `${emoji} ${toBoldUnicode(text)}:` : emoji
}

function formatBulletSection(
  emoji: string,
  label: string,
  items: string[]
): string {
  if (items.length === 0) return ""
  const list = items.map((item) => `- ${item}`).join("\n")
  return joinNonEmpty([formatSectionHeading(emoji, label), list], "\n")
}

function formatBlockSection(
  emoji: string,
  label: string,
  blocks: VacancyContentBlock[]
): string {
  const text = blocksToPlainText(blocks)
  if (!text) return ""
  return joinNonEmpty([formatSectionHeading(emoji, label), text], "\n")
}

/**
 * Builds the official LinkedIn share-offsite URL for a public vacancy URL.
 */
export function buildLinkedInShareUrl(publicUrl: string): string {
  const normalized = readTrimmedString(publicUrl)
  return `${LINKEDIN_SHARE_OFFSITE_BASE}?url=${encodeURIComponent(normalized)}`
}

/**
 * Builds plain-text public vacancy copy for LinkedIn, excluding internal fields
 * (salary, laws, scales, catalog IDs). The public application URL is always kept
 * within `maxLength`; hashtags are dropped first, then the body is truncated.
 */
export function buildLinkedInVacancyPostText(
  input: LinkedInVacancyShareInput
): string {
  const maxLength = Math.max(1, input.maxLength ?? LINKEDIN_POST_MAX_LENGTH)
  const publicUrl = readTrimmedString(input.publicUrl)
  const applyHere = readTrimmedString(input.labels.applyHere)

  const linkBlock = joinNonEmpty(
    [
      applyHere ? `${EMOJI.apply} ${toBoldUnicode(applyHere)}` : "",
      publicUrl,
    ],
    "\n"
  )

  const title = readTrimmedString(input.title)
  const companyName = readTrimmedString(input.companyName)
  const departmentLabel = readTrimmedString(input.departmentLabel)
  const modalityLabel = readTrimmedString(input.modalityLabel)
  const metaLine = joinNonEmpty([departmentLabel, modalityLabel], " · ")

  const header = joinNonEmpty(
    [
      title ? `${EMOJI.title} ${toBoldUnicode(title)}` : "",
      companyName ? `${EMOJI.company} ${companyName}` : "",
      metaLine ? `${EMOJI.location} ${metaLine}` : "",
    ],
    "\n"
  )

  const story = buildVacancyStory({
    title: title || undefined,
    description: input.description,
    details: input.details,
    advantages: input.advantages,
    requirements: normalizeRequirementsList(input.requirements),
    responsibilities: normalizeStringList(input.responsibilities),
    benefits: normalizeStringList(input.benefits),
  })

  const body = [
    header,
    blocksToPlainText(story.description),
    formatBulletSection(
      EMOJI.requirements,
      input.labels.requirements,
      story.requirements
    ),
    formatBulletSection(
      EMOJI.responsibilities,
      input.labels.responsibilities,
      story.responsibilities
    ),
    formatBlockSection(EMOJI.details, input.labels.details, story.details),
    formatBlockSection(
      EMOJI.advantages,
      input.labels.advantages,
      story.advantages
    ),
    formatBulletSection(EMOJI.benefits, input.labels.benefits, story.benefits),
  ]
    .filter(Boolean)
    .join("\n\n")

  const hashtags = buildHashtags([
    title,
    departmentLabel,
    modalityLabel,
    companyName,
  ])
  const separator = "\n\n"

  if (!linkBlock) {
    return truncateBody(body, maxLength)
  }

  if (linkBlock.length > maxLength) {
    return publicUrl.slice(0, maxLength)
  }

  const withHashtags = joinNonEmpty([body, linkBlock, hashtags], separator)
  if (withHashtags.length <= maxLength) {
    return withHashtags
  }

  const withLink = joinNonEmpty([body, linkBlock], separator)
  if (withLink.length <= maxLength) {
    return withLink
  }

  if (!body) {
    return linkBlock
  }

  const bodyBudget = maxLength - separator.length - linkBlock.length
  if (bodyBudget <= 0) {
    return linkBlock
  }
  const truncatedBody = truncateBody(body, bodyBudget)
  return `${truncatedBody}${separator}${linkBlock}`
}

function truncateBody(body: string, maxLength: number): string {
  if (body.length <= maxLength) return body
  if (maxLength === 1) return "…"
  const cut = body
    .slice(0, maxLength - 1)
    .trimEnd()
    .replace(/[\uD800-\uDBFF]$/, "")
  return `${cut}…`
}
