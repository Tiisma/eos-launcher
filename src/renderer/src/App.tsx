import { lazy, Suspense, useEffect, useState } from "react"
import { HashRouter as Router, Route, Routes, useLocation } from "react-router-dom"
import { FiLoader } from "react-icons/fi"
import { useTranslation } from "react-i18next"
import { AnimatePresence, motion } from "motion/react"

import { ConfigProvider, useSettingsConfig } from "@renderer/features/config/contexts/ConfigContext"
import { NotificationsProvider } from "@renderer/contexts/NotificationsContext"
import { TaskProvider } from "@renderer/contexts/TaskManagerContext"
import { SombreterreProvider } from "@renderer/features/sombreterre/contexts/SombreterreContext"

import { restoreStoredLanguage } from "./i18n"
import NotificationsOverlay from "@renderer/components/layout/NotificationsOverlay"

import GlobalActionsWrapper from "@renderer/components/layout/GlobalActionsWrapper"
import PageErrorBoundary from "@renderer/components/layout/PageErrorBoundary"
import TopBar from "@renderer/components/layout/TopBar"

// Sombreterre: the launcher is the wiki's top menu over three pages. RiftLauncher's own screens
// (installations, versions, the ModDB browser, help) are not routed any more; their code stays in the
// tree as the fork's base. The session report is the one exception: a failed launch's notification
// offers it (useLaunchGame), so it keeps its route.
const SombreterreHome = lazy(() => import("@renderer/features/sombreterre/pages/SombreterreHome"))
const OptionalModsPage = lazy(() => import("@renderer/features/sombreterre/pages/OptionalModsPage"))
const ConfigPage = lazy(() => import("@renderer/features/config/pages/ConfigPage"))
const SessionReport = lazy(() => import("@renderer/features/installations/pages/SessionReport"))

function App(): JSX.Element {
  useEffect(() => {
    document.documentElement.dataset.uiscale = window.localStorage.getItem("uiScale") || "100"

    void restoreStoredLanguage()
  }, [])

  return (
    // NotificationsProvider wraps ConfigProvider, not the other way around:
    // ConfigContext's SAVE_CONFIG effect calls useNotificationsContext to
    // report save failures, which only resolves to a real provider (not the
    // no-op default) when NotificationsProvider is an ancestor.
    <NotificationsProvider>
      <ConfigProvider>
        <TaskProvider>
          <Router>
            <GlobalActionsWrapper>
              <SombreterreProvider>
                <div className="relative w-screen h-screen flex flex-col select-none bg-zinc-950">
                  <Loader />

                  <TopBar />

                  {/* min-w-0: a flex item will not shrink below its content by default, so one row that cannot
                      wrap would widen the page past the window and cut off the controls on its right. */}
                  <main className="relative w-full flex-1 min-h-0 min-w-0">
                    <Suspense fallback={<RouteLoader />}>
                      <AnimatedRoutes />
                    </Suspense>
                  </main>

                  <NotificationsOverlay />
                </div>
              </SombreterreProvider>
            </GlobalActionsWrapper>
          </Router>
        </TaskProvider>
      </ConfigProvider>
    </NotificationsProvider>
  )
}

function AnimatedRoutes(): JSX.Element {
  const location = useLocation()

  return (
    // The boundary wraps the routes and nothing above them: a page that throws is replaced in
    // place, and everything outside <main> keeps running.
    <PageErrorBoundary resetKey={location.pathname}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<AnimatedRoute element={<SombreterreHome />} />} />
          <Route path="/optional-mods" element={<AnimatedRoute element={<OptionalModsPage />} />} />
          <Route path="/config" element={<AnimatedRoute element={<ConfigPage />} />} />
          <Route path="/installations/report/:id" element={<AnimatedRoute element={<SessionReport />} />} />
          <Route path="*" element={<AnimatedRoute element={<SombreterreHome />} />} />
        </Routes>
      </AnimatePresence>
    </PageErrorBoundary>
  )
}

function AnimatedRoute({ element }: Readonly<{ element: React.ReactElement }>): JSX.Element {
  return (
    <motion.div transition={{ duration: 0.1 }} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full h-full">
      {element}
    </motion.div>
  )
}

/**
 * The floor the splash stays up for once it has been shown at all.
 *
 * Long enough that the splash never reads as a flicker on a launch where the config comes back
 * almost immediately, short enough that nobody waits on it. It is not the thing being waited for
 * any more, which is the point: the wait is the config read below, and this only stops a fast one
 * from making the splash blink.
 */
const SPLASH_MIN_VISIBLE_MS = 250

/**
 * Covers the window until the app has something real to show.
 *
 * It used to be a flat `setTimeout(..., 2000)` with nothing else gating it. The commit that added
 * it said so itself: "this is not the best implementation as it'll only waiting for 3 seconds and
 * that's it, the correct way should be waiting for everything to load properly and then disable
 * the loading screen. I just want to hide the first ms as the content is resizing and positioning
 * and it's ugly af." That is what this now does. Measured on a packaged Linux build, the window is
 * on screen 611 ms after the process starts, so the fixed timer was roughly 70% of how long a
 * launch felt, none of it spent waiting for anything.
 *
 * `schemaVersion` is the readiness signal because it is the one field that cannot be its initial
 * value once the config has arrived: `initialState` carries 0, every stored and every freshly
 * created config carries a real version, and ConfigProvider's own effects use exactly this test to
 * decide the config is loaded. Reading it here means no new context, no second source of truth.
 *
 * The route chunk behind the `Suspense` boundary is deliberately not waited for. It is a local file
 * served over the privileged app:// protocol with V8 code caching on, so it resolves far inside the
 * floor above; making the splash wait on it would mean plumbing readiness back out of a lazy import
 * for something that is never the slow part.
 */
export function Loader(): JSX.Element {
  const { t } = useTranslation()
  const { schemaVersion } = useSettingsConfig()

  const [minTimeElapsed, setMinTimeElapsed] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setMinTimeElapsed(true)
    }, SPLASH_MIN_VISIBLE_MS)

    return (): void => clearTimeout(timer)
  }, [])

  const isReady = minTimeElapsed && schemaVersion !== 0

  return (
    <AnimatePresence>
      {!isReady && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute top-0 left-0 w-full h-full flex items-center justify-center bg-black bg-image-vs bg-center bg-no-repeat bg-[length:auto_88%] z-1000"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.5 } }}
            exit={{ opacity: 0 }}
            className="w-full h-full flex flex-col gap-4 items-center justify-center bg-zinc-950/70"
          >
            <h1 className="font-serif text-4xl [font-variant:small-caps] tracking-[0.1em]">{t("components.loader.title")}</h1>
            <p className="text-xl">{t("components.loader.desc")}</p>
            <p className="pt-4">
              <FiLoader className="animate-spin text-5xl text-zinc-400 " />
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function RouteLoader(): JSX.Element {
  return (
    <div className="w-full h-full flex items-center justify-center">
      <FiLoader className="animate-spin text-4xl text-zinc-400" />
    </div>
  )
}

export default App
