import type { Metadata } from "next"
import type { ReactNode } from "react"
import Link from "next/link"
import { getLocale, getTranslations } from "next-intl/server"
import { PrivacyPolicyChrome } from "@/components/public/privacy-policy-chrome"
import {
  PRIVACY_POLICY_CONTACT_EMAIL,
  PRIVACY_POLICY_PRODUCT_NAME,
} from "@/lib/legal/privacy-policy"
import { publicOpportunitiesTheme as theme } from "@/lib/public-opportunities-theme"
import {
  buildPublicPageMetadata,
  INDEX_FOLLOW,
} from "@/lib/seo/public-metadata"
import { readPublicOrigin } from "@/lib/seo/site-origin"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata.termsOfService")
  const locale = await getLocale()
  return buildPublicPageMetadata({
    title: t("title"),
    description: t("description"),
    canonicalPath: "/terms-of-service",
    origin: readPublicOrigin(),
    robots: INDEX_FOLLOW,
    locale,
  })
}

const TOC_SECTIONS = [
  { id: "acceptance", titleKey: "sections.acceptance.title" },
  { id: "the-service", titleKey: "sections.theService.title" },
  { id: "accounts", titleKey: "sections.accounts.title" },
  { id: "acceptable-use", titleKey: "sections.acceptableUse.title" },
  {
    id: "content-and-candidate-data",
    titleKey: "sections.contentAndCandidateData.title",
  },
  { id: "linkedin-sign-in", titleKey: "sections.linkedInSignIn.title" },
  {
    id: "intellectual-property",
    titleKey: "sections.intellectualProperty.title",
  },
  { id: "availability", titleKey: "sections.availability.title" },
  { id: "liability", titleKey: "sections.liability.title" },
  { id: "termination", titleKey: "sections.termination.title" },
  { id: "changes", titleKey: "sections.changes.title" },
  { id: "contact", titleKey: "sections.contact.title" },
] as const

interface PolicySectionProps {
  title: string
  children: ReactNode
  id: string
}

function PolicySection({ title, children, id }: PolicySectionProps) {
  return (
    <section
      id={id}
      className="scroll-mt-24 space-y-3 border-t border-border pt-8"
    >
      <h2 className="font-display text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
        {title}
      </h2>
      <div className="space-y-3 text-base leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  )
}

interface PolicyListProps {
  items: string[]
}

function PolicyList({ items }: PolicyListProps) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

export default async function TermsOfServicePage() {
  const t = await getTranslations("TermsOfService")
  const productName = PRIVACY_POLICY_PRODUCT_NAME

  const tocItems = TOC_SECTIONS.map((section) => ({
    id: section.id,
    title: t(section.titleKey),
  }))

  const theServiceItems = [
    t("sections.theService.items.vacancies"),
    t("sections.theService.items.candidates"),
    t("sections.theService.items.interviews"),
    t("sections.theService.items.reports"),
  ]

  const accountItems = [
    t("sections.accounts.items.admin"),
    t("sections.accounts.items.recruiter"),
    t("sections.accounts.items.candidate"),
    t("sections.accounts.items.publicApplicant"),
  ]

  const acceptableUseItems = [
    t("sections.acceptableUse.items.lawful"),
    t("sections.acceptableUse.items.accurate"),
    t("sections.acceptableUse.items.noAbuse"),
    t("sections.acceptableUse.items.credentials"),
  ]

  return (
    <div className="relative flex min-h-screen flex-col bg-ats-warm-white text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className={theme.heroGradientShort} />
        <div
          className={`absolute left-[-8%] top-6 h-56 w-56 ${theme.orbTerracotta}`}
        />
        <div
          className={`absolute right-[4%] top-10 h-64 w-64 ${theme.orbCobre}`}
        />
      </div>

      <PrivacyPolicyChrome
        tocLabel={t("toc.label")}
        tocItems={tocItems}
        homeAriaLabel={t("header.homeAriaLabel")}
        openMenuLabel={t("toc.openMenu")}
        closeMenuLabel={t("toc.closeMenu")}
      >
        <article className="min-w-0 max-w-3xl space-y-0">
          <header className="space-y-4 pb-2">
            <p className="text-xs font-medium uppercase tracking-[0.24em] text-ats-cobre">
              {t("page.eyebrow")}
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              {t("page.title")}
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground">
              {t("page.intro", { productName })}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("page.lastUpdated")}
            </p>
          </header>

          <PolicySection
            id="acceptance"
            title={t("sections.acceptance.title")}
          >
            <p>{t("sections.acceptance.p1", { productName })}</p>
          </PolicySection>

          <PolicySection
            id="the-service"
            title={t("sections.theService.title")}
          >
            <p>{t("sections.theService.p1", { productName })}</p>
            <PolicyList items={theServiceItems} />
          </PolicySection>

          <PolicySection id="accounts" title={t("sections.accounts.title")}>
            <p>{t("sections.accounts.p1")}</p>
            <PolicyList items={accountItems} />
          </PolicySection>

          <PolicySection
            id="acceptable-use"
            title={t("sections.acceptableUse.title")}
          >
            <p>{t("sections.acceptableUse.p1")}</p>
            <PolicyList items={acceptableUseItems} />
          </PolicySection>

          <PolicySection
            id="content-and-candidate-data"
            title={t("sections.contentAndCandidateData.title")}
          >
            <p>{t("sections.contentAndCandidateData.p1")}</p>
            <p>
              {t.rich("sections.contentAndCandidateData.p2", {
                privacyPolicy: (chunks) => (
                  <Link
                    href="/privacy-policy"
                    className={`font-medium ${theme.linkAccent} underline-offset-4 hover:underline`}
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          </PolicySection>

          <PolicySection
            id="linkedin-sign-in"
            title={t("sections.linkedInSignIn.title")}
          >
            <p>{t("sections.linkedInSignIn.p1")}</p>
          </PolicySection>

          <PolicySection
            id="intellectual-property"
            title={t("sections.intellectualProperty.title")}
          >
            <p>{t("sections.intellectualProperty.p1", { productName })}</p>
          </PolicySection>

          <PolicySection
            id="availability"
            title={t("sections.availability.title")}
          >
            <p>{t("sections.availability.p1")}</p>
          </PolicySection>

          <PolicySection id="liability" title={t("sections.liability.title")}>
            <p>{t("sections.liability.p1", { productName })}</p>
          </PolicySection>

          <PolicySection
            id="termination"
            title={t("sections.termination.title")}
          >
            <p>{t("sections.termination.p1")}</p>
          </PolicySection>

          <PolicySection id="changes" title={t("sections.changes.title")}>
            <p>{t("sections.changes.p1")}</p>
          </PolicySection>

          <section
            id="contact"
            className="scroll-mt-24 space-y-4 border-t border-border pt-8"
          >
            <div className={`rounded-[28px] p-6 sm:p-8 ${theme.panelAccent}`}>
              <h2 className="font-display text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {t("sections.contact.title")}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                {t("sections.contact.p1")}
              </p>
              <a
                href={`mailto:${PRIVACY_POLICY_CONTACT_EMAIL}`}
                className={`mt-6 min-h-11 ${theme.cta}`}
              >
                {PRIVACY_POLICY_CONTACT_EMAIL}
              </a>
            </div>
          </section>
        </article>
      </PrivacyPolicyChrome>

      <footer className="relative z-0 border-t border-border bg-card/80 px-4 py-6 text-center text-sm text-muted-foreground backdrop-blur-sm sm:px-8 lg:px-12">
        <p>
          &copy; {new Date().getFullYear()} {productName}. {t("footer.copyright")}
        </p>
      </footer>
    </div>
  )
}
