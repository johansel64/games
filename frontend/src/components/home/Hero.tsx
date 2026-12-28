import { ArrowRight, KeyRound, Play, Plus, ShieldCheck, Smartphone, Sparkles, Users } from 'lucide-react';
import { Avatar } from '../Avatar';
import { GameArt } from '../GameArt';

interface HeroProps {
  onCreate: () => void;
  onJoin: () => void;
}

export function Hero({ onCreate, onJoin }: HeroProps) {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -left-32 top-0 size-[28rem] rounded-full bg-grape/20 blur-3xl" />
        <div className="absolute -right-24 top-16 size-[26rem] rounded-full bg-sky/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 size-72 rounded-full bg-sun/10 blur-3xl" />
        <div className="bg-dots absolute right-0 top-8 h-64 w-64 opacity-30 [mask-image:radial-gradient(circle,black,transparent_75%)]" />
      </div>

      <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-8 pt-10 sm:px-6 sm:pb-14 sm:pt-16 lg:grid-cols-[1.04fr_0.96fr] lg:gap-6">
        <div className="text-center lg:text-left">
          <span className="pill border border-white/10 bg-white/[0.05] text-sky">
            <Sparkles className="size-3.5 text-sun" aria-hidden />
            Juegos para compartir en familia
          </span>
          <h1 className="text-balance mt-4 text-[42px] font-bold leading-[0.98] tracking-[-0.03em] text-ink sm:text-6xl lg:text-[68px]">
            ¿A qué vamos a{' '}
            <span className="relative inline-block whitespace-nowrap bg-gradient-to-r from-grape via-sky to-sky bg-clip-text text-transparent">
              jugar hoy?
              <svg
                viewBox="0 0 220 16"
                className="absolute -bottom-2 left-0 h-3 w-full text-grape sm:-bottom-3 sm:h-4"
                fill="none"
                aria-hidden
              >
                <path d="M4 11c34-8 69-9 104-5 35 3 72 5 108-2" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <p className="text-balance mx-auto mt-6 max-w-xl text-[17px] font-semibold leading-relaxed text-muted sm:text-lg lg:mx-0">
            Reúne a tus amigos y familia para disfrutar de juegos, retos y momentos inolvidables.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <button type="button" onClick={onCreate} className="btn btn-primary btn-lg w-full sm:w-auto">
              <Plus className="size-5" strokeWidth={3} aria-hidden />
              Crear una sala
            </button>
            <button type="button" onClick={onJoin} className="btn btn-white btn-lg w-full sm:w-auto">
              <KeyRound className="size-5 text-sky" strokeWidth={2.6} aria-hidden />
              Unirme con un código
            </button>
          </div>

          <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-extrabold text-muted sm:text-sm lg:justify-start">
            <li className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-mint" aria-hidden />
              Sin registro
            </li>
            <li className="flex items-center gap-1.5">
              <Smartphone className="size-4 text-sky" aria-hidden />
              En cualquier dispositivo
            </li>
            <li className="flex items-center gap-1.5">
              <Sparkles className="size-4 text-grape-dark" aria-hidden />
              Arcade 2D, IA y Bingo familiar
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
    <div className="relative mx-auto h-[450px] w-full max-w-[500px] sm:h-[450px]" aria-hidden>
      <div className="absolute left-1/2 top-[58%] size-[280px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-gradient-to-br from-grape/20 via-surface/40 to-sky/10 sm:top-1/2 sm:size-[380px]" />
      <div className="absolute left-1/2 top-[58%] size-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/10 sm:top-1/2 sm:size-[430px]" />

      {/* Tarjeta principal de sala */}
      <div className="absolute left-1/2 top-[58%] w-[252px] -translate-x-1/2 -translate-y-1/2 rotate-[-3deg] rounded-[30px] border border-white/10 bg-surface/95 p-4 shadow-[0_30px_70px_-25px_rgba(0,0,0,0.9)] backdrop-blur sm:top-1/2 sm:w-[300px] sm:-translate-y-[46%] sm:p-6 sm:rounded-[32px]">
        <div className="flex items-center justify-between gap-2">
          <span className="pill bg-mint-soft px-2.5 text-[9px] text-mint-dark sm:px-3 sm:text-[10px]">
            <span className="size-1.5 animate-pulse rounded-full bg-mint" />
            Sala privada
          </span>
          <span className="rounded-xl border border-white/10 bg-white/[0.05] px-2 py-1 font-mono text-[10px] font-bold tracking-widest text-ink sm:px-2.5 sm:text-xs">
            K7M2QX
          </span>
        </div>
        <p className="mt-4 font-display text-[25px] font-bold leading-none text-ink sm:text-[28px]">Sala lista</p>
        <p className="mt-1.5 text-sm font-bold text-muted">Bingo familiar · 4 jugadores</p>

        <div className="mt-4 flex items-center">
          <div className="flex -space-x-2.5">
            <Avatar avatar="zorro" size="sm" className="ring-[3px] ring-surface" />
            <Avatar avatar="panda" size="sm" className="ring-[3px] ring-surface" />
            <Avatar avatar="rana" size="sm" className="ring-[3px] ring-surface" />
            <Avatar avatar="unicornio" size="sm" className="ring-[3px] ring-surface" />
          </div>
          <span className="ml-auto flex items-center gap-1 text-xs font-extrabold text-muted">
            <Users className="size-3.5" />
            4 listos
          </span>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-grape to-[#7c3aed] py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_0_#4c1d95]">
          <Play className="size-4 fill-current" />
          Empezar partida
        </div>
      </div>

      {/* Carta de Bingo flotante */}
      <div className="animate-float absolute left-0 top-0 aspect-square w-[108px] overflow-hidden rounded-[20px] border border-white/20 shadow-[0_18px_32px_-18px_rgba(0,0,0,0.8)] sm:left-0 sm:top-2 sm:w-[140px] sm:rounded-[22px] [--float-rotate:-8deg]">
        <GameArt slug="bingo-familiar" theme="grape" compact />
        <span className="absolute bottom-1.5 left-1.5 right-1.5 rounded-full bg-[#0d1120]/85 px-1.5 py-0.5 text-center text-[8px] font-extrabold uppercase tracking-wide text-sky sm:bottom-2 sm:left-2 sm:right-2 sm:px-2 sm:py-1 sm:text-[9px]">
          Nuevo · Bingo
        </span>
      </div>

      {/* Carta de Trivia flotante */}
      <div className="animate-float-slow absolute right-0 top-0 aspect-square w-[96px] overflow-hidden rounded-[20px] border border-white/20 shadow-[0_18px_32px_-18px_rgba(0,0,0,0.8)] sm:right-0 sm:top-3 sm:w-[124px] sm:rounded-[22px] [--float-rotate:7deg]">
        <GameArt slug="trivia-familiar" theme="grape" compact />
      </div>

      {/* Bola de bingo */}
      <div className="animate-float absolute bottom-0 left-0 grid size-14 rotate-[-6deg] place-items-center rounded-full bg-gradient-to-br from-sky to-[#0284c7] font-display text-lg font-bold text-white shadow-[0_14px_24px_-14px_rgba(0,0,0,0.9)] ring-4 ring-white/20 sm:bottom-4 sm:left-0 sm:size-[72px] sm:text-2xl [--float-rotate:-6deg] [animation-delay:0.8s]">
          42
        </div>

      {/* Avatar grande */}
      <div className="animate-float-slow absolute bottom-0 right-0 grid size-14 rotate-[8deg] place-items-center rounded-[20px] border border-white/10 bg-surface shadow-[0_18px_32px_-18px_rgba(0,0,0,0.9)] sm:bottom-6 sm:right-0 sm:size-[78px] sm:rounded-[24px] [--float-rotate:8deg] [animation-delay:0.5s]">
        <span className="text-3xl sm:text-5xl">🦄</span>
      </div>

      <span className="absolute right-10 top-[44%] hidden items-center gap-1 rounded-full border border-white/10 bg-surface px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-mint-dark shadow-card lg:inline-flex">
        <Sparkles className="size-3" />
        IA · Fácil / Normal / Difícil
      </span>
      <ArrowRight className="absolute bottom-24 left-6 hidden size-6 rotate-[-18deg] text-sky/70 lg:block" strokeWidth={2.6} />
    </div>
  );
}
