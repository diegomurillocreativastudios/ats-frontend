"use client"

import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import { LayoutDashboard, Users, UserX, Briefcase, Calendar, ClipboardList, BarChart3, Cog } from "lucide-react"
import {
  PortalSidebarFrame,
  SidebarNavItem,
  SidebarUserFooter,
} from "@/components/navigation/portal-sidebar"

const RRHH_HOME_HREF = "/portal-rrhh"
const RRHH_CANDIDATES_HREF = "/portal-rrhh/candidatos"
const RRHH_RESTRICTED_HREF = "/portal-rrhh/candidatos/restringidos"

const primaryNavItems = [
  { href: RRHH_HOME_HREF, labelKey: "home", icon: LayoutDashboard },
  { href: RRHH_CANDIDATES_HREF, labelKey: "candidates", icon: Users },
  { href: RRHH_RESTRICTED_HREF, labelKey: "restricted", icon: UserX },
  { href: "/portal-rrhh/vacantes", labelKey: "vacancies", icon: Briefcase },
  { href: "/portal-rrhh/entrevistas", labelKey: "interviews", icon: Calendar },
  { href: "/portal-rrhh/pruebas", labelKey: "tests", icon: ClipboardList },
  { href: "/portal-rrhh/reportes", labelKey: "reports", icon: BarChart3 },
] as const

const settingsNavItem = {
  href: "/portal-rrhh/configuracion",
  labelKey: "settings",
  icon: Cog,
} as const

function isRrhhNavActive(pathname: string, href: string): boolean {
  if (href === RRHH_HOME_HREF) {
    return pathname === RRHH_HOME_HREF
  }
  const inRestricted =
    pathname === RRHH_RESTRICTED_HREF || pathname.startsWith(`${RRHH_RESTRICTED_HREF}/`)
  if (href === RRHH_RESTRICTED_HREF) {
    return inRestricted
  }
  if (href === RRHH_CANDIDATES_HREF && inRestricted) {
    return false
  }
  if (href === "/portal-rrhh/entrevistas") {
    return (
      pathname.startsWith("/portal-rrhh/entrevistas") ||
      pathname.startsWith("/portal-rrhh/interviews/")
    )
  }
  if (href === "/portal-rrhh/pruebas") {
    return pathname.startsWith("/portal-rrhh/pruebas")
  }
  if (href === "/portal-rrhh/reportes") {
    return pathname.startsWith("/portal-rrhh/reportes")
  }
  if (href === "/portal-rrhh/configuracion") {
    return pathname.startsWith("/portal-rrhh/configuracion")
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

export default function RRHHSidebar() {
  const pathname = usePathname()
  const t = useTranslations("Navigation")
  const tSidebar = useTranslations("Sidebar")

  return (
    <PortalSidebarFrame
      ariaLabel={tSidebar("ariaRRHH")}
      brandAriaLabel={tSidebar("goToPortalSelection")}
      footer={
        <SidebarUserFooter
          fallbackRoleKey="roleRecruiter"
          includeAdminShortcut
        />
      }
    >
      <nav
        className="flex min-h-0 flex-1 flex-col"
        aria-label={tSidebar("menuRRHH")}
      >
        <div className="flex flex-col gap-0.5">
          {primaryNavItems.map((item) => (
            <SidebarNavItem
              key={item.href}
              href={item.href}
              icon={item.icon}
              label={t(item.labelKey)}
              isActive={isRrhhNavActive(pathname, item.href)}
            />
          ))}
        </div>
        <div className="mt-auto flex flex-col gap-0.5 pt-4">
          <SidebarNavItem
            href={settingsNavItem.href}
            icon={settingsNavItem.icon}
            label={t(settingsNavItem.labelKey)}
            isActive={isRrhhNavActive(pathname, settingsNavItem.href)}
          />
        </div>
      </nav>
    </PortalSidebarFrame>
  )
}
