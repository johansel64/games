export interface GameHelp {
  objective: string;
  steps: string[];
  controls: string;
  points: string;
  tip?: string;
}

export const GAME_HELP: Record<string, GameHelp> = {
  'tres-en-raya': {
    objective: 'Consigue tres símbolos iguales en línea antes que tu rival.',
    steps: [
      'Por turnos, cada jugador coloca su símbolo (X u O) en una casilla libre.',
      'Gana quien complete tres en línea: horizontal, vertical o diagonal.',
      'Si se llenan las 9 casillas sin una línea, la partida es empate.',
    ],
    controls: 'Toca una casilla o pulsa las teclas 1–9 en el teclado.',
    points: 'Victoria: 1 punto. Empate: 0 puntos.',
    tip: 'El centro y las esquinas son las casillas más valiosas.',
  },
  'cuatro-en-linea': {
    objective: 'Sé el primero en alinear cuatro fichas de tu color.',
    steps: [
      'Por turnos, elige una columna y tu ficha cae hasta el hueco más bajo disponible.',
      'Alinea cuatro fichas en horizontal, vertical o diagonal para ganar.',
      'Si se llena el tablero sin cuatro en línea, es empate.',
    ],
    controls: 'Toca una columna o pulsa las teclas 1–7 para soltar tu ficha.',
    points: 'Victoria: 1 punto. Empate: 0 puntos.',
    tip: 'Vigila las tres en raya del rival: bloquear a tiempo también gana partidas.',
  },
  damas: {
    objective: 'Deja a tu rival sin fichas o sin movimientos legales.',
    steps: [
      'Las fichas avanzan en diagonal hacia delante, una casilla por turno.',
      'Si puedes capturar, estás obligado a comer; si puedes seguir comiendo con la misma ficha, continúas.',
      'Al llegar a la última fila, se corona: la reina se desliza por cualquier cantidad de casillas en diagonal y captura a distancia.',
      'Si pasan 80 jugadas sin capturas, la partida es tablas.',
    ],
    controls: 'Toca una ficha resaltada y luego una casilla de destino. Toca otra vez la ficha para deseleccionarla.',
    points: 'Victoria: 1 punto. Tablas: 0 puntos.',
    tip: 'Las capturas son obligatorias: a veces conviene no dejar una ficha expuesta.',
  },
  ajedrez: {
    objective: 'Da jaque mate al rey rival o consigue tablas según las reglas del ajedrez.',
    steps: [
      'Las blancas empiezan. Toca una pieza y después una casilla resaltada para moverla.',
      'Cada pieza tiene su movimiento: peones avanzan, caballos saltan, y alfiles, torres y reina se deslizan.',
      'No puedes dejar a tu rey en jaque. Enroque y captura al paso están disponibles cuando cumplen sus reglas.',
      'Al llegar al extremo opuesto con un peón, elige reina, torre, alfil o caballo.',
    ],
    controls: 'Toca una pieza propia y su destino resaltado. En la promoción, elige la pieza que quieras.',
    points: 'Jaque mate: 1 punto. Ahogado, repetición, regla de 50 jugadas o material insuficiente: tablas.',
    tip: 'Desarrolla tus piezas y mantén protegido a tu rey; puedes jugar contra otra persona o contra la IA.',
  },
  buscaminas: {
    objective: 'Despeja todas las casillas seguras sin pisar una mina, en solitario o antes que tus rivales.',
    steps: [
      'Elige una dificultad: Fácil (9×9, 10 minas), Normal (16×16, 40 minas) o Difícil (30×16, 99 minas).',
      'Puedes iniciar la partida tú solo o invitar a otras personas para competir en el mismo campo.',
      'En modo competitivo, cada persona tiene sus propias casillas reveladas y banderas.',
      'Revela una casilla para ver cuántas minas hay en sus ocho vecinas; las zonas vacías se abren en grupo.',
      'Marca con bandera las casillas que sospechas que esconden minas; tienes una bandera por mina.',
      'Despeja todas las casillas seguras para ganar. En una carrera, pisar una mina te elimina; en solitario termina la partida.',
    ],
    controls: 'Toca una casilla para revelarla. Activa «Poner bandera» o usa clic derecho para marcar/desmarcar una casilla oculta.',
    points: 'Despejar el campo: 1 punto. Si pierdes en solitario, el resultado es derrota.',
    tip: 'Una bandera no demuestra que haya una mina: usa los números de las casillas ya reveladas.',
  },
  'piedra-papel-tijera': {
    objective: 'Suma más puntos que nadie durante 5 rondas.',
    steps: [
      'Todos eligen a la vez piedra, papel o tijera; nadie ve la elección ajena hasta el revelado.',
      'Piedra vence a tijera, tijera vence a papel y papel vence a piedra.',
      'Cada jugador suma 1 punto por cada rival al que vence en la ronda.',
      'Si nadie vence a nadie, la ronda no reparte puntos.',
    ],
    controls: 'Toca una mano o pulsa 1 (piedra), 2 (papel) o 3 (tijera).',
    points: 'Cada victoria sobre un rival suma 1 punto.',
    tip: 'Con 3 o más jugadores las alianzas implícitas cambian cada ronda.',
  },
  'trivia-familiar': {
    objective: 'Acierta el mayor número de preguntas posible.',
    steps: [
      'Hay 10 preguntas; cada una tiene 15 segundos para responder.',
      'Todos responden en paralelo y la respuesta se revela cuando todos eligen o vence el tiempo.',
      'Cada acierto suma 100 puntos; al final gana quien más suma.',
      'El anfitrión puede añadir preguntas personalizadas desde la sala de espera.',
    ],
    controls: 'Toca una opción o pulsa A–D (o 1–4) en el teclado.',
    points: '+100 puntos por respuesta correcta.',
    tip: 'Si dudas, responde igualmente: no responder nunca suma.',
  },
  memoria: {
    objective: 'Encuentra más parejas que nadie.',
    steps: [
      'Por turnos, voltea dos cartas para buscar una pareja de dibujos iguales.',
      'Si coinciden, te llevas la pareja y sigues jugando.',
      'Si no coinciden, se quedan visibles un instante y pasa el turno.',
      'Cuando todas las parejas están encontradas, gana quien tenga más.',
    ],
    controls: 'Toca dos cartas boca abajo para voltearlas.',
    points: '1 punto por cada pareja encontrada.',
    tip: 'Recuerda las cartas que fallaste: la próxima vez será tu pareja.',
  },
  'adivina-quien': {
    objective: 'Adivina el personaje secreto de tu rival antes de que adivine el tuyo.',
    steps: [
      'Cada jugador recibe un personaje secreto distinto y ve el suyo; intenta descubrir el del rival.',
      'En tu turno escribe una pregunta de Sí o No en el chat; tu rival la responde manualmente.',
      'Tacha o destacha personajes en tu tablero según lo que deduzcas y acusa cuando lo tengas claro. Si fallas, pierdes el turno.',
    ],
    controls: 'Escribe tu pregunta (o toca una idea para completarla) y pulsa “Enviar pregunta”. Cuando te toque responder, pulsa “Sí” o “No”. Toca tarjetas para tacharlas y “Acusar” para intentar adivinar.',
    points: 'Adivinar el personaje correcto gana la partida.',
    tip: 'Empieza por preguntas amplias (color de piel, pelo o accesorio) y ve tachando con calma; las ideas son solo sugerencias, puedes preguntar lo que quieras.',
  },
  'dibuja-y-adivina': {
    objective: 'Adivina lo que dibuja tu equipo o haz que adivinen tu dibujo.',
    steps: [
      'Por rondas, el dibujante elige una palabra de las 3 opciones y la dibuja en el lienzo.',
      'Los demás escriben lo que creen que es. El primer acierto suma 100 puntos y el dibujante 50.',
      'No se pueden escribir letras ni números en el dibujo.',
      'Si el dibujante sale de la ronda, la ronda se reinicia con otra persona.',
    ],
    controls: 'Dibuja con el dedo o el ratón; usa colores, grosor y “Deshacer”. Adivina escribiendo abajo y pulsando “Adivinar”.',
    points: '+100 al primero que acierta · +50 para quien dibuja.',
    tip: 'Empieza por las formas grandes y deja los detalles pequeños para el final.',
  },
  palabras: {
    objective: 'Sé el último jugador con vidas.',
    steps: [
      'Por turnos, escribe una palabra del diccionario que empiece por la última letra de la palabra anterior.',
      'No se pueden repetir palabras ya usadas y tienes 25 segundos por turno.',
      'Cada acierto suma 2 puntos por letra; si se agota el tiempo pierdes una vida.',
      'Empiezas con 3 vidas; quien se queda sin vidas queda eliminado.',
    ],
    controls: 'Escribe tu palabra y pulsa “Enviar” o toca una idea del diccionario.',
    points: '+2 puntos por cada letra de la palabra.',
    tip: 'Las palabras terminadas en una letra difícil dejan al siguiente sin ideas.',
  },
  ahorcado: {
    objective: 'Completa la palabra o sumar más puntos antes de agotar los 6 fallos.',
    steps: [
      'La palabra secreta da una categoría como pista y se muestra con guiones.',
      'Por turnos, cada jugador propone una letra. Si acierta suma 10 puntos y sigue jugando; si falla pasa el turno.',
      'Al completar la palabra, quien puso la última letra suma 20 puntos extra.',
      'Con 6 fallos compartidos la partida termina y gana el mayor puntaje.',
    ],
    controls: 'Toca el teclado en pantalla o pulsa una letra en tu teclado físico.',
    points: '+10 por letra acertada · +20 por completar la palabra.',
    tip: 'Empieza por las vocales y las consonantes más frecuentes.',
  },
  charadas: {
    objective: 'Adivina la charada que actúa otra persona.',
    steps: [
      'Por rondas, quien actúa elige una opción y la representa sin decir la palabra ni escribirla.',
      'Los demás escriben sus respuestas en el chat del juego; el primer acierto suma 100 puntos y 50 para el actor.',
      'Quien actúa puede rendirse con “Me rindo con esta”.',
    ],
    controls: 'Quien actúa elige y representa; los demás escriben su respuesta y pulsan “Adivinar”.',
    points: '+100 al primero que acierta · +50 para quien actúa.',
    tip: 'Divide la charada en ideas sencillas: lugar, acción y objeto.',
  },
  'telefono-descompuesto': {
    objective: 'Disfrutar del misterio: la frase original se transforma paso a paso.',
    steps: [
      'La cadena alterna frases y dibujos durante 5, 7 o 9 pasos según los jugadores.',
      'Cada persona solo ve el paso anterior: interpreta una frase escribiendo otra, o dibuja lo que leyó.',
      'Al final se revela la cadena completa para comparar cómo empezó y cómo terminó.',
    ],
    controls: 'Escribe tu frase o dibuja con el dedo/ratón cuando te toque, y pulsa “Enviar” para pasar el relevo.',
    points: 'Sin puntuación: todos celebran la cadena resultante.',
    tip: 'Describe lo esencial de la frase o del dibujo sin complicarte.',
  },
  'bingo-familiar': {
    objective: 'Completa el patrón de la ronda en tu cartón y canta ¡BINGO! antes que nadie.',
    steps: [
      'El anfitrión canta números del 1 al 75 (uno a uno o con sorteo automático) y puede pausar la partida.',
      'Cada jugador tiene su propio cartón 5×5 con la casilla central LIBRE. Escucha el número cantado, búscalo en tu cartón y márcalo.',
      'Cuando completes la línea, X, L, T, cuatro esquinas o cartón lleno elegido para la ronda, pulsa ¡BINGO! para que el servidor lo valide.',
      'El anfitrión puede pasar a la siguiente modalidad o finalizar. Gana quien más rondas consiga.',
    ],
    controls: 'Toca los números de tu cartón para marcarlos. El anfitrión usa «Sacar siguiente número», el sorteo automático y la pausa. El botón «Ayuda» (solo anfitrión) resalta opcionalmente los números cantados en el tablero y el cartón; por defecto está desactivada. «Modo TV» abre la pantalla grande.',
    points: 'Cada ronda ganada suma 1 punto. Cuatro esquinas cuenta como patrón independiente; no equivale a X ni a cartón lleno.',
    tip: 'Presta atención al último número cantado y búscalo en tu cartón. La ayuda visual está desactivada por defecto para mantener el reto; es un juego recreativo, sin apuestas ni premios.',
  },
  'quien-soy': {
    objective: 'Descubre tu propio personaje secreto antes que nadie.',
    steps: [
      'Cada jugador recibe un personaje que no puede ver, pero los demás sí ven en su pantalla.',
      'Escribe preguntas de Sí o No en el chat sobre tu personaje. Los demás jugadores te responden manualmente (tú también respondes las suyas).',
      'Toca tus candidatos para descartar los que creas que no van. Cuando estés seguro, pulsa “Acusar”. Si fallas, esperas 6 segundos.',
      'Los aciertos suman por orden de llegada: 100, 80, 65, 50, 40, 30, 25, 20.',
    ],
    controls: 'Escribe tu pregunta (o toca una idea para copiarla), pulsa “Preguntar” y espera la respuesta. Responde las preguntas de los demás con “Sí” o “No” mirando su personaje. Toca tarjetas para descartarlas y “Acusar” para intentar adivinar.',
    points: '100, 80, 65, 50, 40, 30, 25, 20 puntos según el orden de acierto.',
    tip: 'Las preguntas sobre hábitat, dieta, tamaño, lugar de trabajo o época suelen descartar muchos candidatos; recuerda que las sugerencias son solo ideas y puedes escribir las tuyas.',
  },
};
