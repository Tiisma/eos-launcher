import clsx from "clsx"

import emblem from "@renderer/assets/sombreterre/emblem.svg"

/**
 * A page of the top menu, laid out as the wiki lays out its pages: a centred sheet under a banner
 * (the wave band, the dark flesh banner with the emblem and the title, the thorn frieze).
 *
 * `parchment` is the wiki's paper, for reading pages; `night` keeps the launcher's dark form
 * controls readable, for the settings.
 */
function PageSheet({ title, tone = "night", children }: Readonly<{ title: string; tone?: "parchment" | "night"; children: React.ReactNode }>): JSX.Element {
  return (
    <div className="w-full max-w-[54rem] mx-auto my-4 shadow-[0_0_0_6px_var(--color-frame),0_0_0_8px_var(--color-zinc-950),0_18px_50px_rgba(0,0,0,0.55)]">
      <header>
        <div className="sombreterre-waves h-6 bg-flesh-dark" aria-hidden="true" />
        <div className="flex items-center gap-4 px-8 py-3 border-y-2 border-frame bg-[linear-gradient(180deg,#1d0c10,#3d1015_55%,#160a0d)]">
          <img src={emblem} alt="" className="w-12 h-13 object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]" />
          <h1 className="font-serif text-2xl [font-variant:small-caps] tracking-[0.18em] text-zinc-100 [text-shadow:0_2px_0_rgba(0,0,0,0.35)]">{title}</h1>
        </div>
        <div className={clsx("sombreterre-frieze h-3.5", tone === "parchment" ? "bg-parchment" : "bg-zinc-900")} aria-hidden="true" />
      </header>
      <div className={clsx("px-10 pt-4 pb-8", tone === "parchment" ? "sombreterre-parchment text-ink" : "bg-zinc-900 text-zinc-200")}>{children}</div>
    </div>
  )
}

export default PageSheet
