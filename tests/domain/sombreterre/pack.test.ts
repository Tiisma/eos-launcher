import assert from "node:assert/strict"
import { describe, it } from "vitest"

import {
  GAME_VERSION_PATTERN,
  foreignModNames,
  installedModDbFile,
  optionalModsToInstall,
  isSafePackFileName,
  packStateFor,
  parsePackManifest,
  parsePackState,
  planPackSync,
  privateFileUrl,
  resolveModDbRelease
} from "@domain/sombreterre/pack"
import type { PackState, ResolvedPackFile } from "@domain/sombreterre/pack"

const SHA = "ab".repeat(32)

function manifest(mods: unknown[], overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ format: 1, name: "Sombreterre", gameVersion: "1.22.7", mods, ...overrides })
}

function file(overrides: Partial<ResolvedPackFile> = {}): ResolvedPackFile {
  return { modid: "carryon", version: "1.0.0", source: "moddb", fileName: "carryon-1.0.0.zip", url: "https://moddbcdn.vintagestory.at/carryon.zip", ...overrides }
}

describe("parsePackManifest", () => {
  it("reads ModDB and private entries", () => {
    const result = parsePackManifest(
      manifest([
        { source: "moddb", modid: "carryon", version: "1.10.4" },
        { source: "private", modid: "sombreterrecore", version: "0.1.0", file: "sombreterrecore-0.1.0.zip", sha256: SHA.toUpperCase() }
      ])
    )
    assert.ok(result.ok)
    assert.deepEqual(result.manifest.mods, [
      { source: "moddb", modid: "carryon", version: "1.10.4" },
      { source: "private", modid: "sombreterrecore", version: "0.1.0", file: "sombreterrecore-0.1.0.zip", sha256: SHA }
    ])
  })

  it("refuses the whole pack over one bad row", () => {
    const result = parsePackManifest(
      manifest([
        { source: "moddb", modid: "ok", version: "1.0.0" },
        { source: "private", modid: "x", version: "1.0.0", file: "x.zip" }
      ])
    )
    assert.deepEqual(result, { ok: false, reason: "bad-entry", index: 1 })
  })

  it("refuses a private file that leaves the manifest folder", () => {
    for (const name of ["../x.zip", "sub/x.zip", "C:x.zip", ".hidden.zip", "x.dll"]) {
      const result = parsePackManifest(manifest([{ source: "private", modid: "x", version: "1.0.0", file: name, sha256: SHA }]))
      assert.equal(result.ok, false, name)
    }
  })

  it("refuses duplicate modids, unknown formats and non JSON", () => {
    assert.deepEqual(
      parsePackManifest(
        manifest([
          { source: "moddb", modid: "A", version: "1" },
          { source: "moddb", modid: "a", version: "2" }
        ])
      ),
      { ok: false, reason: "duplicate-modid", index: 1 }
    )
    assert.deepEqual(parsePackManifest(manifest([], { format: 2 })), { ok: false, reason: "unsupported-format" })
    assert.deepEqual(parsePackManifest("{"), { ok: false, reason: "not-json" })
  })
})

