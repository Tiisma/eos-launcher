import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { FiFolder } from "react-icons/fi"
import { PiMagnifyingGlassDuotone } from "react-icons/pi"

import { SOMBRETERRE_PROFILE } from "@domain/sombreterre/profile"

import { useSettingsConfig, useConfigDispatch, CONFIG_ACTIONS } from "@renderer/features/config/contexts/ConfigContext"
import { useNotificationsContext } from "@renderer/contexts/NotificationsContext"

import {
  FormBody,
  FormFieldDescription,
  FormFieldGroup,
  FormFieldGroupWithDescription,
  FormHead,
  FormLabel,
  FromGroup,
  FromWrapper,
  FormGroupWrapper,
  FormButton,
  FormInputText,
  FormToggle
} from "@renderer/components/ui/FormComponents"
import ScrollableContainer from "@renderer/components/ui/ScrollableContainer"
import LanguagesMenu from "@renderer/components/ui/LanguagesMenu"
import SelectMenu from "@renderer/components/ui/SelectMenu"
import { useConfigFolderPicker } from "@renderer/features/config/hooks/useConfigFolderPicker"
import ClearCacheButton from "@renderer/features/sombreterre/components/ClearCacheButton"
import { useSombreterreBusy } from "@renderer/features/sombreterre/contexts/SombreterreContext"
import PageSheet from "@renderer/components/layout/PageSheet"

/**
 * Sombreterre's settings, on the same parchment sheet as the other pages of the top menu. What
 * RiftLauncher offered here and the server does not need (background, accent colour, ModDB listing
 * and suggestions, the translation project) is gone; the cache reset lives here rather than on the
 * home screen, since it is a repair and not something a player does every day.
 */
function ConfigPage(): JSX.Element {
  const { t } = useTranslation()

  const settings = useSettingsConfig()
  const busy = useSombreterreBusy()

  const pickInstallationsFolder = useConfigFolderPicker(CONFIG_ACTIONS.SET_DEFAULT_INSTALLATIONS_FOLDER)
  const pickVersionsFolder = useConfigFolderPicker(CONFIG_ACTIONS.SET_DEFAULT_VERSIONS_FOLDER)
  const pickBackupsFolder = useConfigFolderPicker(CONFIG_ACTIONS.SET_DEFAULT_BACKUPS_FOLDER)

  const [userDataPath, setUserDataPath] = useState("")

  useEffect(() => {
    void window.api.pathsManager.getCurrentUserDataPath().then(setUserDataPath, () => undefined)
  }, [])

  return (
    <ScrollableContainer>
      <PageSheet title={t("features.sombreterre.nav.settings")}>
        <FromWrapper className="w-full">
          <FormGroupWrapper title={t("generic.general")}>
            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.language")} />
              </FormHead>

              <FormBody>
                <LanguagesMenu />
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.uiScale")} />
              </FormHead>

              <FormBody>
                <UIScale />
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.sombreterre.metrics.setting")} className="max-h-6" />
              </FormHead>

              <FormBody>
                <MetricsConsentToggle />
              </FormBody>
            </FromGroup>

            {SOMBRETERRE_PROFILE.optimum && (
              <FromGroup>
                <FormHead>
                  <FormLabel content={t("features.sombreterre.optimum.setting")} className="max-h-6" />
                </FormHead>

                <FormBody>
                  <SombreterreOptimumToggle />
                  <OptimumVersionPicker />
                </FormBody>
              </FromGroup>
            )}

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.sombreterre.preload.setting")} className="max-h-6" />
              </FormHead>

              <FormBody>
                <SombreterrePreloadToggles />
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.measurePlaySessions")} className="max-h-6" />
              </FormHead>

              <FormBody>
                <MeasurePlaySessionsToggle />
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.allowBasicSessionStore")} className="max-h-6" />
              </FormHead>

              <FormBody>
                <AllowBasicSessionStoreToggle />
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.sombreterre.clearCache.title")} className="max-h-6" />
              </FormHead>

              <FormBody>
                <FormFieldGroupWithDescription>
                  <ClearCacheButton disabled={busy} />
                  <FormFieldDescription content={t("features.sombreterre.clearCache.consequence")} />
                </FormFieldGroupWithDescription>
              </FormBody>
            </FromGroup>
          </FormGroupWrapper>

          <FormGroupWrapper title={t("generic.folders")}>
            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.userDataFolder")} />
              </FormHead>

              <FormBody>
                <FormFieldGroup alignment="x">
                  <FormInputText value={userDataPath} readOnly className="w-full" />
                  <FormButton onClick={() => void window.api.pathsManager.openPathOnFileExplorer(userDataPath)} disabled={!userDataPath} title={t("generic.openOnFileExplorer")} className="px-2 py-1">
                    <FiFolder />
                  </FormButton>
                </FormFieldGroup>
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.defaultInstallationsFolder")} />
              </FormHead>

              <FormBody>
                <FormFieldGroup alignment="x">
                  <FormButton onClick={pickInstallationsFolder} title={t("generic.browse")} variant="secondary" className="px-2 py-1">
                    <PiMagnifyingGlassDuotone />
                  </FormButton>
                  <FormInputText value={settings.defaultInstallationsFolder} readOnly className="w-full" />
                </FormFieldGroup>
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.defaultVersionsFolder")} />
              </FormHead>

              <FormBody>
                <FormFieldGroup alignment="x">
                  <FormButton onClick={pickVersionsFolder} title={t("generic.browse")} variant="secondary" className="px-2 py-1">
                    <PiMagnifyingGlassDuotone />
                  </FormButton>
                  <FormInputText value={settings.defaultVersionsFolder} readOnly className="w-full" />
                </FormFieldGroup>
              </FormBody>
            </FromGroup>

            <FromGroup>
              <FormHead>
                <FormLabel content={t("features.config.backupsFolder")} />
              </FormHead>

              <FormBody>
                <FormFieldGroup alignment="x">
                  <FormButton onClick={pickBackupsFolder} title={t("generic.browse")} variant="secondary" className="px-2 py-1">
                    <PiMagnifyingGlassDuotone />
                  </FormButton>
                  <FormInputText value={settings.backupsFolder} readOnly className="w-full" />
                </FormFieldGroup>
              </FormBody>
            </FromGroup>
          </FormGroupWrapper>
        </FromWrapper>
      </PageSheet>
    </ScrollableContainer>
  )
}

