import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, it, vi } from "vitest"

import "./helpers/electronMock"
import { setElectronUserDataPath } from "./helpers/electronMock"

const server = vi.hoisted(() => ({ manifest: {} as Record<string, unknown>, down: false }))
vi.mock("@src/ipc/network", async (original) => ({
  ...(await original<typeof import("@src/ipc/network")>()),
  requestBoundedText: vi.fn(async () => {
    if (server.down) throw new Error("unreachable")
    return JSON.stringify({ format: 1, name: "p", gameVersion: "1.22.7", mods: [], ...server.manifest })
  })
}))
vi.mock("@src/ipc/sombreterreGate", () => ({
  allowedSombreterreUrl: (url: string): URL => new URL(url),
  gateRequestHeaders: vi.fn(async () => ({})),
  isGateOrigin: (): boolean => true
}))

describe("the player's Optimum version", () => {
  let userData: string

  beforeEach(() => {
    vi.resetModules()
    userData = mkdtempSync(join(tmpdir(), "eos-optimum-"))
    setElectronUserDataPath(userData)
    server.manifest = { optimum: "0.4.6", optimumTest: ["0.4.8"] }
    server.down = false
  })
  afterEach(() => {
    rmSync(userData, { recursive: true, force: true })
  })

  it("is the stable one until they pick a test release, and can go back", async () => {
    const pack = await import("@src/ipc/sombreterrePack")
    assert.deepEqual(await pack.listOptimumVersions(), { stable: "0.4.6", testing: ["0.4.8"], chosen: "0.4.6" })

    await pack.chooseOptimumVersion("0.4.8")
    assert.equal(await pack.serverOptimumVersion(), "0.4.8")

    await pack.chooseOptimumVersion(null)
    assert.equal(await pack.serverOptimumVersion(), "0.4.6")
  })

  it("returns to stable when the server takes the picked release off the list", async () => {
    const pack = await import("@src/ipc/sombreterrePack")
    await pack.chooseOptimumVersion("0.4.8")
    server.manifest = { optimum: "0.4.6" }
    assert.deepEqual(await pack.listOptimumVersions(), { stable: "0.4.6", testing: [], chosen: "0.4.6" })
    assert.equal(await pack.serverOptimumVersion(), "0.4.6")
  })

  it("offers nothing when the server was never reached", async () => {
    server.down = true
    const pack = await import("@src/ipc/sombreterrePack")
    assert.equal(await pack.listOptimumVersions(), null)
  })
})

describe("the server's game version", () => {
  let userData: string

  beforeEach(() => {
    vi.resetModules()
    userData = mkdtempSync(join(tmpdir(), "eos-game-"))
    setElectronUserDataPath(userData)
    server.manifest = {}
    server.down = false
  })
  afterEach(() => {
    rmSync(userData, { recursive: true, force: true })
  })

  it("is the one the server's pack is built for, so a new game release needs no new launcher", async () => {
    server.manifest = { gameVersion: "1.22.8" }
    const pack = await import("@src/ipc/sombreterrePack")
    assert.equal(await pack.serverGameVersion(), "1.22.8")
  })

  it("stays on the last version announced while the server cannot be asked", async () => {
    server.manifest = { gameVersion: "1.22.8" }
    const pack = await import("@src/ipc/sombreterrePack")
    await pack.serverGameVersion()
    server.down = true
    vi.resetModules()
    const again = await import("@src/ipc/sombreterrePack")
    assert.equal(await again.serverGameVersion(), "1.22.8")
  })

  it("is the profile's own before the server was ever reached, and never a name unfit for a folder", async () => {
    const { SOMBRETERRE_PROFILE } = await import("@domain/sombreterre/profile")
    server.down = true
    const pack = await import("@src/ipc/sombreterrePack")
    assert.equal(await pack.serverGameVersion(), SOMBRETERRE_PROFILE.gameVersion)
    server.down = false
    server.manifest = { gameVersion: "1.22.8+..x" }
    assert.equal(await pack.serverGameVersion(), SOMBRETERRE_PROFILE.gameVersion)
  })
})
