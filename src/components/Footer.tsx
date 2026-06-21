const COLUMNS: { title: string; links: string[] }[] = [
  {
    title: "Platform",
    links: ["Documentation", "GitHub"],
  },
  {
    title: "Reach Out",
    links: ["Twitter", "Discord", "Email", "Feedback / Report"],
  },
  {
    title: "Legal",
    links: ["Privacy Policy", "Terms of Use"],
  },
];

export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-white/10 bg-foreground text-background">
      <div className="relative z-10 mx-auto max-w-6xl px-6 pt-20">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div>
            <span className="inline-flex items-center text-2xl font-extrabold uppercase tracking-[0.02em] text-background select-none font-tech">
              <span className="relative mr-[0.02em] inline-flex">
                V
                <span
                  aria-hidden="true"
                  className="absolute top-[0.16em] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[0.14em] border-t-[0.24em] border-x-transparent border-t-accent"
                />
              </span>
              elocity
            </span>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-background/50 font-body">
              The next generation of AI-powered workflow automation. Build,
              connect, and scale with absolute ease.
            </p>
          </div>

          {/* Link columns */}
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-medium text-background font-body">
                {col.title}
              </h3>
              <ul className="mt-5 flex flex-col gap-4">
                {col.links.map((link) => (
                  <li key={link}>
                    <a
                      href="#"
                      className="text-sm text-background/50 transition-colors hover:text-background font-body"
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Giant faded wordmark */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-0 mt-12 w-full select-none text-center"
      >
        <span className="block font-tech text-[15vw] font-extrabold uppercase leading-[0.8] tracking-tight text-background/[0.04] -mb-[0.1em]">
          Velocity
        </span>
      </div>
    </footer>
  );
}