/**
 * The player's answer to the anonymous metrics question (see MetricsConsentDialog), changed at will.
 * Read and written straight through IPC: it is not part of the launcher's config file.
 */
function MetricsConsentToggle(): JSX.Element {
  const { t } = useTranslation()
  const [consent, setConsent] = useState<SombreterreMetricsConsent | undefined>()

  useEffect(() => {
    void window.api.sombreterre.metricsConsent().then(setConsent)
  }, [])

  return (
    <FormFieldGroupWithDescription alignment="x">
      <FormToggle
        title={t("features.sombreterre.metrics.settingDesc")}
        value={consent === "yes"}
        disabled={consent === undefined}
        onChange={(value) => {
          setConsent(value ? "yes" : "no")
          void window.api.sombreterre.setMetricsConsent(value)
        }}
      />
      <FormFieldDescription content={t("features.sombreterre.metrics.settingDesc")} />
    </FormFieldGroupWithDescription>
  )
}

/**
 * Whether Play uses the Optimum-patched build. On by default; a player for whom Optimum causes trouble
 * turns it off, and the next Play takes Optimum out of the build in place. Turning it on again patches
 * the build back at the next Play. See useSombreterrePlay.
 */
function SombreterreOptimumToggle(): JSX.Element {
  const { t } = useTranslation()

  const { sombreterreOptimum } = useSettingsConfig()
  const configDispatch = useConfigDispatch()

  return (
    <FormFieldGroupWithDescription alignment="x">
      <FormToggle
        title={t("features.sombreterre.optimum.settingDesc")}
        value={sombreterreOptimum}
        onChange={(value) => configDispatch({ type: CONFIG_ACTIONS.SET_SOMBRETERRE_OPTIMUM, payload: value })}
      />
      <FormFieldDescription content={t("features.sombreterre.optimum.settingDesc")} />
    </FormFieldGroupWithDescription>
  )
}

/**
 * Whether the game gets the server ready during its loading screen, before the main menu, and whether
 * it keeps the server's data between launches to load it there too. Both off by default: they make the
 * game's start longer so that the menu's Play is short, which helps a modest computer most. The second
 * only shows while the first is on, since it needs it. Applied at the next Play.
 */
function SombreterrePreloadToggles(): JSX.Element {
  const { t } = useTranslation()

  const { sombreterrePreloadServer, sombreterreKeepServerData } = useSettingsConfig()
  const configDispatch = useConfigDispatch()

  return (
    <>
      <FormFieldGroupWithDescription alignment="x">
        <FormToggle
          title={t("features.sombreterre.preload.serverDesc")}
          value={sombreterrePreloadServer}
          onChange={(value) => configDispatch({ type: CONFIG_ACTIONS.SET_SOMBRETERRE_PRELOAD_SERVER, payload: value })}
        />
        <FormFieldDescription content={t("features.sombreterre.preload.serverDesc")} />
      </FormFieldGroupWithDescription>

      {sombreterrePreloadServer && (
        <FormFieldGroupWithDescription alignment="x">
          <FormToggle
            title={t("features.sombreterre.preload.keepDataDesc")}
            value={sombreterreKeepServerData}
            onChange={(value) => configDispatch({ type: CONFIG_ACTIONS.SET_SOMBRETERRE_KEEP_SERVER_DATA, payload: value })}
          />
          <FormFieldDescription content={t("features.sombreterre.preload.keepDataDesc")} />
        </FormFieldGroupWithDescription>
      )}
    </>
  )
}

