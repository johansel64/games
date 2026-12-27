import { Gamepad2, MessageCircle, MousePointerClick, PartyPopper } from 'lucide-react';

const STEPS = [
  {
    title: 'Elige tu juego',
    text: 'Bingo familiar, trivial, dibujo, estrategia, palabras y mucho más. También con IA.',
    icon: MousePointerClick,
    card: 'from-[#3a2142] to-surface',
    iconBox: 'bg-coral-soft text-[#fda4af]',
    number: 'bg-coral text-[#2b0a14]',
  },
  {
    title: 'Crea tu sala',
    text: 'Escribe un apodo y elige tu avatar. Sin cuentas ni contraseñas.',
    icon: Gamepad2,
    card: 'from-[#3a2f19] to-surface',
    iconBox: 'bg-sun-soft text-sun-dark',
    number: 'bg-sun text-[#241604]',
  },
  {
    title: 'Comparte el enlace',
    text: 'Envía el enlace por WhatsApp o dicta el código de 6 letras. Entran con un clic.',
    icon: MessageCircle,
    card: 'from-[#14312f] to-surface',
    iconBox: 'bg-mint-soft text-mint-dark',
    number: 'bg-mint text-[#04231b]',
  },
  {
    title: 'Jueguen juntos',
    text: 'Empiecen la partida, cambien de juego sin perder la sala y pidan la revancha.',
    icon: PartyPopper,
    card: 'from-[#162c42] to-surface',
    iconBox: 'bg-sky-soft text-sky-dark',
    number: 'bg-sky text-[#06222a]',
  },
];

export function HowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-20 border-y border-white/[0.06] bg-white/[0.02] py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="pill bg-mint-soft text-mint-dark">Así de fácil</span>
          <h2 className="text-balance mt-3 text-3xl font-bold leading-tight text-ink sm:text-[42px]">
            De la idea a la partida en 4 pasos
          </h2>
          <p className="mt-3 text-base font-semibold leading-relaxed text-muted sm:text-lg">
            Pensado para que hasta la abuela pueda entrar sin pedir ayuda (bueno, casi).
          </p>
        </div>

        <ol className="mt-9 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className={`relative overflow-hidden rounded-[28px] border border-white/[0.07] bg-gradient-to-br p-5 shadow-card sm:p-6 ${step.card}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`grid size-12 place-items-center rounded-2xl ${step.iconBox}`}>
                    <Icon className="size-6" strokeWidth={2.4} aria-hidden />
                  </span>
                  <span
                    className={`grid size-8 place-items-center rounded-full font-display text-sm font-bold ${step.number}`}
                    aria-hidden
                  >
                    {index + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-xl font-bold leading-tight text-ink">{step.title}</h3>
                <p className="mt-1.5 text-[14.5px] font-semibold leading-relaxed text-muted">{step.text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
