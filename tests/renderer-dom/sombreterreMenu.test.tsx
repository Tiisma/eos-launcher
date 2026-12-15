import { describe, expect, it, vi } from "vitest"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { TaskProvider } from "@renderer/contexts/TaskManagerContext"
import TopBar from "@renderer/components/layout/TopBar"
import ConfigPage from "@renderer/features/config/pages/ConfigPage"
import OptionalModsPage from "@renderer/features/sombreterre/pages/OptionalModsPage"
import { SombreterreProvider } from "@renderer/features/sombreterre/contexts/SombreterreContext"

import { installMockWindowApi } from "./helpers/windowApi"
import { renderWithProviders } from "./helpers/render"

const WHITELISTED: SombreterreAccountState = { linked: true, discordName: "alice", membership: "whitelisted" }

function renderInMenu(page: JSX.Element, sombreterre: Record<string, unknown> = {}): ReturnType<typeof installMockWindowApi> {
  const api = installMockWindowApi({
    sombreterre: {
      accountState: vi.fn(async () => WHITELISTED),
      serverStatus: vi.fn(async () => ({ ok: true as const, online: 1, max: 2 })),
      ...sombreterre
    },
    appUpdater: { getState: vi.fn(async () => ({ status: "up-to-date" as const })) }
  })
  renderWithProviders(
    <TaskProvider>
      <SombreterreProvider>{page}</SombreterreProvider>
    </TaskProvider>
  )
  return api
}

describe("the top menu", () => {
  it("names the three pages and offers to unlink the linked Discord account", async () => {
    renderInMenu(<TopBar />)

    expect(screen.getByRole("link", { name: "Play" })).toBeTruthy()
    expect(screen.getByRole("link", { name: "Optional mods" })).toBeTruthy()
    expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy()
    expect((await screen.findByRole("button", { name: "Linked to alice" })).title).toBe("Unlink Discord")
  })

  it("opens the wiki in the launcher's language and the server's Discord", async () => {
    const user = userEvent.setup()
    const api = renderInMenu(<TopBar />)

    await user.click(screen.getByRole("button", { name: "Wiki" }))
    await user.click(screen.getByRole("button", { name: "Discord" }))

    expect(api.utils.openOnBrowser).toHaveBeenCalledWith("https://tiisma.github.io/EoS_Wiki/en/")
    expect(api.utils.openOnBrowser).toHaveBeenCalledWith("https://discord.gg/8EQmAP2DMX")
  })
})

describe("the settings page", () => {
  it("clears the game cache only after asking", async () => {
    const api = renderInMenu(<ConfigPage />)
    const clear = api.sombreterre.clearGameCache as ReturnType<typeof vi.fn>
    clear.mockResolvedValue({ ok: true })
    await userEvent.click(await screen.findByRole("button", { name: /clear cache/i }))
    expect(clear).not.toHaveBeenCalled()
    await userEvent.click(await screen.findByRole("button", { name: /^clear$/i }))
    await waitFor(() => expect(clear).toHaveBeenCalledTimes(1))
  })
})

describe("the Optimum version menu", () => {
  it("tags the stable release and the one in testing, and records the player's pick", async () => {
    const choose = vi.fn(async () => undefined)
    renderInMenu(<ConfigPage />, { optimumVersions: vi.fn(async () => ({ stable: "0.4.6", testing: ["0.4.8"], chosen: "0.4.6" })), chooseOptimumVersion: choose })

    await userEvent.click(await screen.findByRole("button", { name: /0\.4\.6.*Stable/ }))
    await userEvent.click(await screen.findByRole("option", { name: /0\.4\.8.*In testing/ }))
    await waitFor(() => expect(choose).toHaveBeenCalledWith("0.4.8"))

    await userEvent.click(await screen.findByRole("button", { name: /0\.4\.8.*In testing/ }))
    await userEvent.click(await screen.findByRole("option", { name: /0\.4\.6.*Stable/ }))
    await waitFor(() => expect(choose).toHaveBeenLastCalledWith(null))
  })

  it("stays hidden while the server offers nothing to test", async () => {
    renderInMenu(<ConfigPage />, { optimumVersions: vi.fn(async () => ({ stable: "0.4.6", testing: [], chosen: "0.4.6" })) })
    await screen.findByRole("button", { name: /clear cache/i })
    expect(screen.queryByText("0.4.6")).toBeNull()
  })
})

