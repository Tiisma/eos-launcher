import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { FiLoader } from "react-icons/fi"
import clsx from "clsx"

import { SOMBRETERRE_PROFILE } from "@domain/sombreterre/profile"
import PageSheet from "@renderer/components/layout/PageSheet"
import ScrollableContainer from "@renderer/components/ui/ScrollableContainer"
import { useSettingsConfig } from "@renderer/features/config/contexts/ConfigContext"
import { useSombreterre } from "@renderer/features/sombreterre/contexts/SombreterreContext"

/** How soon to ask again after the server did not answer, as while it restarts. */
const RETRY_AFTER_FAILURE_MS = 15_000
/** How often to pick up mods the server added while the page stays open. */
const REFRESH_MS = 5 * 60_000

type ModGroup = { category: string | undefined; mods: SombreterreOptionalMod[] }

/**
 * The mods by the server's categories, in the order the server first names each one. Mods without
 * one come last, as their own group; when no mod has a category the list stays one ungrouped block.
 */
export function groupByCategory(mods: readonly SombreterreOptionalMod[]): ModGroup[] {
  const groups = new Map<string, SombreterreOptionalMod[]>()
  const ungrouped: SombreterreOptionalMod[] = []
  for (const mod of mods) {
    if (!mod.category) {
      ungrouped.push(mod)
      continue
    }
    const group = groups.get(mod.category)
    if (group) group.push(mod)
    else groups.set(mod.category, [mod])
  }
  const result: ModGroup[] = [...groups].map(([category, list]) => ({ category, mods: list }))
  if (ungrouped.length > 0) result.push({ category: undefined, mods: ungrouped })
  return result
}

/**
 * The optional Mods the server offers, each with a box to tick, on the wiki's parchment.
 * A choice is saved straight away and takes effect at the next Play, when the pack is synced.
 * The list keeps being asked for while the page is open, so a server that was down when it opened
 * still fills it, and a failed attempt leaves the list already shown in place.
 */
function OptionalModsPage(): JSX.Element {
  const { t } = useTranslation()
  const { gate } = useSombreterre()
  const settings = useSettingsConfig()
  const [mods, setMods] = useState<SombreterreOptionalMod[] | undefined>()
  // The same rule as Play (useSombreterrePlay); the sync applies it again on its side.
  const optimumOn = SOMBRETERRE_PROFILE.optimum && settings.sombreterreOptimum
  const linked = gate.account?.linked === true

  useEffect(() => {
    if (!linked) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    async function refresh(): Promise<void> {
      const list = await window.api.sombreterre.optionalMods()
      if (!current) return
      if (list) setMods(list)
      timer = setTimeout(() => void refresh(), list ? REFRESH_MS : RETRY_AFTER_FAILURE_MS)
    }
    void refresh()
    return (): void => {
      current = false
      if (timer) clearTimeout(timer)
    }
  }, [linked])

  async function choose(modid: string, chosen: boolean): Promise<void> {
    await window.api.sombreterre.chooseOptionalMod(modid, chosen)
    setMods((list) => list?.map((mod) => (mod.modid === modid ? { ...mod, chosen } : mod)))
  }

  const groups = mods ? groupByCategory(mods) : []

  return (
    <ScrollableContainer className="px-6">
      <PageSheet title={t("features.sombreterre.optionalMods.title")} tone="parchment">
        {!linked ? (
          <p className="text-lg">{t("features.sombreterre.optionalMods.unlinked")}</p>
        ) : mods === undefined ? (
          <p className="flex justify-center py-6">
            <FiLoader className="animate-spin text-3xl text-flesh" aria-label={t("features.sombreterre.optionalMods.loading")} />
          </p>
        ) : mods.length === 0 ? (
          <p className="text-lg">{t("features.sombreterre.optionalMods.empty")}</p>
        ) : (
          <>
            <p className="text-lg leading-relaxed">{t("features.sombreterre.optionalMods.why")}</p>
            {groups.map((group) => (
              <section key={group.category ?? ""} className="mt-6">
                {(group.category !== undefined || groups.length > 1) && (
                  <h2 className="flex items-center gap-2 pb-1 border-b border-flesh/40 font-serif text-2xl text-flesh">
                    <span aria-hidden="true" className="text-sm">
                      ✦
                    </span>
                    {group.category ?? t("features.sombreterre.optionalMods.otherCategory")}
                  </h2>
                )}
                <ul>
                  {group.mods.map((mod) => {
                    const blocked = optimumOn && !mod.optimumCompatible
                    return (
                      <li key={mod.modid} className="border-b border-[#ddd0b8]">
                        <label className={clsx("flex items-start gap-4 py-3", blocked ? "cursor-not-allowed opacity-60" : "cursor-pointer")}>
                          <input
                            type="checkbox"
                            className="mt-1.5 w-[18px] h-[18px] shrink-0 accent-flesh"
                            checked={mod.chosen && !blocked}
                            disabled={blocked}
                            onChange={(event) => {
                              void choose(mod.modid, event.target.checked)
                            }}
                          />
                          <span>
                            <span className="font-serif text-lg text-[#2a0c10]">{mod.name}</span> <span className="text-sm text-[#6d655a]">{mod.version}</span>
                            {mod.description && <span className="block">{mod.description}</span>}
                            {blocked && <span className="block text-sm text-[#8a3b22]">{t("features.sombreterre.optionalMods.needsOptimumOff")}</span>}
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </>
        )}
      </PageSheet>
    </ScrollableContainer>
  )
}

export default OptionalModsPage
