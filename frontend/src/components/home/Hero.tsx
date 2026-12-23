import { ArrowRight, Circle, KeyRound, Play, Plus, ShieldCheck, Smartphone, Sparkles, Users, X } from 'lucide-react';
import { Avatar } from '../Avatar';

interface HeroProps {
  onCreate: () => void;
  onJoin: () => void;
}

export function Hero({ onCreate, onJoin }: HeroProps) {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-0" aria-hidden>
        <div className="absolute -left-24 top-10 size-72 rounded-full bg-coral-soft/70 blur-3xl" />
        <div className="absolute -right-20 top-0 size-96 rounded-full bg-sun-soft/80 blur-3xl" />
        <div className="bg-dots absolute right-0 top-0 h-56 w-56 opacity-45 [mask-image:radial-gradient(circle,black,transparent_75%)]" />
      </div>

      <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-8 pt-9 sm:px-6 sm:pb-14 sm:pt-14 lg:grid-cols-[1.04fr_0.96fr] lg:gap-4">
        <div className="text-center lg:text-left">
          <span className="pill mx-auto bg-sun-soft text-ink lg:mx-0">
            <Sparkles className="size-3.5 text-sun-dark" aria-hidden />
            Juegos para compartir en familia
          </span>
          <h1 className="text-balance mt-4 text-[42px] font-bold leading-[0.98] tracking-[-0.03em] text-ink sm:text-6xl lg:text-[68px]">
            La excusa perfecta para{' '}
            <span className="relative inline-block whitespace-nowrap text-coral">
              jugar juntos
              <svg
                viewBox="0 0 220 16"
                className="absolute -bottom-2 left-0 h-3 w-full text-sun sm:-bottom-3 sm:h-4"
                fill="none"
                aria-hidden
              >
                <path d="M4 11c34-8 69-9 104-5 35 3 72 5 108-2" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <p className="text-balance mx-auto mt-6 max-w-xl text-[17px] font-semibold leading-relaxed text-muted sm:text-lg lg:mx-0">
            Elige un juego, crea una sala privada y comparte el enlace por WhatsApp. Sin registros, sin pagos y sin
            complicaciones: solo ganas de pasarla bien.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <button type="button" onClick={onCreate} className="btn btn-primary btn-lg w-full sm:w-auto">
              <Plus className="size-5" strokeWidth={3} aria-hidden />
              Crear una sala
            </button>
            <button type="button" onClick={onJoin} className="btn btn-white btn-lg w-full sm:w-auto">
              <KeyRound className="size-5 text-coral" strokeWidth={2.6} aria-hidden />
              Unirme con un código
            </button>
          </div>

          <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-extrabold text-muted sm:text-sm lg:justify-start">
            <li className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-mint-dark" aria-hidden />
              Sin registro
            </li>
            <li className="flex items-center gap-1.5">
              <Smartphone className="size-4 text-sky-dark" aria-hidden />
              Desde cualquier dispositivo
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden>💛</span>
              Gratis y en familia
            </li>
          </ul>
        </div>

        <HeroIllustration />
      </div>
    </section>
  );
}

