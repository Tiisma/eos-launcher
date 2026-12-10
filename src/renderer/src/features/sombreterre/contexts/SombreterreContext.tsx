import { createContext, useContext } from "react"

import { useSombreterreGate, type SombreterreGate } from "@renderer/features/sombreterre/hooks/useSombreterreGate"
import { useSombreterrePlay, type SombreterrePlay } from "@renderer/features/sombreterre/hooks/useSombreterrePlay"
import { useLauncherUpdate, type LauncherUpdate } from "@renderer/features/sombreterre/hooks/useLauncherUpdate"

export interface SombreterreState {
  gate: SombreterreGate
  play: SombreterrePlay
  launcherUpdate: LauncherUpdate
  /** True from the click on Play until the game has closed again. */
  busy: boolean
}

const SombreterreContext = createContext<SombreterreState | undefined>(undefined)

/**
 * Holds the server link, Play and the launcher's own update above the pages of the top menu.
 *
 * They used to live in the home screen. With a menu, a player can leave that screen while Play is
 * still installing or syncing; the state would have gone with it, and coming back would have shown
 * an idle Play button over a sync still running. Living here, it outlasts every page change.
 * Mounted inside the router, since a launch can open the session report page.
 */
export function SombreterreProvider({ children }: Readonly<{ children: React.ReactNode }>): JSX.Element {
  const gate = useSombreterreGate()
  const play = useSombreterrePlay()
  const launcherUpdate = useLauncherUpdate()
  const busy = play.phase !== "idle"

  return <SombreterreContext.Provider value={{ gate, play, launcherUpdate, busy }}>{children}</SombreterreContext.Provider>
}

export function useSombreterre(): SombreterreState {
  const state = useContext(SombreterreContext)
  if (!state) throw new Error("useSombreterre must be used inside SombreterreProvider")
  return state
}

/**
 * Whether Play is running, for a control that only needs to wait for it (the cache reset on the
 * settings page). False outside the provider, where nothing can be playing.
 */
export function useSombreterreBusy(): boolean {
  return useContext(SombreterreContext)?.busy ?? false
}
