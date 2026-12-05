import { app } from "electron"
import os from "node:os"
import { join } from "node:path"
import { createHash } from "node:crypto"
import fse from "fs-extra"

import { lastCrashText, parseCrashFile } from "@domain/gameLogs/crashFile"
import { maskValues, redactSensitiveText } from "@domain/redaction"
import { SOMBRETERRE_PROFILE } from "@domain/sombreterre/profile"
import { getConfig } from "@src/config/configManager"
import { writeJsonAtomic } from "@src/ipc/atomicJsonFile"
import { postGateMetrics } from "@src/ipc/sombreterreGate"
import { isRecord } from "@src/ipc/validation"
import { getErrorMessage, logMessage } from "@src/utils/logManager"

const LOG_PREFIX = "[back] [ipc] [ipc/sombreterreMetrics.ts]"

/** The player's answer, beside the launcher's config. Holds nothing but the answer. */
const CONSENT_FILE_NAME = "sombreterre-metrics.json"
/** Read by the SombreterreGate.Client mod (MetricsClientSystem.ConsentFileName) from the Installation's ModConfig. */
export const GAME_CONSENT_FILE_NAME = "sombreterre-metrics.json"

/** What Vintage Story 1.22 writes; each crash is added to the end of the same file. */
const CLIENT_CRASH_FILE_NAME = "client-crash.log"
/** In the Installation: the digest of the last crash reported, so none goes out twice. */
export const CRASH_STATE_FILE_NAME = ".eos-crash-reported.json"
const CRASH_FILE_BYTES = 256 * 1024
const MAX_TRACE_CHARS = 4000
/** The whole crash as the game wrote it (version, loaded mods, every exception), cleaned: for the staff to debug from. */
const MAX_REPORT_CHARS = 60_000

let cachedConsent: SombreterreMetricsConsent | undefined

function consentPath(): string {
  return join(app.getPath("userData"), CONSENT_FILE_NAME)
}

/**
 * What the player answered to the metrics question. Until they answer, nothing is sent, by the
 * launcher or by the game.
 */
export async function getMetricsConsent(): Promise<SombreterreMetricsConsent> {
  if (cachedConsent !== undefined) return cachedConsent
  try {
    const parsed: unknown = await fse.readJson(consentPath())
    const value = isRecord(parsed) ? parsed["consent"] : undefined
    cachedConsent = value === "yes" || value === "no" ? value : "unanswered"
  } catch {
    cachedConsent = "unanswered"
  }
  return cachedConsent
}

export async function setMetricsConsent(consent: boolean): Promise<void> {
  cachedConsent = consent ? "yes" : "no"
  try {
    await writeJsonAtomic(consentPath(), { consent: cachedConsent })
    logMessage("info", `${LOG_PREFIX} [setMetricsConsent] Anonymous metrics ${consent ? "accepted" : "declined"}.`)
  } catch (error) {
    logMessage("warn", `${LOG_PREFIX} [setMetricsConsent] Could not store the answer: ${getErrorMessage(error)}`)
  }
}

/** Tells the client mod in this Installation whether it may report the game's performance. */
export async function writeGameConsent(installationPath: string): Promise<void> {
  const consent = (await getMetricsConsent()) === "yes"
  try {
    await fse.ensureDir(join(installationPath, "ModConfig"))
    await writeJsonAtomic(join(installationPath, "ModConfig", GAME_CONSENT_FILE_NAME), { Consent: consent })
  } catch (error) {
    logMessage("warn", `${LOG_PREFIX} [writeGameConsent] Could not write the game's metrics answer: ${getErrorMessage(error)}`)
  }
}

async function send(report: Record<string, unknown>): Promise<boolean> {
  if ((await getMetricsConsent()) !== "yes") return false
  if (await postGateMetrics(report)) return true
  logMessage("info", `${LOG_PREFIX} [send] The gate did not take an anonymous ${String(report["kind"])} report.`)
  return false
}

/** The graphics card's name, as Chromium sees it. Nothing that identifies the machine itself. */
async function gpuName(): Promise<string | undefined> {
  try {
    const info: unknown = await app.getGPUInfo("complete")
    if (!isRecord(info)) return undefined
    const devices = Array.isArray(info["gpuDevice"]) ? info["gpuDevice"].filter(isRecord) : []
    const active = devices.find((device) => device["active"] === true) ?? devices[0]
    if (active && typeof active["deviceString"] === "string" && active["deviceString"].trim()) return active["deviceString"].trim()
    const aux = isRecord(info["auxAttributes"]) ? info["auxAttributes"] : undefined
    return aux && typeof aux["glRenderer"] === "string" ? aux["glRenderer"] : undefined
  } catch {
    return undefined
  }
}

function osLabel(): string {
  const platform = os.platform()
  const name = platform === "win32" ? "Windows" : platform === "darwin" ? "macOS" : platform === "linux" ? "Linux" : platform
  // The major and minor release only: enough to tell systems apart, not one machine from another.
  return `${name} ${os.release().split(".").slice(0, 2).join(".")}`
}

/**
 * One launch through the Play button: the hardware, the versions and how long each step took. Sent
 * only when the player said yes.
 */