/**
 * Which Optimum release Play uses, shown only while the server offers one for testing: the stable one,
 * or a test release picked knowingly. Applied at the next Play, up or down, like a change on the server.
 */
function OptimumVersionPicker(): JSX.Element | null {
  const { t } = useTranslation()
  const { sombreterreOptimum } = useSettingsConfig()
  const { addNotification } = useNotificationsContext()
  const [versions, setVersions] = useState<SombreterreOptimumVersions | null>(null)

  useEffect(() => {
    void window.api.sombreterre.optimumVersions().then(setVersions, () => undefined)
  }, [])

  if (!sombreterreOptimum || !versions || versions.testing.length === 0) return null

  async function choose(version: string): Promise<void> {
    if (!versions) return
    try {
      await window.api.sombreterre.chooseOptimumVersion(version === versions.stable ? null : version)
      setVersions({ ...versions, chosen: version })
    } catch {
      addNotification(t("features.sombreterre.optimum.versionNotSaved"), "error")
    }
  }

  return (
    <FormFieldGroupWithDescription>
      <SelectMenu
        value={versions.chosen}
        options={[
          {
            key: versions.stable,
            label: versions.stable === "latest" ? t("features.sombreterre.optimum.latest") : versions.stable,
            tag: { text: t("features.sombreterre.optimum.stable"), tone: "good" }
          },
          ...versions.testing.map((version) => ({ key: version, label: version, tag: { text: t("features.sombreterre.optimum.testing"), tone: "caution" as const } }))
        ]}
        onChange={(version) => void choose(version)}
        size="w-full"
        title={t("features.sombreterre.optimum.versionDesc")}
      />
      <FormFieldDescription content={t("features.sombreterre.optimum.versionDesc")} />
    </FormFieldGroupWithDescription>
  )
}

/**
 * Whether the launcher measures the game process while it runs (#461).
 *
 * On by default. What it costs is one timer and a small file under the launcher's own user data,
 * and the description says the only thing a player needs to know about it: none of it leaves the
 * machine.
 */
function MeasurePlaySessionsToggle(): JSX.Element {
  const { t } = useTranslation()

  const { measurePlaySessions } = useSettingsConfig()
  const configDispatch = useConfigDispatch()

  return (
    <FormFieldGroupWithDescription alignment="x">
      <FormToggle
        title={t("features.config.measurePlaySessionsDesc")}
        value={measurePlaySessions}
        onChange={(value) => configDispatch({ type: CONFIG_ACTIONS.SET_MEASURE_PLAY_SESSIONS, payload: value })}
      />
      <FormFieldDescription content={t("features.config.measurePlaySessionsDesc")} />
    </FormFieldGroupWithDescription>
  )
}

/**
 * Whether a session may be kept on a machine with no system keyring (#481).
 *
 * Off in every config that has not been asked, and only ever turned on here. The description is
 * the whole point of the setting: with no keyring the only store left seals the session with a key
 * that ships in the binary, so anything running as the player can read it. Some people want the
 * convenience on a machine they alone use, and that is theirs to decide, but not to stumble into.
 *
 * Chromium picks its password store as the process starts, so the answer is read at the next
 * launch and not on the next login. The toggle says so, and says it again when touched, rather
 * than leaving someone to wonder why nothing changed.
 */
function AllowBasicSessionStoreToggle(): JSX.Element {
  const { t } = useTranslation()

  const { allowBasicSessionStore } = useSettingsConfig()
  const configDispatch = useConfigDispatch()
  const { addNotification } = useNotificationsContext()

  return (
    <FormFieldGroupWithDescription alignment="x">
      <FormToggle
        title={t("features.config.allowBasicSessionStoreDesc")}
        value={allowBasicSessionStore}
        onChange={(value) => {
          configDispatch({ type: CONFIG_ACTIONS.SET_ALLOW_BASIC_SESSION_STORE, payload: value })
          addNotification(t("features.config.allowBasicSessionStoreRestart"), "info")
        }}
      />
      <FormFieldDescription content={t("features.config.allowBasicSessionStoreDesc")} />
    </FormFieldGroupWithDescription>
  )
}

function UIScale(): JSX.Element {
  const { t } = useTranslation()

  const SCALE_OPTIONS = [
    { key: 50, label: "50%" },
    { key: 75, label: "75%" },
    { key: 100, label: "100%", hint: t("generic.default") },
    { key: 125, label: "125%" },
    { key: 150, label: "150%" }
  ]

  const [selectedScale, setSelectedScale] = useState<number>(Number(window.localStorage.getItem("uiScale")) || 100)

  useEffect(() => {
    document.documentElement.dataset.uiscale = selectedScale.toString()
    window.localStorage.setItem("uiScale", selectedScale.toString())
  }, [selectedScale])

  return <SelectMenu value={selectedScale} options={SCALE_OPTIONS} onChange={setSelectedScale} size="w-full" />
}

export default ConfigPage
