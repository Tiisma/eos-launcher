import { delimiter, join } from "node:path"
import fse from "fs-extra"
import yauzl from "yauzl"

import { writeJsonAtomic } from "@src/ipc/atomicJsonFile"
import { getErrorMessage, logMessage } from "@src/utils/logManager"

const LOG_PREFIX = "[back] [ipc] [ipc/sombreterreStartupHook.ts]"

/**
 * Some of the pack's client mods carry a .NET startup hook in their zip, under native/, which the
 * game's mod loader skips. Started with DOTNET_STARTUP_HOOKS pointing at them, they run before the
 * game's own Main:
 * - SombreterreGate.Startup (gate repository): the game shows the server's main menu from its first
 *   screen, and the player joins with its Play button, after changing settings if they want to.
 * - EoS_Performance.Startup (EoS_Performance): on the game's loading screen, it reads the pack's files
 *   and compiles ahead the code the last world load needed, so the next one is shorter. When the player
 *   turned it on, it also gets the server ready there, before the menu (see {@link applyPreloadSettings}).
 *
 * Each hook is copied out of its zip after each pack sync, so it always matches the mod the pack
 * installed, and leaves with it.
 */
export const STARTUP_HOOK_FOLDER = ".eos-startup"
export const STARTUP_HOOK_FILE = "SombreterreGate.Startup.dll"
export const PERFORMANCE_HOOK_FILE = "EoS_Performance.Startup.dll"
const MAX_STARTUP_HOOK_BYTES = 4 * 1024 * 1024

interface StartupHook {
  /** The mod archive that carries it, in the Installation's Mods folder. */
  archive: RegExp
  /** Its file name, under native/ in the archive and in {@link STARTUP_HOOK_FOLDER}. */
  file: string
}

/** In the order the runtime calls them: the menu first, then what runs while it is shown. */
const STARTUP_HOOKS: readonly StartupHook[] = [
  { archive: /^sombreterregate[^\\/]*\.zip$/i, file: STARTUP_HOOK_FILE },
  { archive: /^eosperformance[^\\/]*\.zip$/i, file: PERFORMANCE_HOOK_FILE }
]

/** The hook's bytes out of one archive, or undefined when it has none (or a broken one). Only that one entry is read. */
function readStartupHook(archivePath: string, entryName: string): Promise<Buffer | undefined> {
  return new Promise((resolve) => {
    yauzl.open(archivePath, { lazyEntries: true }, (openErr, zip) => {
      if (openErr || !zip) return resolve(undefined)
      let settled = false
      const settle = (bytes: Buffer | undefined): void => {
        if (settled) return
        settled = true
        if (zip.isOpen) zip.close()
        resolve(bytes)
      }

      zip.on("entry", (entry: yauzl.Entry) => {
        if (entry.fileName !== entryName) return zip.readEntry()
        if (!(entry.uncompressedSize > 0 && entry.uncompressedSize <= MAX_STARTUP_HOOK_BYTES)) return settle(undefined)
        zip.openReadStream(entry, (streamErr, stream) => {
          if (streamErr || !stream) return settle(undefined)
          const chunks: Buffer[] = []
          let total = 0
          stream.on("data", (chunk: Buffer) => {
            total += chunk.length
            if (total > MAX_STARTUP_HOOK_BYTES) {
              stream.destroy()
              settle(undefined)
              return
            }
            chunks.push(Buffer.from(chunk))
          })
          stream.on("end", () => settle(Buffer.concat(chunks)))
          stream.on("error", () => settle(undefined))
        })
      })
      zip.on("end", () => settle(undefined))
      zip.on("error", () => settle(undefined))
      zip.readEntry()
    })
  })
}

/**
 * Puts each startup hook the installed mods carry in the Installation's {@link STARTUP_HOOK_FOLDER}, and
 * removes those no installed mod carries any more (the folder too, once empty). Never fails the
 * launch: without the gate's hook the game shows its own menu until the player has been on the
 * server once; without the performance hook the world simply loads as it always did.
 */