describe("optional mods", () => {
  const manifest = (optional: unknown): string => JSON.stringify({ format: 1, name: "p", gameVersion: "1.22.7", mods: [{ source: "moddb", modid: "core", version: "1.0.0" }], optional })

  it("offers readable entries, and passes over the rest without refusing the pack", () => {
    const parsed = parsePackManifest(
      manifest([
        { source: "moddb", modid: "shaders", version: "2.0.0", name: "Nice shaders", description: "Pretty light" },
        { source: "moddb", modid: "core", version: "1.0.0" },
        { source: "nowhere", modid: "bad", version: "1.0.0" },
        { source: "moddb", modid: "unnamed", version: "1.0.0" }
      ])
    )
    assert.equal(parsed.ok, true)
    if (!parsed.ok) return
    assert.deepEqual(
      parsed.manifest.optional.map(({ modid, name, description }) => [modid, name, description]),
      [
        ["shaders", "Nice shaders", "Pretty light"],
        ["unnamed", "unnamed", ""]
      ]
    )
  })

  it("reads the Optimum release the server names, and ignores anything else there", () => {
    const withOptimum = (optimum: unknown): string => JSON.stringify({ format: 1, name: "p", gameVersion: "1.22.7", mods: [], optimum })
    const read = (text: string): string | undefined => {
      const parsed = parsePackManifest(text)
      return parsed.ok ? parsed.manifest.optimum : "refused"
    }
    assert.equal(read(withOptimum("0.4.2")), "0.4.2")
    assert.equal(read(withOptimum("latest")), "latest")
    assert.equal(read(withOptimum("../evil")), undefined)
    assert.equal(read(withOptimum(42)), undefined)
  })

  it("reads the Optimum releases in testing: exact versions, once each, less the stable one", () => {
    const read = (optimumTest: unknown): string[] | "refused" => {
      const parsed = parsePackManifest(JSON.stringify({ format: 1, name: "p", gameVersion: "1.22.7", mods: [], optimum: "0.4.6", optimumTest }))
      return parsed.ok ? parsed.manifest.optimumTest : "refused"
    }
    assert.deepEqual(read(["0.4.8", "0.4.6", "0.4.8", "latest", "../evil", 42, "0.5.0"]), ["0.4.8", "0.5.0"])
    assert.deepEqual(read("0.4.8"), [])
    assert.deepEqual(read(undefined), [])
  })

  it("reads each entry's category, trimmed, and leaves it out when blank or not text", () => {
    const parsed = parsePackManifest(
      manifest([
        { source: "moddb", modid: "a", version: "1.0.0", category: "  Graphics " },
        { source: "moddb", modid: "b", version: "1.0.0", category: "   " },
        { source: "moddb", modid: "c", version: "1.0.0", category: 7 },
        { source: "moddb", modid: "d", version: "1.0.0", category: "x".repeat(100) }
      ])
    )
    assert.equal(parsed.ok, true)
    if (!parsed.ok) return
    assert.deepEqual(
      parsed.manifest.optional.map((entry) => entry.category),
      ["Graphics", undefined, undefined, "x".repeat(64)]
    )
  })

  it("reads optimumCompatible, and only an explicit false rules a mod out", () => {
    const parsed = parsePackManifest(
      manifest([
        { source: "moddb", modid: "vspt", version: "1.0.0", optimumCompatible: false },
        { source: "moddb", modid: "sparkvs", version: "1.0.0", optimumCompatible: true },
        { source: "moddb", modid: "silent", version: "1.0.0" },
        { source: "moddb", modid: "odd", version: "1.0.0", optimumCompatible: "false" }
      ])
    )
    assert.equal(parsed.ok, true)
    if (!parsed.ok) return
    assert.deepEqual(
      parsed.manifest.optional.map((entry) => [entry.modid, entry.optimumCompatible]),
      [
        ["vspt", false],
        ["sparkvs", true],
        ["silent", true],
        ["odd", true]
      ]
    )
  })

  it("never installs a mod marked incompatible while Optimum is on, and gives the choice back once it is off", () => {
    const optional = [
      { modid: "vspt", optimumCompatible: false },
      { modid: "vsptruntime", optimumCompatible: false },
      { modid: "sparkvs", optimumCompatible: true },
      { modid: "sheydermod", optimumCompatible: true }
    ]
    const chosen = new Set(["vspt", "vsptruntime", "sparkvs"])
    assert.deepEqual(
      optionalModsToInstall(optional, chosen, true).map((entry) => entry.modid),
      ["sparkvs"]
    )
    assert.deepEqual(
      optionalModsToInstall(optional, chosen, false).map((entry) => entry.modid),
      ["vspt", "vsptruntime", "sparkvs"]
    )
  })

  it("reads a manifest from a server that offers none", () => {
    const parsed = parsePackManifest(manifest(undefined))
    assert.deepEqual(parsed.ok && parsed.manifest.optional, [])
  })
})

describe("foreignModNames", () => {
  it("names what is neither in the pack nor chosen, whatever the case of the file name", () => {
    const wanted = [{ modid: "core", version: "1.0.0", source: "moddb" as const, fileName: "Core-1.0.0.zip", url: "" }]
    assert.deepEqual(foreignModNames(wanted, ["core-1.0.0.ZIP", "cheat.zip", "folder"]), ["cheat.zip", "folder"])
  })
})

describe("installedModDbFile", () => {
  const state: PackState = { format: 1, files: [{ modid: "carryon", version: "1.0.0", fileName: "carryon-1.0.0.zip", sha256: "a".repeat(64) }] }
  const entry = { source: "moddb" as const, modid: "carryon", version: "1.0.0", sha256: "a".repeat(64) }

  it("answers without ModDB when that version is installed, and the sync then keeps it", () => {
    const file = installedModDbFile(entry, state, ["CarryOn-1.0.0.zip"])
    assert.equal(file?.fileName, "carryon-1.0.0.zip")
    assert.deepEqual(planPackSync([file!], state, ["CarryOn-1.0.0.zip"]), { download: [], remove: [], keep: ["carryon-1.0.0.zip"] })
  })

  it("leaves a missing file, another version or another digest to ModDB", () => {
    assert.equal(installedModDbFile(entry, state, []), undefined)
    assert.equal(installedModDbFile({ ...entry, version: "1.1.0" }, state, ["carryon-1.0.0.zip"]), undefined)
    assert.equal(installedModDbFile({ ...entry, sha256: "b".repeat(64) }, state, ["carryon-1.0.0.zip"]), undefined)
  })
})