export async function reportLaunch(launch: SombreterreLaunchMetrics): Promise<void> {
  if ((await getMetricsConsent()) !== "yes") return
  const cpus = os.cpus()
  const gpu = await gpuName()
  await send({
    kind: "launcher",
    launcherVersion: app.getVersion(),
    gameVersion: SOMBRETERRE_PROFILE.gameVersion,
    ...(launch.optimumVersion ? { optimumVersion: launch.optimumVersion } : {}),
    os: osLabel(),
    ...(cpus[0]?.model ? { cpu: cpus[0].model.trim() } : {}),
    cpuThreads: cpus.length,
    ramGb: Math.round(os.totalmem() / 1024 ** 3),
    ...(gpu ? { gpu } : {}),
    ...(launch.installSeconds !== undefined ? { installSeconds: launch.installSeconds } : {}),
    ...(launch.syncSeconds !== undefined ? { syncSeconds: launch.syncSeconds } : {}),
    ...(launch.launchError ? { launchError: launch.launchError } : {})
  })
}

interface LastCrash {
  text: string
  digest: string
  writtenAtMs: number
}

/** The last crash in the Installation's crash file, read from the file's end. Null when there is no file. */
async function readLastCrash(installationPath: string): Promise<LastCrash | null> {
  const crashPath = join(installationPath, "Logs", CLIENT_CRASH_FILE_NAME)
  const stats = await fse.stat(crashPath).catch(() => null)
  if (!stats || !stats.isFile()) return null
  const length = Math.min(stats.size, CRASH_FILE_BYTES)
  const handle = await fse.open(crashPath, "r")
  let text: string
  try {
    const buffer = Buffer.alloc(length)
    await fse.read(handle, buffer, 0, length, stats.size - length)
    text = lastCrashText(buffer.toString("utf-8"))
  } finally {
    await fse.close(handle)
  }
  return { text, digest: createHash("sha256").update(text).digest("hex"), writtenAtMs: stats.mtimeMs }
}

async function readReportedDigest(installationPath: string): Promise<string | null | undefined> {
  try {
    const parsed: unknown = await fse.readJson(join(installationPath, CRASH_STATE_FILE_NAME))
    return isRecord(parsed) && typeof parsed["digest"] === "string" ? parsed["digest"] : null
  } catch {
    return undefined
  }
}

async function rememberReported(installationPath: string, digest: string): Promise<void> {
  try {
    await writeJsonAtomic(join(installationPath, CRASH_STATE_FILE_NAME), { digest })
  } catch (error) {
    logMessage("warn", `${LOG_PREFIX} [rememberReported] Could not record the reported crash: ${getErrorMessage(error)}`)
  }
}

/** Sends one crash, cleaned of paths, addresses, tokens, the player's account names and their system user name. */
async function sendCrash(crashText: string): Promise<boolean> {
  const crash = parseCrashFile(crashText)
  if (!crash) return false
  const config = await getConfig()
  const known = [...config.accounts.flatMap((account) => [account.email, account.playerName, account.playerUid]), os.userInfo().username, os.hostname()]
  const clean = (value: string): string => maskValues(redactSensitiveText(value), known)
  // Line by line: the redactor bounds what it reads at once, and a crash with its mod list is longer.
  const report = crashText
    .split(/\r?\n/)
    .map((line) => clean(line))
    .join("\n")
    .trim()
    .slice(0, MAX_REPORT_CHARS)
  const trace = clean([crash.exceptionType && `${crash.exceptionType}: ${crash.exceptionMessage ?? ""}`, ...crash.frames].filter(Boolean).join("\n")).slice(0, MAX_TRACE_CHARS)

  return send({
    kind: "crash",
    source: "game",
    version: SOMBRETERRE_PROFILE.gameVersion,
    gameVersion: SOMBRETERRE_PROFILE.gameVersion,
    ...(crash.exceptionType ? { errorType: clean(crash.exceptionType) } : {}),
    ...(crash.blamedModid ? { mod: clean(crash.blamedModid) } : {}),
    ...(trace ? { trace } : {}),
    ...(report ? { report } : {})
  })
}

/**
 * After the game closed: when it wrote a crash during this session that was not reported yet, reports
 * it. Sent only when the player said yes.
 */
export async function reportGameCrash(installationPath: string, launchedAtMs: number): Promise<void> {
  if ((await getMetricsConsent()) !== "yes") return
  try {
    const last = await readLastCrash(installationPath)
    if (!last || last.writtenAtMs < launchedAtMs) return
    if ((await readReportedDigest(installationPath)) === last.digest) return
    if (await sendCrash(last.text)) await rememberReported(installationPath, last.digest)
  } catch (error) {
    logMessage("info", `${LOG_PREFIX} [reportGameCrash] No crash report sent: ${getErrorMessage(error)}`)
  }
}

/**
 * At Play: reports the last crash when it was never reported, because the launcher was closed when the
 * game crashed or the gate did not answer. The first time, the crash already in the file is only
 * recorded: it predates this feature and may be months old. Sent only when the player said yes.
 */
export async function reportPendingCrash(installationPath: string): Promise<void> {
  if ((await getMetricsConsent()) !== "yes") return
  try {
    const last = await readLastCrash(installationPath)
    if (!last) return
    const reported = await readReportedDigest(installationPath)
    if (reported === last.digest) return
    if (reported === undefined) {
      await rememberReported(installationPath, last.digest)
      return
    }
    if (await sendCrash(last.text)) await rememberReported(installationPath, last.digest)
  } catch (error) {
    logMessage("info", `${LOG_PREFIX} [reportPendingCrash] No crash report sent: ${getErrorMessage(error)}`)
  }
}