function HeroIllustration() {
  return (
    <div className="relative mx-auto h-[360px] w-full max-w-[470px] sm:h-[430px]" aria-hidden>
      <div className="absolute left-1/2 top-1/2 size-[290px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-sun-soft sm:size-[350px]" />
      <div className="absolute left-1/2 top-1/2 size-[330px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-ink/10 sm:size-[400px]" />

      {/* Tarjeta principal de sala */}
      <div className="absolute left-1/2 top-1/2 w-[252px] -translate-x-1/2 -translate-y-[46%] rotate-[-3deg] rounded-[32px] bg-white p-5 shadow-[0_28px_50px_-22px_rgba(43,36,64,0.45)] ring-1 ring-ink/5 sm:w-[286px] sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span className="pill bg-mint-soft text-mint-dark">
            <span className="size-1.5 animate-pulse rounded-full bg-mint" />
            Sala privada
          </span>
          <span className="rounded-xl bg-cream px-2.5 py-1 font-mono text-xs font-bold tracking-widest text-ink">
            K7M2QX
          </span>
        </div>
        <p className="mt-4 font-display text-[28px] font-bold leading-none text-ink">Sala lista</p>
        <p className="mt-1.5 text-sm font-bold text-muted">Tres en raya · 2 jugadores</p>

        <div className="mt-4 flex items-center">
          <div className="flex -space-x-2.5">
            <Avatar avatar="zorro" size="sm" className="ring-[3px] ring-white" />
            <Avatar avatar="panda" size="sm" className="ring-[3px] ring-white" />
            <Avatar avatar="rana" size="sm" className="ring-[3px] ring-white" />
            <Avatar avatar="unicornio" size="sm" className="ring-[3px] ring-white" />
          </div>
          <span className="ml-auto flex items-center gap-1 text-xs font-extrabold text-muted">
            <Users className="size-3.5" />
            4 listos
          </span>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-full bg-coral py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_0_var(--color-coral-dark)]">
          <Play className="size-4 fill-current" />
          Empezar partida
        </div>
      </div>

      {/* Mini tablero flotante */}
      <div className="animate-float absolute top-1 -left-5 origin-top-left grid scale-[0.8] grid-cols-3 gap-1.5 rounded-[24px] bg-white p-2.5 shadow-[0_18px_32px_-18px_rgba(43,36,64,0.45)] ring-1 ring-ink/5 [--float-rotate:-8deg] sm:top-7 sm:-left-7 sm:origin-center sm:scale-100">
        {(['X', 'O', null, null, 'X', null, 'O', null, 'X'] as const).map((cell, index) => (
          <span key={index} className="grid size-8 place-items-center rounded-[10px] bg-cream sm:size-9">
            {cell === 'X' && <X className="size-4 text-coral" strokeWidth={3.6} />}
            {cell === 'O' && <Circle className="size-3.5 text-sky-dark" strokeWidth={3.6} />}
          </span>
        ))}
      </div>

      {/* Tarjeta de elecciones */}
      <div className="animate-float-slow absolute bottom-1 left-0 flex items-center gap-1.5 rounded-[22px] bg-white px-3 py-2.5 shadow-[0_18px_32px_-18px_rgba(43,36,64,0.45)] ring-1 ring-ink/5 [--float-rotate:5deg] sm:bottom-4 sm:left-0">
        <span className="grid size-8 place-items-center rounded-xl bg-sun-soft text-lg">✊</span>
        <span className="grid size-9 place-items-center rounded-xl bg-grape-soft text-xl">✋</span>
        <span className="grid size-8 place-items-center rounded-xl bg-sky-soft text-lg">✌️</span>
      </div>

      {/* Burst coral */}
      <div className="animate-float absolute right-0 top-2 grid size-16 place-items-center rounded-full bg-coral text-2xl text-white shadow-[0_14px_24px_-14px_rgba(43,36,64,0.5)] [--float-rotate:10deg] [animation-delay:1.2s] sm:right-2 sm:top-6 sm:size-[72px] sm:text-3xl">
        🎉
      </div>

      {/* Avatar grande */}
      <div className="animate-float-slow absolute bottom-5 right-1 grid size-[70px] place-items-center rounded-[24px] bg-white shadow-[0_18px_32px_-18px_rgba(43,36,64,0.45)] ring-1 ring-ink/5 [--float-rotate:8deg] [animation-delay:0.6s] sm:bottom-8 sm:right-3 sm:size-[82px]">
        <Avatar avatar="unicornio" size="lg" className="ring-0" />
      </div>

      <Sparkles className="animate-wiggle absolute bottom-24 right-10 size-7 text-sun-dark sm:right-16 sm:size-8" />
      <span className="absolute left-[46%] top-0 size-3 rounded-full bg-sky" />
      <span className="absolute bottom-10 left-[43%] size-2.5 rounded-full bg-coral" />
      <ArrowRight className="absolute bottom-24 left-8 size-6 rotate-[-18deg] text-mint-dark sm:bottom-28 sm:left-12" strokeWidth={2.6} />
    </div>
  );
}
