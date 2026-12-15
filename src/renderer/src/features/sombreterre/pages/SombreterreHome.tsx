import { useTranslation } from "react-i18next"
import { FiLoader } from "react-icons/fi"
import { PiDiscordLogoDuotone } from "react-icons/pi"
import clsx from "clsx"

import { SOMBRETERRE_PROFILE } from "@domain/sombreterre/profile"
import { NormalButton } from "@renderer/components/ui/Buttons"
import { useSombreterre } from "@renderer/features/sombreterre/contexts/SombreterreContext"
import LauncherUpdateBanner from "@renderer/features/sombreterre/components/LauncherUpdateBanner"
import MetricsConsentDialog from "@renderer/features/sombreterre/components/MetricsConsentDialog"
import type { SombreterrePhase } from "@renderer/features/sombreterre/hooks/useSombreterrePlay"

const PHASE_KEYS: Record<Exclude<SombreterrePhase, "idle">, string> = {
  "installing-game": "features.sombreterre.phase.installingGame",
  "updating-optimum": "features.sombreterre.phase.updatingOptimum",
  "preparing-installation": "features.sombreterre.phase.preparingInstallation",
  "syncing-mods": "features.sombreterre.phase.syncingMods",
  playing: "features.sombreterre.phase.playing"
}

/**
 * The Play page: the server's name over its emblem, the players online, and one button, inside the
 * wiki's frame (the flesh border and the wave band). The button links Discord until the launcher is
 * linked, then plays once the server says the account is whitelisted. The launcher's own update is
 * mandatory: while one is checked for, downloaded or installed, Play waits and says why.
 *
 * The emblem is part of the background picture, so the page draws none of its own: the title sits
 * above it and the controls below it.
 */
function SombreterreHome(): JSX.Element {
  const { t } = useTranslation()
  const { gate, play: playState, launcherUpdate, busy } = useSombreterre()
  const { phase, syncProgress, ready, play } = playState

  const linked = gate.account?.linked === true

  const statusLine =
    !busy && launcherUpdate.blocksPlay
      ? t(launcherUpdate.state === undefined || launcherUpdate.state.status === "checking" ? "features.sombreterre.launcherUpdate.checking" : "features.sombreterre.launcherUpdate.updating")
      : phase === "syncing-mods" && syncProgress && syncProgress.total > 0
        ? t("features.sombreterre.phase.syncingModsProgress", { done: syncProgress.done, total: syncProgress.total })
        : phase !== "idle"
          ? t(PHASE_KEYS[phase])
          : gate.account?.linked && gate.account.membership !== "whitelisted"
            ? t(`features.sombreterre.discord.membership.${gate.account.membership}`)
            : ""

  return (
    <div className="w-full h-full p-4 pt-5">
      <section className="relative w-full h-full flex flex-col items-center justify-between px-10 pt-12 pb-8 text-center bg-black bg-image-vs bg-no-repeat bg-[position:50%_56%] bg-[length:auto_88%] shadow-[0_0_0_6px_var(--color-frame),0_0_0_8px_var(--color-zinc-950),0_18px_50px_rgba(0,0,0,0.55)]">
        <div className="sombreterre-waves absolute inset-x-0 top-0 h-6" aria-hidden="true" />

        <div className="flex flex-col items-center gap-3">
          <h1 className="font-serif text-5xl [font-variant:small-caps] tracking-[0.12em] text-zinc-100 [text-shadow:0_2px_12px_#000]">{SOMBRETERRE_PROFILE.name}</h1>
          <p className="font-serif italic text-zinc-400">{t("features.sombreterre.serverLine", { version: SOMBRETERRE_PROFILE.gameVersion })}</p>
        </div>

        <div className="flex flex-col items-center gap-4">
          <PlayersBadge status={gate.status} />

          {linked || gate.account === undefined ? (
            <>
              <NormalButton
                title={t("features.sombreterre.play")}
                variant="primary"
                size="lg"
                className="h-16 w-80 font-serif text-2xl tracking-wide shadow-[0_6px_16px_rgba(210,112,46,0.35)]"
                disabled={busy || !ready || !gate.canPlay || launcherUpdate.blocksPlay}
                onClick={() => {
                  void play()
                }}
              >
                {busy ? <FiLoader className="animate-spin" /> : <p>{t("features.sombreterre.play")}</p>}
              </NormalButton>

              <NormalButton
                title={t("features.sombreterre.creativeWorldDesc")}
                size="md"
                className="w-80 font-serif tracking-wide"
                disabled={busy || !ready || !gate.canPlay || launcherUpdate.blocksPlay}
                onClick={() => {
                  void play("creative")
                }}
              >
                <p>{t("features.sombreterre.creativeWorld")}</p>
              </NormalButton>
            </>
          ) : (
            <NormalButton
              title={t("features.sombreterre.discord.link")}
              variant="primary"
              size="lg"
              className="h-16 w-80 text-xl"
              onClick={() => {
                void gate.link()
              }}
            >
              {gate.linking ? <FiLoader className="animate-spin" /> : <PiDiscordLogoDuotone className="text-3xl" />}
              <p>{gate.linking ? t("features.sombreterre.discord.linking") : t("features.sombreterre.discord.link")}</p>
            </NormalButton>
          )}

          <p className="text-zinc-300 text-sm min-h-5 max-w-lg">
            {!linked && gate.account !== undefined ? t(gate.linking ? "features.sombreterre.discord.retry" : "features.sombreterre.discord.why") : statusLine}
          </p>

          <LauncherUpdateBanner state={launcherUpdate.state} />
        </div>
      </section>

      <MetricsConsentDialog />
    </div>
  )
}

/**
 * The players online, in green while the server answers and in red while it is shut down or out of
 * reach, so its state reads at a glance. Neutral until the first answer.
 */
function PlayersBadge({ status }: Readonly<{ status: SombreterreServerStatus | undefined }>): JSX.Element {
  const { t } = useTranslation()
  const tone =
    status === undefined ? "border-zinc-400/40 bg-zinc-400/10 text-zinc-300" : status.ok ? "border-[#6fdc8c]/45 bg-[#2ea043]/20 text-[#6fdc8c]" : "border-[#ff8a80]/45 bg-[#c82828]/20 text-[#ff8a80]"

  return (
    <p role="status" className={clsx("inline-flex items-center gap-2 px-3 py-1 rounded-full border text-sm font-semibold tracking-wide", tone)}>
      <span aria-hidden="true" className="w-2 h-2 rounded-full bg-current" />
      {status === undefined
        ? t("features.sombreterre.players.loading")
        : status.ok
          ? t("features.sombreterre.players.online", { online: status.online, max: status.max })
          : t("features.sombreterre.players.offline")}
    </p>
  )
}

export default SombreterreHome
