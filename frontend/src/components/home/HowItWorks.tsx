import { Gamepad2, MessageCircle, MousePointerClick, PartyPopper } from 'lucide-react';

const STEPS = [
  {
    title: 'Elige tu juego',
    text: 'Tres en raya, cuatro en línea, trivia, memoria o piedra, papel o tijera.',
    icon: MousePointerClick,
    card: 'bg-coral-soft',
    iconBox: 'bg-white text-coral',
    number: 'bg-coral text-white',
  },
  {
    title: 'Crea tu sala',
    text: 'Escribe un apodo y elige tu avatar. Sin cuentas ni contraseñas.',
    icon: Gamepad2,
    card: 'bg-sun-soft',
    iconBox: 'bg-white text-sun-dark',
    number: 'bg-sun text-ink',
  },
  {
    title: 'Comparte por WhatsApp',
    text: 'Envía el enlace o el código de 6 letras. Tu familia entra con un clic.',
    icon: MessageCircle,
    card: 'bg-mint-soft',
    iconBox: 'bg-white text-mint-dark',
    number: 'bg-mint text-white',
  },
  {
    title: 'Jueguen juntos',
    text: 'Empiecen la partida, ríanse un rato y pidan la revancha.',
    icon: PartyPopper,
    card: 'bg-sky-soft',
    iconBox: 'bg-white text-sky-dark',
    number: 'bg-sky text-ink',
  },
];

export function HowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-20 border-y border-line/70 bg-white/55 py-14 sm:py-20">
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
              <li key={step.title} className={`relative rounded-[28px] p-5 sm:p-6 ${step.card}`}>
                <div className="flex items-center justify-between">
                  <span className={`grid size-12 place-items-center rounded-2xl shadow-sm ${step.iconBox}`}>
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
                <p className="mt-1.5 text-[14.5px] font-semibold leading-relaxed text-ink/65">{step.text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
