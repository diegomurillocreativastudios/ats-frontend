import type { Metadata } from "next"
import type { ReactNode } from "react"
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
  const t = await getTranslations("Metadata.privacyPolicy")
  const locale = await getLocale()
  return buildPublicPageMetadata({
    title: t("title"),
    description: t("description"),
    canonicalPath: "/privacy-policy",
    origin: readPublicOrigin(),
    robots: INDEX_FOLLOW,
    locale,
  })
}

const TOC_SECTIONS = [
  {
    id: "information-we-collect",
    titleKey: "sections.informationWeCollect.title",
  },
  { id: "how-we-use", titleKey: "sections.howWeUse.title" },
  { id: "linkedin-sign-in", titleKey: "sections.linkedInSignIn.title" },
  { id: "data-sharing", titleKey: "sections.dataSharing.title" },
  { id: "security", titleKey: "sections.dataSecurity.title" },
  { id: "data-retention", titleKey: "sections.dataRetention.title" },
  { id: "your-rights", titleKey: "sections.yourRights.title" },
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

export default async function PrivacyPolicyPage() {
  const t = await getTranslations("PrivacyPolicy")
  const productName = PRIVACY_POLICY_PRODUCT_NAME

  const tocItems = TOC_SECTIONS.map((section) => ({
    id: section.id,
    title: t(section.titleKey),
  }))

  const informationItems = [
    t("sections.informationWeCollect.items.nameEmail"),
    t("sections.informationWeCollect.items.profilePicture"),
    t("sections.informationWeCollect.items.accountIdentifiers"),
    t("sections.informationWeCollect.items.professionalInfo"),
    t("sections.informationWeCollect.items.technicalUsage"),
  ]

  const howWeUseItems = [
    t("sections.howWeUse.items.operate"),
    t("sections.howWeUse.items.authenticate"),
    t("sections.howWeUse.items.recruitment"),
    t("sections.howWeUse.items.support"),
    t("sections.howWeUse.items.improve"),
    t("sections.howWeUse.items.legal"),
  ]

  const linkedInItems = [
    t("sections.linkedInSignIn.items.name"),
    t("sections.linkedInSignIn.items.email"),
    t("sections.linkedInSignIn.items.profilePicture"),
    t("sections.linkedInSignIn.items.linkedInId"),
    t("sections.linkedInSignIn.items.authProvider"),
  ]

  const dataSharingItems = [
    t("sections.dataSharing.items.serviceProviders"),
    t("sections.dataSharing.items.organization"),
    t("sections.dataSharing.items.legal"),
    t("sections.dataSharing.items.protection"),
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
            id="information-we-collect"
            title={t("sections.informationWeCollect.title")}
          >
            <p>{t("sections.informationWeCollect.p1")}</p>
            <p>{t("sections.informationWeCollect.p2")}</p>
            <PolicyList items={informationItems} />
          </PolicySection>

          <PolicySection id="how-we-use" title={t("sections.howWeUse.title")}>
            <p>{t("sections.howWeUse.p1")}</p>
            <PolicyList items={howWeUseItems} />
            <p>{t("sections.howWeUse.p2", { productName })}</p>
          </PolicySection>

          <PolicySection
            id="linkedin-sign-in"
            title={t("sections.linkedInSignIn.title")}
          >
            <p>{t("sections.linkedInSignIn.p1")}</p>
            <PolicyList items={linkedInItems} />
            <p>{t("sections.linkedInSignIn.p2")}</p>
          </PolicySection>

          <PolicySection
            id="data-sharing"
            title={t("sections.dataSharing.title")}
          >
            <p>{t("sections.dataSharing.p1")}</p>
            <PolicyList items={dataSharingItems} />
          </PolicySection>

          <PolicySection
            id="security"
            title={t("sections.dataSecurity.title")}
          >
            <p>{t("sections.dataSecurity.p1")}</p>
          </PolicySection>

          <PolicySection
            id="data-retention"
            title={t("sections.dataRetention.title")}
          >
            <p>{t("sections.dataRetention.p1")}</p>
          </PolicySection>

          <PolicySection
            id="your-rights"
            title={t("sections.yourRights.title")}
          >
            <p>{t("sections.yourRights.p1")}</p>
            <p>{t("sections.yourRights.p2")}</p>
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