export async function installStartupHook(installationPath: string): Promise<void> {
  const folder = join(installationPath, STARTUP_HOOK_FOLDER)
  const modsFolder = join(installationPath, "Mods")
  const names = await fse.readdir(modsFolder).catch(() => [] as string[])
  for (const hook of STARTUP_HOOKS) {
    try {
      let bytes: Buffer | undefined
      for (const name of names.filter((candidate) => hook.archive.test(candidate))) {
        bytes = await readStartupHook(join(modsFolder, name), `native/${hook.file}`)
        if (bytes) break
      }
      const target = join(folder, hook.file)
      if (!bytes) {
        await fse.remove(target)
        continue
      }
      await fse.ensureDir(folder)
      const current = await fse.readFile(target).catch(() => undefined)
      if (current?.equals(bytes)) continue
      await fse.writeFile(`${target}.tmp`, bytes)
      await fse.move(`${target}.tmp`, target, { overwrite: true })
    } catch (error) {
      logMessage("warn", `${LOG_PREFIX} [installStartupHook] Could not put a startup hook in place: ${getErrorMessage(error)}`)
    }
  }
  try {
    const left = await fse.readdir(folder).catch(() => undefined)
    if (left && !STARTUP_HOOKS.some((hook) => left.includes(hook.file))) await fse.remove(folder)
  } catch (error) {
    logMessage("warn", `${LOG_PREFIX} [installStartupHook] Could not remove ${STARTUP_HOOK_FOLDER}: ${getErrorMessage(error)}`)
  }
}

/** DOTNET_STARTUP_HOOKS for the hooks in place in an Installation (plain files, not links), otherwise nothing. */
export async function startupHookEnvironment(installationPath: string): Promise<Record<string, string>> {
  const hooks: string[] = []
  for (const hook of STARTUP_HOOKS) {
    const path = join(installationPath, STARTUP_HOOK_FOLDER, hook.file)
    const stat = await fse.lstat(path).catch(() => undefined)
    if (stat?.isFile()) hooks.push(path)
  }
  return hooks.length > 0 ? { DOTNET_STARTUP_HOOKS: hooks.join(delimiter) } : {}
}

/** The performance mod's config file in the Installation's ModConfig, which its startup hook reads at launch. */
export const PERFORMANCE_CONFIG_FILE = "eosperformance.json"

export interface PreloadSettings {
  /** PreconnectAtLaunch: connect to the server during the loading screen, before the main menu. */
  preloadServer: boolean
  /** ReplayServerData: keep the server's data and load it there too. Only applies with {@link preloadServer}. */
  keepServerData: boolean
}

/**
 * Hands the player's preloading settings to the performance hook, which reads them from the mod's own
 * config file at launch: PreconnectAtLaunch and ReplayServerData are set, every other key the mod wrote is
 * kept. A file that is missing or not a JSON object is replaced by one with these two keys only, which the
 * mod completes with its defaults when it next loads. Never fails the launch: the hook then keeps the
 * values from last time, both off for a file that has never had them.
 */
export async function applyPreloadSettings(installationPath: string, settings: PreloadSettings): Promise<void> {
  const path = join(installationPath, "ModConfig", PERFORMANCE_CONFIG_FILE)
  try {
    let current: Record<string, unknown> = {}
    try {
      const parsed: unknown = JSON.parse((await fse.readFile(path, "utf-8")).replace(/^\uFEFF/, ""))
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) current = parsed as Record<string, unknown>
    } catch {
      // Missing or unreadable: start from an empty object.
    }
    const next = { ...current, PreconnectAtLaunch: settings.preloadServer, ReplayServerData: settings.preloadServer && settings.keepServerData }
    if (current["PreconnectAtLaunch"] === next.PreconnectAtLaunch && current["ReplayServerData"] === next.ReplayServerData) return
    await fse.ensureDir(join(installationPath, "ModConfig"))
    await writeJsonAtomic(path, next, { spaces: 2 })
  } catch (error) {
    logMessage("warn", `${LOG_PREFIX} [applyPreloadSettings] Could not write the preloading settings: ${getErrorMessage(error)}`)
  }
}
