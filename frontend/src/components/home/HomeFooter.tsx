import { Plus, Sparkles } from 'lucide-react';
import { Logo } from '../Logo';

export function CtaBand({ onCreate }: { onCreate: () => void }) {
  return (
    <section className="pb-14 pt-12 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[36px] border border-white/10 bg-gradient-to-br from-[#2b1f52] via-[#1b1e37] to-[#0e2733] px-6 py-10 text-white shadow-card sm:px-12 sm:py-14">
          <div className="bg-dots-light pointer-events-none absolute inset-0 opacity-40" aria-hidden />
          <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-grape/35 blur-2xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-sky/20 blur-2xl" aria-hidden />
          <span className="absolute right-10 top-8 hidden rotate-12 text-5xl sm:block" aria-hidden>
            🎲
          </span>
          <span className="absolute bottom-7 right-28 hidden -rotate-12 text-4xl sm:block" aria-hidden>
            ✨
          </span>

          <div className="relative flex flex-col items-start gap-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="pill border border-white/10 bg-white/[0.06] text-sun">
                <Sparkles className="size-3.5" aria-hidden />
                ¿Ya tienes 5 minutos?
              </span>
              <h2 className="text-balance mt-4 text-3xl font-bold leading-[1.05] text-white sm:text-[42px]">
                La próxima tarde de juegos empieza con un clic.
              </h2>
              <p className="mt-3 max-w-xl text-[15px] font-semibold leading-relaxed text-white/70 sm:text-base">
                Crea una sala, comparte el enlace con tu familia y dejen que las risas hagan el resto.
              </p>
            </div>
            <button type="button" onClick={onCreate} className="btn btn-sun btn-lg shrink-0">
              <Plus className="size-5" strokeWidth={3} aria-hidden />
              Crear una sala
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HomeFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-white/[0.02]">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-8 text-center sm:px-6 md:flex-row md:justify-between md:text-left">
        <div className="flex flex-col items-center gap-2 md:items-start">
          <Logo />
          <p className="max-w-xs text-sm font-semibold text-muted">
            Un pequeño centro de entretenimiento para compartir en familia.
          </p>
        </div>
        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-extrabold text-muted" aria-label="Enlaces del pie">
          <a href="#juegos" className="transition hover:text-ink">
            Juegos
          </a>
          <a href="#recientes" className="transition hover:text-ink">
            Recientes
          </a>
          <a href="#como-funciona" className="transition hover:text-ink">
            Cómo funciona
          </a>
          <span className="hidden text-muted/30 sm:inline">·</span>
          <span className="text-xs font-bold text-muted/80">Sin registros · Sin pagos · Solo diversión</span>
        </nav>
      </div>
      <div className="border-t border-white/[0.06] py-4 text-center text-xs font-bold text-muted/70">
        © {new Date().getFullYear()} Game Hub · Hecho con cariño para jugar juntos
      </div>
    </footer>
  );
}
