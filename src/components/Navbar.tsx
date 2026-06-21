export default function Navbar() {
  return (
    <nav className="absolute top-0 inset-x-0 z-20 flex items-center justify-start px-8 md:px-12 pt-12 pb-7 bg-transparent">
      <span className="inline-flex items-center text-lg font-extrabold uppercase tracking-[0.02em] text-foreground select-none font-tech text-bold">
        {/* Stylized V with purple accent wedge nested in its opening */}
        <span className="relative mr-[0.02em] inline-flex">
          <span
            aria-hidden="true"
            className="absolute top-[0.16em] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[0.14em] border-t-[0.24em] border-x-transparent border-t-white"
          />
        </span>
      </span>
    </nav>
  );
}