describe("the optional mods page", () => {
  it("asks an unlinked player to link Discord first", async () => {
    const api = renderInMenu(<OptionalModsPage />, { accountState: vi.fn(async () => ({ linked: false as const })) })

    expect(await screen.findByText("Link your Discord account from the Play page to see the server's optional mods.")).toBeTruthy()
    expect(api.sombreterre.optionalMods).not.toHaveBeenCalled()
  })

  it("says so when the server offers none", async () => {
    renderInMenu(<OptionalModsPage />, { optionalMods: vi.fn(async () => []) })

    expect(await screen.findByText("The server offers no optional mods for now.")).toBeTruthy()
  })

  it("saves a ticked optional mod", async () => {
    const choose = vi.fn(async () => undefined)
    renderInMenu(<OptionalModsPage />, {
      optionalMods: vi.fn(async () => [{ modid: "shaders", version: "2.0.0", name: "Nice shaders", description: "Pretty light", optimumCompatible: true, chosen: false }]),
      chooseOptionalMod: choose
    })
    await userEvent.click(await screen.findByRole("checkbox", { name: /nice shaders/i }))
    await waitFor(() => expect(choose).toHaveBeenCalledWith("shaders", true))
    await waitFor(() => expect((screen.getByRole("checkbox", { name: /nice shaders/i }) as HTMLInputElement).checked).toBe(true))
  })

  it("groups the optional mods by the server's categories, and keeps VSPT off while Optimum is on", async () => {
    const choose = vi.fn(async () => undefined)
    renderInMenu(<OptionalModsPage />, {
      optionalMods: vi.fn(async () => [
        { modid: "vspt", version: "4.1.0", name: "VSPT", description: "", category: "Graphics", optimumCompatible: false, chosen: true },
        { modid: "sparkvs", version: "1.0.0", name: "SparkVS", description: "", category: "Tools", optimumCompatible: true, chosen: false },
        { modid: "sheydermod", version: "2.1.1", name: "SheyderMod", description: "", category: "Graphics", optimumCompatible: true, chosen: false },
        { modid: "loose", version: "1.0.0", name: "Loose mod", description: "", optimumCompatible: true, chosen: false }
      ]),
      chooseOptionalMod: choose
    })

    const headings = (await screen.findAllByRole("heading", { level: 2 })).map((heading) => heading.textContent?.replace("✦", "").trim())
    expect(headings).toEqual(["Graphics", "Tools", "Other"])

    const vspt = screen.getByRole("checkbox", { name: /vspt/i }) as HTMLInputElement
    expect(vspt.disabled).toBe(true)
    expect(vspt.checked).toBe(false)
    expect(screen.getByText(/not available while optimum is on/i)).toBeTruthy()
    await userEvent.click(vspt)
    expect(choose).not.toHaveBeenCalled()
  })

  it("fills in once a server that was down answers", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const optionalMods = vi
        .fn<() => Promise<SombreterreOptionalMod[] | null>>()
        .mockResolvedValueOnce(null)
        .mockResolvedValue([{ modid: "shaders", version: "2.0.0", name: "Nice shaders", description: "", optimumCompatible: true, chosen: false }])
      renderInMenu(<OptionalModsPage />, { serverStatus: vi.fn(async () => ({ ok: false as const })), optionalMods })
      await waitFor(() => expect(optionalMods).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole("checkbox")).toBeNull()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000)
      })
      expect(await screen.findByRole("checkbox", { name: /nice shaders/i })).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
})
