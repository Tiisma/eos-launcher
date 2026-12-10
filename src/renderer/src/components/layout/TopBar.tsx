import { NavLink } from "react-router-dom"
import { useTranslation } from "react-i18next"
import clsx from "clsx"
import { PiBookOpenTextDuotone, PiDiscordLogoDuotone } from "react-icons/pi"

import { SOMBRETERRE_PROFILE } from "@domain/sombreterre/profile"
import emblem from "@renderer/assets/sombreterre/emblem.svg"
import ActivityCenter from "@renderer/components/ui/ActivityCenter"
import SessionButton from "@renderer/components/ui/SessionButton"
import { useExternalLinks } from "@renderer/hooks/useExternalLinks"
import { useSombreterre } from "@renderer/features/sombreterre/contexts/SombreterreContext"

// Both covered by BROWSER_URL_RULES (src/ipc/validation.ts).
const WIKI_URL = "https://tiisma.github.io/EoS_Wiki/"
const DISCORD_URL = "https://discord.gg/8EQmAP2DMX"

/** The wiki in the launcher's language: French for French, English for everything else. */
function wikiUrl(language: string): string {
  return `${WIKI_URL}${language.startsWith("fr") ? "fr" : "en"}/`
}

const NAV_LINK_STYLES = "whitespace-nowrap px-3 py-2 rounded-md text-[0.95rem] text-zinc-100 transition-colors duration-150 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-vsl"
const OUTLINK_STYLES =
  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-100/35 bg-white/5 text-sm font-semibold text-zinc-100 transition-colors duration-150 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-vsl cursor-pointer"

/**
 * The launcher's menu, the wiki's own top bar: the server's emblem, name and motto, the three
 * pages, then the way out to the wiki and the Discord, the downloads in progress, the Discord link
 * and the game account.
 */
function TopBar(): JSX.Element {
  const { t, i18n } = useTranslation()
  const { openOnBrowser } = useExternalLinks()
  const { gate, busy } = useSombreterre()

  const pages = [
    { to: "/", label: t("features.sombreterre.nav.play") },
    { to: "/optional-mods", label: t("features.sombreterre.nav.optionalMods") },
    { to: "/config", label: t("features.sombreterre.nav.settings") }
  ]

  return (
    <header className="relative z-40 h-16 shrink-0 flex items-center gap-4 px-5 bg-[linear-gradient(180deg,#10141b,var(--color-zinc-950))] text-zinc-100 border-b border-black">
      <div className="flex items-center gap-3 shrink-0">
        <img src={emblem} alt="" className="w-10 h-11 object-contain" />
        <div className="hidden lg:flex flex-col leading-tight font-serif">
          <span className="text-lg [font-variant:small-caps] tracking-[0.1em]">{SOMBRETERRE_PROFILE.name}</span>
          <span className="hidden xl:block text-xs italic text-zinc-400">{t("features.sombreterre.motto")}</span>
        </div>
      </div>

      <nav aria-label={t("features.sombreterre.nav.label")} className="flex items-center gap-1 lg:ml-4">
        {pages.map((page) => (
          <NavLink key={page.to} to={page.to} end className={({ isActive }) => clsx(NAV_LINK_STYLES, isActive && "text-vsl")}>
            {page.label}
          </NavLink>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-2 min-w-0">
        <ActivityCenter />
        <button
          type="button"
          aria-label={t("features.sombreterre.nav.wiki")}
          title={t("features.sombreterre.nav.wiki")}
          className={OUTLINK_STYLES}
          onClick={() => openOnBrowser(wikiUrl(i18n.language))}
        >
          <PiBookOpenTextDuotone aria-hidden="true" />
          <span className="hidden lg:inline">{t("features.sombreterre.nav.wiki")}</span>
        </button>
        <button type="button" aria-label={t("features.sombreterre.nav.discord")} title={t("features.sombreterre.nav.discord")} className={OUTLINK_STYLES} onClick={() => openOnBrowser(DISCORD_URL)}>
          <PiDiscordLogoDuotone aria-hidden="true" />
          <span className="hidden lg:inline">{t("features.sombreterre.nav.discord")}</span>
        </button>
        {gate.account?.linked && (
          <button
            type="button"
            title={t("features.sombreterre.discord.unlink")}
            disabled={busy}
            onClick={() => {
              void gate.unlink()
            }}
            className="max-w-40 truncate px-3 py-1.5 rounded-lg border border-zinc-100/20 text-sm text-zinc-400 transition-colors duration-150 enabled:hover:bg-white/5 enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-vsl"
          >
            {t("features.sombreterre.discord.linkedAs")} <b className="font-semibold text-zinc-100">{gate.account.discordName}</b>
          </button>
        )}
        <div className="w-36 lg:w-44 shrink-0">
          <SessionButton />
        </div>
      </div>
    </header>
  )
}

export default TopBar