describe("planPackSync", () => {
  const state: PackState = {
    format: 1,
    files: [
      { modid: "carryon", version: "1.0.0", fileName: "carryon-1.0.0.zip" },
      { modid: "old", version: "1.0.0", fileName: "old-1.0.0.zip" }
    ]
  }

  it("keeps what is in place, removes what the pack dropped", () => {
    const plan = planPackSync([file()], state, ["carryon-1.0.0.zip", "old-1.0.0.zip", "player-mod.zip"])
    assert.deepEqual(plan, { download: [], remove: ["old-1.0.0.zip"], keep: ["carryon-1.0.0.zip"] })
  })

  it("downloads again a file the player deleted or that changed version", () => {
    assert.deepEqual(planPackSync([file()], state, []).download, [file()])
    assert.deepEqual(planPackSync([file({ version: "1.0.1" })], state, ["carryon-1.0.0.zip"]).download, [file({ version: "1.0.1" })])
  })

  it("never removes a file it did not install", () => {
    const plan = planPackSync([], { format: 1, files: [] }, ["player-mod.zip"])
    assert.deepEqual(plan.remove, [])
  })

  it("writes back exactly what the pack wants", () => {
    const wanted = [file(), file({ modid: "core", source: "private", fileName: "core.zip", sha256: SHA })]
    assert.deepEqual(parsePackState(JSON.stringify(packStateFor(wanted))).files, [
      { modid: "carryon", version: "1.0.0", fileName: "carryon-1.0.0.zip" },
      { modid: "core", version: "1.0.0", fileName: "core.zip", sha256: SHA }
    ])
  })

  it("treats an unreadable state file as empty", () => {
    assert.deepEqual(parsePackState("nope"), { format: 1, files: [] })
    assert.deepEqual(parsePackState(undefined), { format: 1, files: [] })
  })
})

describe("addresses", () => {
  it("resolves private files beside the manifest only", () => {
    assert.equal(privateFileUrl("http://127.0.0.1:8787/pack/pack.json", "core 1.zip"), "http://127.0.0.1:8787/pack/core%201.zip")
    assert.equal(privateFileUrl("http://127.0.0.1:8787/pack.json", "../core.zip"), undefined)
  })

  it("picks the ModDB release by exact version and refuses foreign hosts", () => {
    const releases = [
      { modversion: "1.0.1", mainfile: "https://moddbcdn.vintagestory.at/a.zip", filename: "a-1.0.1.zip" },
      { modversion: "1.0.0", mainfile: "https://evil.example/a.zip", filename: "a-1.0.0.zip" }
    ]
    assert.equal(resolveModDbRelease(releases, { source: "moddb", modid: "a", version: "1.0.1" })?.fileName, "a-1.0.1.zip")
    assert.equal(resolveModDbRelease(releases, { source: "moddb", modid: "a", version: "1.0.0" }), undefined)
    assert.equal(resolveModDbRelease(releases, { source: "moddb", modid: "a", version: "2.0.0" }), undefined)
  })

  it("carries a pinned ModDB hash through to the download, and refuses a malformed one", () => {
    const pinned = parsePackManifest(manifest([{ source: "moddb", modid: "a", version: "1.0.1", sha256: SHA.toUpperCase() }]))
    assert.ok(pinned.ok)
    const entry = pinned.manifest.mods[0]
    assert.ok(entry?.source === "moddb")
    const releases = [{ modversion: "1.0.1", mainfile: "https://moddbcdn.vintagestory.at/a.zip", filename: "a-1.0.1.zip" }]
    assert.equal(resolveModDbRelease(releases, entry)?.sha256, SHA)
    assert.equal(parsePackManifest(manifest([{ source: "moddb", modid: "a", version: "1.0.1", sha256: "xyz" }])).ok, false)
  })

  it("accepts plain zip names only", () => {
    assert.equal(isSafePackFileName("carryon_1.10.4.zip"), true)
    assert.equal(isSafePackFileName("a|b.zip"), false)
  })
})

describe("GAME_VERSION_PATTERN", () => {
  it("takes release and pre-release game versions, and nothing that could leave a folder name", () => {
    for (const version of ["1.22.8", "1.23.0-rc.1", "1.22.0-pre.3"]) assert.ok(GAME_VERSION_PATTERN.test(version), version)
    for (const version of ["", "1.22", "../1.22.8", "1.22.8/x", "1.22.8 ", "latest", "1.22.8+build"]) assert.ok(!GAME_VERSION_PATTERN.test(version), version)
  })
})
