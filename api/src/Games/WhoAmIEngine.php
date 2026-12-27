<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * ¿Quién soy? · 2 a 8 jugadores.
 * Cada jugador recibe un personaje secreto que NO puede ver; los demás sí lo ven en su pantalla.
 * La partida es interactiva: cualquiera escribe preguntas de sí/no en el chat y los demás jugadores
 * responden manualmente con Sí o No. Cada jugador tacha o destacha sus propios candidatos y acusa
 * cuando cree saber quién es. El servidor valida turnos, respuestas, acusaciones y puntajes.
 * Los aciertos suman por orden (100, 80, 65, 50, ...). Un fallo bloquea nuevas acusaciones 6 segundos.
 * La partida termina cuando todos descubren su personaje o al agotarse el tiempo (3 minutos).
 */
final class WhoAmIEngine extends AbstractGame
{
    public const DURATION_MS = 180000;
    public const GUESS_COOLDOWN_MS = 6000;
    public const POINTS_BY_ORDER = [100, 80, 65, 50, 40, 30, 25, 20];
    public const DEFAULT_CATEGORY = 'animales';
    public const MIN_QUESTION_LENGTH = 3;
    public const MAX_QUESTION_LENGTH = 160;

    /** @var array<string, array{label:string,emoji:string,characters:list<array<string,mixed>>,questions:list<array<string,string>>}> */
    private const CATEGORIES = [
        'animales' => [
            'label' => 'Animales',
            'emoji' => '🐾',
            'characters' => [
                ['id' => 1, 'name' => 'León', 'emoji' => '🦁', 'attrs' => ['habitat' => 'sabana', 'dieta' => 'carnivoro', 'tamano' => 'grande']],
                ['id' => 2, 'name' => 'Jirafa', 'emoji' => '🦒', 'attrs' => ['habitat' => 'sabana', 'dieta' => 'herbivoro', 'tamano' => 'gigante']],
                ['id' => 3, 'name' => 'Elefante', 'emoji' => '🐘', 'attrs' => ['habitat' => 'selva', 'dieta' => 'herbivoro', 'tamano' => 'gigante']],
                ['id' => 4, 'name' => 'Tigre', 'emoji' => '🐯', 'attrs' => ['habitat' => 'selva', 'dieta' => 'carnivoro', 'tamano' => 'grande']],
                ['id' => 5, 'name' => 'Mono', 'emoji' => '🐵', 'attrs' => ['habitat' => 'selva', 'dieta' => 'omnivoro', 'tamano' => 'pequeno']],
                ['id' => 6, 'name' => 'Oso', 'emoji' => '🐻', 'attrs' => ['habitat' => 'bosque', 'dieta' => 'omnivoro', 'tamano' => 'grande']],
                ['id' => 7, 'name' => 'Zorro', 'emoji' => '🦊', 'attrs' => ['habitat' => 'bosque', 'dieta' => 'carnivoro', 'tamano' => 'mediano']],
                ['id' => 8, 'name' => 'Búho', 'emoji' => '🦉', 'attrs' => ['habitat' => 'bosque', 'dieta' => 'carnivoro', 'tamano' => 'pequeno']],
                ['id' => 9, 'name' => 'Ciervo', 'emoji' => '🦌', 'attrs' => ['habitat' => 'bosque', 'dieta' => 'herbivoro', 'tamano' => 'grande']],
                ['id' => 10, 'name' => 'Camello', 'emoji' => '🐪', 'attrs' => ['habitat' => 'desierto', 'dieta' => 'herbivoro', 'tamano' => 'grande']],
                ['id' => 11, 'name' => 'Escorpión', 'emoji' => '🦂', 'attrs' => ['habitat' => 'desierto', 'dieta' => 'carnivoro', 'tamano' => 'pequeno']],
                ['id' => 12, 'name' => 'Lagartija', 'emoji' => '🦎', 'attrs' => ['habitat' => 'desierto', 'dieta' => 'insectivoro', 'tamano' => 'pequeno']],
                ['id' => 13, 'name' => 'Pingüino', 'emoji' => '🐧', 'attrs' => ['habitat' => 'hielo', 'dieta' => 'carnivoro', 'tamano' => 'mediano']],
                ['id' => 14, 'name' => 'Foca', 'emoji' => '🦭', 'attrs' => ['habitat' => 'hielo', 'dieta' => 'carnivoro', 'tamano' => 'grande']],
                ['id' => 15, 'name' => 'Oso polar', 'emoji' => '🐻‍❄️', 'attrs' => ['habitat' => 'hielo', 'dieta' => 'carnivoro', 'tamano' => 'gigante']],
                ['id' => 16, 'name' => 'Ballena', 'emoji' => '🐋', 'attrs' => ['habitat' => 'mar', 'dieta' => 'carnivoro', 'tamano' => 'gigante']],
                ['id' => 17, 'name' => 'Delfín', 'emoji' => '🐬', 'attrs' => ['habitat' => 'mar', 'dieta' => 'carnivoro', 'tamano' => 'grande']],
                ['id' => 18, 'name' => 'Pulpo', 'emoji' => '🐙', 'attrs' => ['habitat' => 'mar', 'dieta' => 'carnivoro', 'tamano' => 'mediano']],
                ['id' => 19, 'name' => 'Pez payaso', 'emoji' => '🐠', 'attrs' => ['habitat' => 'mar', 'dieta' => 'omnivoro', 'tamano' => 'pequeno']],
                ['id' => 20, 'name' => 'Tortuga marina', 'emoji' => '🐢', 'attrs' => ['habitat' => 'mar', 'dieta' => 'herbivoro', 'tamano' => 'mediano']],
                ['id' => 21, 'name' => 'Vaca', 'emoji' => '🐄', 'attrs' => ['habitat' => 'granja', 'dieta' => 'herbivoro', 'tamano' => 'grande']],
                ['id' => 22, 'name' => 'Caballo', 'emoji' => '🐴', 'attrs' => ['habitat' => 'granja', 'dieta' => 'herbivoro', 'tamano' => 'gigante']],
                ['id' => 23, 'name' => 'Gallina', 'emoji' => '🐔', 'attrs' => ['habitat' => 'granja', 'dieta' => 'omnivoro', 'tamano' => 'pequeno']],
                ['id' => 24, 'name' => 'Cerdo', 'emoji' => '🐷', 'attrs' => ['habitat' => 'granja', 'dieta' => 'omnivoro', 'tamano' => 'mediano']],
            ],
            'questions' => [
                ['id' => 'hab_granja', 'label' => '¿Vive en la granja?', 'attr' => 'habitat', 'value' => 'granja'],
                ['id' => 'hab_selva', 'label' => '¿Vive en la selva?', 'attr' => 'habitat', 'value' => 'selva'],
                ['id' => 'hab_sabana', 'label' => '¿Vive en la sabana?', 'attr' => 'habitat', 'value' => 'sabana'],
                ['id' => 'hab_mar', 'label' => '¿Vive en el mar?', 'attr' => 'habitat', 'value' => 'mar'],
                ['id' => 'hab_bosque', 'label' => '¿Vive en el bosque?', 'attr' => 'habitat', 'value' => 'bosque'],
                ['id' => 'hab_desierto', 'label' => '¿Vive en el desierto?', 'attr' => 'habitat', 'value' => 'desierto'],
                ['id' => 'hab_hielo', 'label' => '¿Vive en el hielo?', 'attr' => 'habitat', 'value' => 'hielo'],
                ['id' => 'dieta_herbivoro', 'label' => '¿Es herbívoro?', 'attr' => 'dieta', 'value' => 'herbivoro'],
                ['id' => 'dieta_carnivoro', 'label' => '¿Es carnívoro?', 'attr' => 'dieta', 'value' => 'carnivoro'],
                ['id' => 'dieta_omnivoro', 'label' => '¿Es omnívoro?', 'attr' => 'dieta', 'value' => 'omnivoro'],
                ['id' => 'dieta_insectivoro', 'label' => '¿Come insectos?', 'attr' => 'dieta', 'value' => 'insectivoro'],
                ['id' => 'tam_pequeno', 'label' => '¿Es pequeño?', 'attr' => 'tamano', 'value' => 'pequeno'],
                ['id' => 'tam_mediano', 'label' => '¿Es mediano?', 'attr' => 'tamano', 'value' => 'mediano'],
                ['id' => 'tam_grande', 'label' => '¿Es grande?', 'attr' => 'tamano', 'value' => 'grande'],
                ['id' => 'tam_gigante', 'label' => '¿Es gigante?', 'attr' => 'tamano', 'value' => 'gigante'],
            ],
        ],
        'trabajos' => [
            'label' => 'Trabajos',
            'emoji' => '🧑‍🔧',
            'characters' => [
                ['id' => 1, 'name' => 'Médico/a', 'emoji' => '🧑‍⚕️', 'attrs' => ['lugar' => 'hospital', 'herramienta' => 'estetoscopio', 'ropa' => 'bata']],
                ['id' => 2, 'name' => 'Enfermero/a', 'emoji' => '💉', 'attrs' => ['lugar' => 'hospital', 'herramienta' => 'jeringa', 'ropa' => 'uniforme']],
                ['id' => 3, 'name' => 'Recepcionista', 'emoji' => '🧑‍💼', 'attrs' => ['lugar' => 'hospital', 'herramienta' => 'ordenador', 'ropa' => 'traje']],
                ['id' => 4, 'name' => 'Chef', 'emoji' => '🧑‍🍳', 'attrs' => ['lugar' => 'restaurante', 'herramienta' => 'cuchara', 'ropa' => 'delantal']],
                ['id' => 5, 'name' => 'Cajero/a', 'emoji' => '💳', 'attrs' => ['lugar' => 'restaurante', 'herramienta' => 'ordenador', 'ropa' => 'uniforme']],
                ['id' => 6, 'name' => 'Panadero/a', 'emoji' => '🥖', 'attrs' => ['lugar' => 'restaurante', 'herramienta' => 'cuchara', 'ropa' => 'uniforme']],
                ['id' => 7, 'name' => 'Maestro/a', 'emoji' => '👩‍🏫', 'attrs' => ['lugar' => 'escuela', 'herramienta' => 'libros', 'ropa' => 'traje']],
                ['id' => 8, 'name' => 'Profesor/a de arte', 'emoji' => '🎨', 'attrs' => ['lugar' => 'escuela', 'herramienta' => 'pincel', 'ropa' => 'delantal']],
                ['id' => 9, 'name' => 'Director/a', 'emoji' => '🧑‍💼', 'attrs' => ['lugar' => 'escuela', 'herramienta' => 'ordenador', 'ropa' => 'traje']],
                ['id' => 10, 'name' => 'Bibliotecario/a', 'emoji' => '📚', 'attrs' => ['lugar' => 'escuela', 'herramienta' => 'libros', 'ropa' => 'uniforme']],
                ['id' => 11, 'name' => 'Albañil', 'emoji' => '👷', 'attrs' => ['lugar' => 'obra', 'herramienta' => 'martillo', 'ropa' => 'casco']],
                ['id' => 12, 'name' => 'Carpintero/a', 'emoji' => '🪚', 'attrs' => ['lugar' => 'obra', 'herramienta' => 'martillo', 'ropa' => 'delantal']],
                ['id' => 13, 'name' => 'Arquitecto/a', 'emoji' => '📐', 'attrs' => ['lugar' => 'obra', 'herramienta' => 'ordenador', 'ropa' => 'casco']],
                ['id' => 14, 'name' => 'Pintor/a de casas', 'emoji' => '🖌️', 'attrs' => ['lugar' => 'obra', 'herramienta' => 'pincel', 'ropa' => 'uniforme']],
                ['id' => 15, 'name' => 'Astronauta', 'emoji' => '🧑‍🚀', 'attrs' => ['lugar' => 'espacio', 'herramienta' => 'ordenador', 'ropa' => 'casco']],
                ['id' => 16, 'name' => 'Científico/a', 'emoji' => '👩‍🔬', 'attrs' => ['lugar' => 'espacio', 'herramienta' => 'libros', 'ropa' => 'bata']],
                ['id' => 17, 'name' => 'Piloto espacial', 'emoji' => '🧑‍✈️', 'attrs' => ['lugar' => 'espacio', 'herramienta' => 'ordenador', 'ropa' => 'uniforme']],
                ['id' => 18, 'name' => 'Contador/a', 'emoji' => '🧮', 'attrs' => ['lugar' => 'oficina', 'herramienta' => 'ordenador', 'ropa' => 'traje']],
                ['id' => 19, 'name' => 'Abogado/a', 'emoji' => '⚖️', 'attrs' => ['lugar' => 'oficina', 'herramienta' => 'libros', 'ropa' => 'traje']],
                ['id' => 20, 'name' => 'Diseñador/a gráfico', 'emoji' => '🎨', 'attrs' => ['lugar' => 'oficina', 'herramienta' => 'pincel', 'ropa' => 'uniforme']],
                ['id' => 21, 'name' => 'Secretario/a', 'emoji' => '🗂️', 'attrs' => ['lugar' => 'oficina', 'herramienta' => 'ordenador', 'ropa' => 'uniforme']],
                ['id' => 22, 'name' => 'Trabajador/a social', 'emoji' => '🤝', 'attrs' => ['lugar' => 'hospital', 'herramienta' => 'libros', 'ropa' => 'uniforme']],
                ['id' => 23, 'name' => 'Nutricionista', 'emoji' => '🥗', 'attrs' => ['lugar' => 'restaurante', 'herramienta' => 'libros', 'ropa' => 'delantal']],
                ['id' => 24, 'name' => 'Secretario/a escolar', 'emoji' => '🗂️', 'attrs' => ['lugar' => 'escuela', 'herramienta' => 'ordenador', 'ropa' => 'uniforme']],
            ],
            'questions' => [
                ['id' => 'lugar_hospital', 'label' => '¿Trabaja en un hospital?', 'attr' => 'lugar', 'value' => 'hospital'],
                ['id' => 'lugar_escuela', 'label' => '¿Trabaja en una escuela?', 'attr' => 'lugar', 'value' => 'escuela'],
                ['id' => 'lugar_restaurante', 'label' => '¿Trabaja en un restaurante?', 'attr' => 'lugar', 'value' => 'restaurante'],
                ['id' => 'lugar_obra', 'label' => '¿Trabaja en una obra?', 'attr' => 'lugar', 'value' => 'obra'],
                ['id' => 'lugar_espacio', 'label' => '¿Trabaja en el espacio?', 'attr' => 'lugar', 'value' => 'espacio'],
                ['id' => 'lugar_oficina', 'label' => '¿Trabaja en una oficina?', 'attr' => 'lugar', 'value' => 'oficina'],
                ['id' => 'herra_estetoscopio', 'label' => '¿Usa estetoscopio?', 'attr' => 'herramienta', 'value' => 'estetoscopio'],
                ['id' => 'herra_jeringa', 'label' => '¿Usa jeringa?', 'attr' => 'herramienta', 'value' => 'jeringa'],
                ['id' => 'herra_pincel', 'label' => '¿Usa pincel?', 'attr' => 'herramienta', 'value' => 'pincel'],
                ['id' => 'herra_martillo', 'label' => '¿Usa martillo?', 'attr' => 'herramienta', 'value' => 'martillo'],
                ['id' => 'herra_libros', 'label' => '¿Trabaja con libros?', 'attr' => 'herramienta', 'value' => 'libros'],
                ['id' => 'herra_ordenador', 'label' => '¿Trabaja con computadora?', 'attr' => 'herramienta', 'value' => 'ordenador'],
                ['id' => 'herra_cuchara', 'label' => '¿Trabaja con cuchara?', 'attr' => 'herramienta', 'value' => 'cuchara'],
                ['id' => 'ropa_bata', 'label' => '¿Usa bata?', 'attr' => 'ropa', 'value' => 'bata'],
                ['id' => 'ropa_uniforme', 'label' => '¿Usa uniforme?', 'attr' => 'ropa', 'value' => 'uniforme'],
                ['id' => 'ropa_delantal', 'label' => '¿Usa delantal?', 'attr' => 'ropa', 'value' => 'delantal'],
                ['id' => 'ropa_casco', 'label' => '¿Usa casco?', 'attr' => 'ropa', 'value' => 'casco'],
                ['id' => 'ropa_traje', 'label' => '¿Usa traje?', 'attr' => 'ropa', 'value' => 'traje'],
            ],
        ],
        'anime' => [
            'label' => 'Anime',
            'emoji' => '✨',
            'characters' => [
                ['id' => 1, 'name' => 'Akira', 'emoji' => '🥷', 'attrs' => ['pelo' => 'rojo', 'poder' => 'fuego', 'accesorio' => 'espada']],
                ['id' => 2, 'name' => 'Yuki', 'emoji' => '🧙', 'attrs' => ['pelo' => 'azul', 'poder' => 'hielo', 'accesorio' => 'varita']],
                ['id' => 3, 'name' => 'Hana', 'emoji' => '🌸', 'attrs' => ['pelo' => 'rosa', 'poder' => 'agua', 'accesorio' => 'corona']],
                ['id' => 4, 'name' => 'Kaito', 'emoji' => '⚡', 'attrs' => ['pelo' => 'amarillo', 'poder' => 'rayo', 'accesorio' => 'gafas']],
                ['id' => 5, 'name' => 'Ren', 'emoji' => '🦹', 'attrs' => ['pelo' => 'morado', 'poder' => 'sombra', 'accesorio' => 'antifaz']],
                ['id' => 6, 'name' => 'Mika', 'emoji' => '👑', 'attrs' => ['pelo' => 'amarillo', 'poder' => 'viento', 'accesorio' => 'corona']],
                ['id' => 7, 'name' => 'Sora', 'emoji' => '🗡️', 'attrs' => ['pelo' => 'azul', 'poder' => 'viento', 'accesorio' => 'espada']],
                ['id' => 8, 'name' => 'Riku', 'emoji' => '🧝', 'attrs' => ['pelo' => 'verde', 'poder' => 'agua', 'accesorio' => 'varita']],
                ['id' => 9, 'name' => 'Emi', 'emoji' => '🦊', 'attrs' => ['pelo' => 'rosa', 'poder' => 'fuego', 'accesorio' => 'antifaz']],
                ['id' => 10, 'name' => 'Taro', 'emoji' => '🐉', 'attrs' => ['pelo' => 'rojo', 'poder' => 'rayo', 'accesorio' => 'varita']],
                ['id' => 11, 'name' => 'Nori', 'emoji' => '🥽', 'attrs' => ['pelo' => 'verde', 'poder' => 'viento', 'accesorio' => 'gafas']],
                ['id' => 12, 'name' => 'Yuna', 'emoji' => '❄️', 'attrs' => ['pelo' => 'morado', 'poder' => 'hielo', 'accesorio' => 'corona']],
                ['id' => 13, 'name' => 'Kuro', 'emoji' => '🔥', 'attrs' => ['pelo' => 'morado', 'poder' => 'fuego', 'accesorio' => 'espada']],
                ['id' => 14, 'name' => 'Aoi', 'emoji' => '🌊', 'attrs' => ['pelo' => 'azul', 'poder' => 'agua', 'accesorio' => 'gafas']],
                ['id' => 15, 'name' => 'Rin', 'emoji' => '🎭', 'attrs' => ['pelo' => 'rojo', 'poder' => 'viento', 'accesorio' => 'antifaz']],
                ['id' => 16, 'name' => 'Haru', 'emoji' => '🌿', 'attrs' => ['pelo' => 'verde', 'poder' => 'fuego', 'accesorio' => 'varita']],
                ['id' => 17, 'name' => 'Momo', 'emoji' => '🌙', 'attrs' => ['pelo' => 'rosa', 'poder' => 'sombra', 'accesorio' => 'gafas']],
                ['id' => 18, 'name' => 'Kenji', 'emoji' => '⭐', 'attrs' => ['pelo' => 'amarillo', 'poder' => 'sombra', 'accesorio' => 'espada']],
                ['id' => 19, 'name' => 'Luna', 'emoji' => '🔮', 'attrs' => ['pelo' => 'azul', 'poder' => 'sombra', 'accesorio' => 'corona']],
                ['id' => 20, 'name' => 'Zero', 'emoji' => '🕶️', 'attrs' => ['pelo' => 'rojo', 'poder' => 'hielo', 'accesorio' => 'gafas']],
                ['id' => 21, 'name' => 'Nami', 'emoji' => '🌀', 'attrs' => ['pelo' => 'verde', 'poder' => 'rayo', 'accesorio' => 'antifaz']],
                ['id' => 22, 'name' => 'Toshi', 'emoji' => '🏹', 'attrs' => ['pelo' => 'morado', 'poder' => 'rayo', 'accesorio' => 'espada']],
                ['id' => 23, 'name' => 'Saki', 'emoji' => '🪄', 'attrs' => ['pelo' => 'rosa', 'poder' => 'hielo', 'accesorio' => 'varita']],
                ['id' => 24, 'name' => 'Hikari', 'emoji' => '☀️', 'attrs' => ['pelo' => 'amarillo', 'poder' => 'agua', 'accesorio' => 'antifaz']],
            ],
            'questions' => [
                ['id' => 'pelo_rojo', 'label' => '¿Tiene el pelo rojo?', 'attr' => 'pelo', 'value' => 'rojo'],
                ['id' => 'pelo_azul', 'label' => '¿Tiene el pelo azul?', 'attr' => 'pelo', 'value' => 'azul'],
                ['id' => 'pelo_amarillo', 'label' => '¿Tiene el pelo amarillo?', 'attr' => 'pelo', 'value' => 'amarillo'],
                ['id' => 'pelo_verde', 'label' => '¿Tiene el pelo verde?', 'attr' => 'pelo', 'value' => 'verde'],
                ['id' => 'pelo_morado', 'label' => '¿Tiene el pelo morado?', 'attr' => 'pelo', 'value' => 'morado'],
                ['id' => 'pelo_rosa', 'label' => '¿Tiene el pelo rosa?', 'attr' => 'pelo', 'value' => 'rosa'],
                ['id' => 'poder_fuego', 'label' => '¿Controla el fuego?', 'attr' => 'poder', 'value' => 'fuego'],
                ['id' => 'poder_agua', 'label' => '¿Controla el agua?', 'attr' => 'poder', 'value' => 'agua'],
                ['id' => 'poder_viento', 'label' => '¿Controla el viento?', 'attr' => 'poder', 'value' => 'viento'],
                ['id' => 'poder_rayo', 'label' => '¿Controla el rayo?', 'attr' => 'poder', 'value' => 'rayo'],
                ['id' => 'poder_hielo', 'label' => '¿Controla el hielo?', 'attr' => 'poder', 'value' => 'hielo'],
                ['id' => 'poder_sombra', 'label' => '¿Controla la sombra?', 'attr' => 'poder', 'value' => 'sombra'],
                ['id' => 'accesorio_espada', 'label' => '¿Lleva espada?', 'attr' => 'accesorio', 'value' => 'espada'],
                ['id' => 'accesorio_varita', 'label' => '¿Lleva varita?', 'attr' => 'accesorio', 'value' => 'varita'],
                ['id' => 'accesorio_antifaz', 'label' => '¿Lleva antifaz?', 'attr' => 'accesorio', 'value' => 'antifaz'],
                ['id' => 'accesorio_corona', 'label' => '¿Lleva corona?', 'attr' => 'accesorio', 'value' => 'corona'],
                ['id' => 'accesorio_gafas', 'label' => '¿Lleva gafas?', 'attr' => 'accesorio', 'value' => 'gafas'],
            ],
        ],
        'personas' => [
            'label' => 'Personas',
            'emoji' => '🌟',
            'characters' => [
                ['id' => 1, 'name' => 'Marie Curie', 'emoji' => '👩‍🔬', 'attrs' => ['campo' => 'ciencia', 'region' => 'europa', 'epoca' => 'siglo20']],
                ['id' => 2, 'name' => 'Isaac Newton', 'emoji' => '🍎', 'attrs' => ['campo' => 'ciencia', 'region' => 'europa', 'epoca' => 'antes1900']],
                ['id' => 3, 'name' => 'Katherine Johnson', 'emoji' => '🧮', 'attrs' => ['campo' => 'ciencia', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 4, 'name' => 'Tu Youyou', 'emoji' => '🌿', 'attrs' => ['campo' => 'ciencia', 'region' => 'asia', 'epoca' => 'siglo20']],
                ['id' => 5, 'name' => 'Alexander Fleming', 'emoji' => '💉', 'attrs' => ['campo' => 'medicina', 'region' => 'europa', 'epoca' => 'siglo20']],
                ['id' => 6, 'name' => 'Neil Armstrong', 'emoji' => '🚀', 'attrs' => ['campo' => 'exploracion', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 7, 'name' => 'Valentina Tereshkova', 'emoji' => '👩‍🚀', 'attrs' => ['campo' => 'exploracion', 'region' => 'europa', 'epoca' => 'siglo20']],
                ['id' => 8, 'name' => 'Edmund Hillary', 'emoji' => '🧗', 'attrs' => ['campo' => 'exploracion', 'region' => 'oceania', 'epoca' => 'siglo20']],
                ['id' => 9, 'name' => 'Marco Polo', 'emoji' => '🧭', 'attrs' => ['campo' => 'exploracion', 'region' => 'europa', 'epoca' => 'antes1900']],
                ['id' => 10, 'name' => 'Frida Kahlo', 'emoji' => '🎨', 'attrs' => ['campo' => 'arte', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 11, 'name' => 'Leonardo da Vinci', 'emoji' => '🖼️', 'attrs' => ['campo' => 'arte', 'region' => 'europa', 'epoca' => 'antes1900']],
                ['id' => 12, 'name' => 'Yayoi Kusama', 'emoji' => '🍄', 'attrs' => ['campo' => 'arte', 'region' => 'asia', 'epoca' => 'siglo20']],
                ['id' => 13, 'name' => 'Pablo Picasso', 'emoji' => '🖌️', 'attrs' => ['campo' => 'arte', 'region' => 'europa', 'epoca' => 'siglo20']],
                ['id' => 14, 'name' => 'Wolfgang Amadeus Mozart', 'emoji' => '🎼', 'attrs' => ['campo' => 'musica', 'region' => 'europa', 'epoca' => 'antes1900']],
                ['id' => 15, 'name' => 'Michael Jackson', 'emoji' => '🕺', 'attrs' => ['campo' => 'musica', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 16, 'name' => 'Shakira', 'emoji' => '🎤', 'attrs' => ['campo' => 'musica', 'region' => 'america', 'epoca' => 'siglo21']],
                ['id' => 17, 'name' => 'Rosalía', 'emoji' => '💃', 'attrs' => ['campo' => 'musica', 'region' => 'europa', 'epoca' => 'siglo21']],
                ['id' => 18, 'name' => 'Pelé', 'emoji' => '⚽', 'attrs' => ['campo' => 'deporte', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 19, 'name' => 'Lionel Messi', 'emoji' => '🏆', 'attrs' => ['campo' => 'deporte', 'region' => 'america', 'epoca' => 'siglo21']],
                ['id' => 20, 'name' => 'Rafael Nadal', 'emoji' => '🎾', 'attrs' => ['campo' => 'deporte', 'region' => 'europa', 'epoca' => 'siglo21']],
                ['id' => 21, 'name' => 'Cathy Freeman', 'emoji' => '🏃‍♀️', 'attrs' => ['campo' => 'deporte', 'region' => 'oceania', 'epoca' => 'siglo20']],
                ['id' => 22, 'name' => 'Gabriel García Márquez', 'emoji' => '📖', 'attrs' => ['campo' => 'literatura', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 23, 'name' => 'Miguel de Cervantes', 'emoji' => '✍️', 'attrs' => ['campo' => 'literatura', 'region' => 'europa', 'epoca' => 'antes1900']],
                ['id' => 24, 'name' => 'Chimamanda Ngozi Adichie', 'emoji' => '📚', 'attrs' => ['campo' => 'literatura', 'region' => 'africa', 'epoca' => 'siglo21']],
                ['id' => 25, 'name' => 'Charlie Chaplin', 'emoji' => '🎩', 'attrs' => ['campo' => 'cine', 'region' => 'europa', 'epoca' => 'siglo20']],
                ['id' => 26, 'name' => 'Marilyn Monroe', 'emoji' => '🎥', 'attrs' => ['campo' => 'cine', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 27, 'name' => 'Akira Kurosawa', 'emoji' => '🎞️', 'attrs' => ['campo' => 'cine', 'region' => 'asia', 'epoca' => 'siglo20']],
                ['id' => 28, 'name' => 'Guillermo del Toro', 'emoji' => '👹', 'attrs' => ['campo' => 'cine', 'region' => 'america', 'epoca' => 'siglo21']],
                ['id' => 29, 'name' => 'Cleopatra', 'emoji' => '👑', 'attrs' => ['campo' => 'historia', 'region' => 'africa', 'epoca' => 'antes1900']],
                ['id' => 30, 'name' => 'Nelson Mandela', 'emoji' => '🕊️', 'attrs' => ['campo' => 'historia', 'region' => 'africa', 'epoca' => 'siglo20']],
                ['id' => 31, 'name' => 'Mahatma Gandhi', 'emoji' => '🙏', 'attrs' => ['campo' => 'historia', 'region' => 'asia', 'epoca' => 'siglo20']],
                ['id' => 32, 'name' => 'Juana de Arco', 'emoji' => '⚔️', 'attrs' => ['campo' => 'historia', 'region' => 'europa', 'epoca' => 'antes1900']],
                ['id' => 33, 'name' => 'Simón Bolívar', 'emoji' => '🗺️', 'attrs' => ['campo' => 'historia', 'region' => 'america', 'epoca' => 'antes1900']],
                ['id' => 34, 'name' => 'Martin Luther King Jr.', 'emoji' => '✊', 'attrs' => ['campo' => 'historia', 'region' => 'america', 'epoca' => 'siglo20']],
                ['id' => 35, 'name' => 'Malala Yousafzai', 'emoji' => '🎓', 'attrs' => ['campo' => 'historia', 'region' => 'asia', 'epoca' => 'siglo21']],
            ],
            'questions' => [
                ['id' => 'campo_ciencia', 'label' => '¿Se dedica a la ciencia?', 'attr' => 'campo', 'value' => 'ciencia'],
                ['id' => 'campo_medicina', 'label' => '¿Se dedica a la medicina?', 'attr' => 'campo', 'value' => 'medicina'],
                ['id' => 'campo_exploracion', 'label' => '¿Es explorador/a?', 'attr' => 'campo', 'value' => 'exploracion'],
                ['id' => 'campo_arte', 'label' => '¿Se dedica al arte?', 'attr' => 'campo', 'value' => 'arte'],
                ['id' => 'campo_musica', 'label' => '¿Se dedica a la música?', 'attr' => 'campo', 'value' => 'musica'],
                ['id' => 'campo_deporte', 'label' => '¿Es deportista?', 'attr' => 'campo', 'value' => 'deporte'],
                ['id' => 'campo_literatura', 'label' => '¿Se dedica a la literatura?', 'attr' => 'campo', 'value' => 'literatura'],
                ['id' => 'campo_cine', 'label' => '¿Trabaja en el cine?', 'attr' => 'campo', 'value' => 'cine'],
                ['id' => 'campo_historia', 'label' => '¿Es líder o figura histórica?', 'attr' => 'campo', 'value' => 'historia'],
                ['id' => 'region_america', 'label' => '¿Es de América?', 'attr' => 'region', 'value' => 'america'],
                ['id' => 'region_europa', 'label' => '¿Es de Europa?', 'attr' => 'region', 'value' => 'europa'],
                ['id' => 'region_asia', 'label' => '¿Es de Asia?', 'attr' => 'region', 'value' => 'asia'],
                ['id' => 'region_africa', 'label' => '¿Es de África?', 'attr' => 'region', 'value' => 'africa'],
                ['id' => 'region_oceania', 'label' => '¿Es de Oceanía?', 'attr' => 'region', 'value' => 'oceania'],
                ['id' => 'epoca_antes1900', 'label' => '¿Su época principal es antes de 1900?', 'attr' => 'epoca', 'value' => 'antes1900'],
                ['id' => 'epoca_siglo20', 'label' => '¿Su época principal es el siglo XX?', 'attr' => 'epoca', 'value' => 'siglo20'],
                ['id' => 'epoca_siglo21', 'label' => '¿Su época principal es el siglo XXI?', 'attr' => 'epoca', 'value' => 'siglo21'],
            ],
        ],
    ];

    /**
     * Preguntas adicionales sugeridas para el chat (no se responden solas: las contesta otro jugador).
     *
     * @var array<string, list<array{id:string,label:string}>>
     */
    private const EXTRA_QUESTIONS = [
        'animales' => [
            ['id' => 'extra_vuela', 'label' => '¿Puede volar?'],
            ['id' => 'extra_alas', 'label' => '¿Tiene alas?'],
            ['id' => 'extra_pelo', 'label' => '¿Tiene el cuerpo cubierto de pelo?'],
            ['id' => 'extra_escamas', 'label' => '¿Tiene escamas?'],
            ['id' => 'extra_cola_larga', 'label' => '¿Tiene una cola larga?'],
            ['id' => 'extra_mas_grande', 'label' => '¿Es más grande que una persona?'],
            ['id' => 'extra_grupo', 'label' => '¿Suele vivir en grupo?'],
            ['id' => 'extra_colores', 'label' => '¿Tiene colores muy llamativos?'],
            ['id' => 'extra_cuernos', 'label' => '¿Tiene cuernos o astas?'],
            ['id' => 'extra_domestico', 'label' => '¿Es un animal doméstico?'],
            ['id' => 'extra_nada', 'label' => '¿Puede nadar?'],
            ['id' => 'extra_manchas', 'label' => '¿Tiene manchas o rayas?'],
            ['id' => 'extra_peligroso', 'label' => '¿Puede ser peligroso?'],
            ['id' => 'extra_patas', 'label' => '¿Tiene patas?'],
            ['id' => 'extra_ruido', 'label' => '¿Hace un sonido fuerte?'],
            ['id' => 'extra_rapido', 'label' => '¿Es rápido?'],
            ['id' => 'extra_frio', 'label' => '¿Vive en lugares fríos?'],
            ['id' => 'extra_mascota', 'label' => '¿Podría ser una mascota?'],
        ],
        'trabajos' => [
            ['id' => 'extra_noche', 'label' => '¿Suele trabajar de noche?'],
            ['id' => 'extra_uniforme', 'label' => '¿Lleva uniforme en el trabajo?'],
            ['id' => 'extra_personas', 'label' => '¿Trabaja cara al público?'],
            ['id' => 'extra_peligro', 'label' => '¿Su trabajo implica algún peligro?'],
            ['id' => 'extra_ordenador', 'label' => '¿Pasa muchas horas frente a una computadora?'],
            ['id' => 'extra_creativo', 'label' => '¿Es un trabajo creativo?'],
            ['id' => 'extra_numeros', 'label' => '¿Trabaja mucho con números?'],
            ['id' => 'extra_aire_libre', 'label' => '¿Trabaja al aire libre?'],
            ['id' => 'extra_viajar', 'label' => '¿Tiene que viajar por su trabajo?'],
            ['id' => 'extra_delicado', 'label' => '¿Necesita precisión y cuidado?'],
            ['id' => 'extra_equipo', 'label' => '¿Suele trabajar en equipo?'],
            ['id' => 'extra_herramienta', 'label' => '¿Usa herramientas pesadas?'],
            ['id' => 'extra_estudios', 'label' => '¿Necesita muchos años de estudio?'],
            ['id' => 'extra_ruido', 'label' => '¿Trabaja en un lugar muy ruidoso?'],
            ['id' => 'extra_salud', 'label' => '¿Ayuda a cuidar la salud?'],
            ['id' => 'extra_artistico', 'label' => '¿Tiene que dibujar o pintar?'],
            ['id' => 'extra_publico', 'label' => '¿Habla con mucha gente cada día?'],
            ['id' => 'extra_aventura', 'label' => '¿Es un trabajo de aventura?'],
        ],
        'anime' => [
            ['id' => 'extra_protagonista', 'label' => '¿Parece el protagonista de una historia?'],
            ['id' => 'extra_villano', 'label' => '¿Parece un villano/a?'],
            ['id' => 'extra_magica', 'label' => '¿Usa magia?'],
            ['id' => 'extra_vuela', 'label' => '¿Puede volar?'],
            ['id' => 'extra_arma', 'label' => '¿Lleva un arma?'],
            ['id' => 'extra_animal', 'label' => '¿Tiene rasgos de animal?'],
            ['id' => 'extra_mascota', 'label' => '¿Tendría una mascota?'],
            ['id' => 'extra_energia', 'label' => '¿Tiene una personalidad muy energética?'],
            ['id' => 'extra_calma', 'label' => '¿Parece tranquilo/a y misterioso/a?'],
            ['id' => 'extra_sonrie', 'label' => '¿Suele sonreír mucho?'],
            ['id' => 'extra_oscuro', 'label' => '¿Su ropa o estilo es oscuro?'],
            ['id' => 'extra_colorido', 'label' => '¿Su pelo es de un color poco común?'],
            ['id' => 'extra_lucha', 'label' => '¿Pelea en la historia?'],
            ['id' => 'extra_amigos', 'label' => '¿Viaja con amigos?'],
            ['id' => 'extra_futuro', 'label' => '¿Parece venir del futuro?'],
            ['id' => 'extra_naturaleza', 'label' => '¿Su poder está ligado a la naturaleza?'],
            ['id' => 'extra_corona', 'label' => '¿Parece de la realeza?'],
            ['id' => 'extra_secreto', 'label' => '¿Esconde algún secreto?'],
        ],
        'personas' => [
            ['id' => 'extra_vivo', 'label' => '¿Está vivo/a actualmente?'],
            ['id' => 'extra_premio', 'label' => '¿Ganó un premio muy importante?'],
            ['id' => 'extra_espanol', 'label' => '¿Habla español?'],
            ['id' => 'extra_mujer', 'label' => '¿Es mujer?'],
            ['id' => 'extra_siglo', 'label' => '¿Vivió antes del siglo XX?'],
            ['id' => 'extra_artista', 'label' => '¿Es artista o músico/a?'],
            ['id' => 'extra_libro', 'label' => '¿Escribió un libro famoso?'],
            ['id' => 'extra_pelicula', 'label' => '¿Aparece en películas?'],
            ['id' => 'extra_ciencia', 'label' => '¿Hizo un descubrimiento científico?'],
            ['id' => 'extra_politica', 'label' => '¿Se dedicó a la política?'],
            ['id' => 'extra_america', 'label' => '¿Nació en América?'],
            ['id' => 'extra_deporte', 'label' => '¿Practicó un deporte profesionalmente?'],
            ['id' => 'extra_fama', 'label' => '¿Es una persona muy famosa?'],
            ['id' => 'extra_riesgo', 'label' => '¿Arriesgó su vida por una causa?'],
            ['id' => 'extra_obra', 'label' => '¿Creó una obra muy conocida?'],
            ['id' => 'extra_joven', 'label' => '¿Ganó fama siendo muy joven?'],
            ['id' => 'extra_dinero', 'label' => '¿Nació en una familia humilde?'],
            ['id' => 'extra_cambio', 'label' => '¿Cambió la historia o la cultura?'],
        ],
    ];

    public function slug(): string
    {
        return 'quien-soy';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 8;
    }

    /** @return list<array{id:string,label:string,emoji:string}> */
    public static function availableCategories(): array
    {
        $out = [];
        foreach (self::CATEGORIES as $id => $category) {
            $out[] = ['id' => $id, 'label' => $category['label'], 'emoji' => $category['emoji']];
        }
        return $out;
    }

    public static function categoryExists(string $category): bool
    {
        return isset(self::CATEGORIES[$category]);
    }

    public static function normalizeCategory(string $category): string
    {
        return isset(self::CATEGORIES[$category]) ? $category : self::DEFAULT_CATEGORY;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < 2) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', '¿Quién soy? necesita al menos 2 jugadores.');
        }
        $category = (string) ($options['category'] ?? self::DEFAULT_CATEGORY);
        if (!isset(self::CATEGORIES[$category])) {
            $category = self::DEFAULT_CATEGORY;
        }
        $characterIds = array_map(static fn (array $c): int => (int) $c['id'], self::CATEGORIES[$category]['characters']);
        shuffle($characterIds);
        $secrets = [];
        $solved = [];
        $scores = [];
        $blocked = [];
        $eliminated = [];
        foreach ($ids as $index => $id) {
            $secrets[$id] = $characterIds[$index % count($characterIds)];
            $solved[$id] = false;
            $scores[$id] = 0;
            $blocked[$id] = 0;
            $eliminated[$id] = [];
        }
        return [
            'phase' => 'playing',
            'category' => $category,
            'player_ids' => $ids,
            'secrets' => $secrets,
            'solved' => $solved,
            'solved_order' => [],
            'scores' => $scores,
            'eliminated' => $eliminated,
            'chat' => [],
            'next_message_number' => 1,
            'guess_blocked_until' => $blocked,
            'deadline_at' => $nowMs + self::DURATION_MS,
            'duration_ms' => self::DURATION_MS,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $categoryId = (string) $state['category'];
        $category = self::CATEGORIES[$categoryId] ?? self::CATEGORIES[self::DEFAULT_CATEGORY];
        $othersSecrets = [];
        foreach ($state['player_ids'] as $id) {
            if ((int) $id !== $viewerPlayerId && isset($state['secrets'][$id])) {
                $othersSecrets[(string) $id] = (int) $state['secrets'][$id];
            }
        }
        $isSolved = (bool) ($state['solved'][$viewerPlayerId] ?? false);
        $questions = [];
        foreach ($category['questions'] as $question) {
            $questions[] = ['id' => (string) $question['id'], 'label' => (string) $question['label']];
        }
        foreach (self::EXTRA_QUESTIONS[$categoryId] ?? self::EXTRA_QUESTIONS[self::DEFAULT_CATEGORY] as $question) {
            $questions[] = ['id' => $question['id'], 'label' => $question['label']];
        }
        $publicCharacters = [];
        foreach ($category['characters'] as $character) {
            $publicCharacters[] = [
                'id' => (int) $character['id'],
                'name' => (string) $character['name'],
                'emoji' => (string) $character['emoji'],
                'attrs' => $character['attrs'],
            ];
        }

        return [
            'phase' => $state['phase'],
            'category' => $categoryId,
            'category_label' => $category['label'],
            'player_ids' => $state['player_ids'],
            'characters' => $publicCharacters,
            'questions' => $questions,
            'scores' => $state['scores'],
            'solved' => $state['solved'],
            'solved_order' => $state['solved_order'],
            'deadline_at' => $state['deadline_at'],
            'duration_ms' => (int) $state['duration_ms'],
            'others_secrets' => $othersSecrets,
            'eliminated' => array_values(array_map('intval', $state['eliminated'][$viewerPlayerId] ?? [])),
            'chat' => $state['chat'],
            'your_solved' => $isSolved,
            'your_score' => (int) ($state['scores'][$viewerPlayerId] ?? 0),
            'your_character_id' => $isSolved ? ($state['secrets'][$viewerPlayerId] ?? null) : null,
            'your_guess_blocked_until' => (int) ($state['guess_blocked_until'][$viewerPlayerId] ?? 0),
            'forfeited_by' => $state['forfeited_by'],
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        $type = $this->actionType($action);
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] === 'finished') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        if ($nowMs >= (int) $state['deadline_at']) {
            throw new ApiException(409, 'INVALID_MOVE', 'Se acabó el tiempo de la partida.');
        }
        $categoryId = (string) $state['category'];
        $category = self::CATEGORIES[$categoryId] ?? self::CATEGORIES[self::DEFAULT_CATEGORY];

        if ($type === 'set_eliminated') {
            $raw = $action['ids'] ?? null;
            if (!is_array($raw) || count($raw) > count($category['characters'])) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Lista de descartes inválida.', ['field' => 'ids']);
            }
            $validIds = array_map(static fn (array $c): int => (int) $c['id'], $category['characters']);
            $clean = [];
            foreach ($raw as $id) {
                if (!is_int($id) || !in_array($id, $validIds, true)) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Personaje inválido en los descartes.', ['field' => 'ids']);
                }
                $clean[$id] = $id;
            }
            $state['eliminated'][$playerId] = array_values($clean);
            return $state;
        }

        if ($type === 'ask') {
            if ((bool) ($state['solved'][$playerId] ?? false)) {
                throw new ApiException(409, 'INVALID_MOVE', 'Ya descubriste tu personaje. Mira cómo juegan los demás.');
            }
            $text = $this->normalizeQuestionText($action['text'] ?? null);
            foreach ($state['chat'] as $entry) {
                if (($entry['type'] ?? '') === 'question' && (int) ($entry['player_id'] ?? 0) === $playerId && ($entry['answer'] ?? null) === null) {
                    throw new ApiException(409, 'INVALID_MOVE', 'Ya tienes una pregunta esperando respuesta.');
                }
            }
            $number = (int) ($state['next_message_number'] ?? 1);
            $state['next_message_number'] = $number + 1;
            $state['chat'][] = [
                'id' => 'm' . $number,
                'type' => 'question',
                'player_id' => $playerId,
                'text' => $text,
                'answer' => null,
                'answered_by' => null,
                'at' => $nowMs,
                'answered_at' => null,
            ];
            return $state;
        }

        if ($type === 'answer') {
            $questionId = $action['question_id'] ?? null;
            if (!is_string($questionId) || $questionId === '') {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Indica qué pregunta quieres responder.', ['field' => 'question_id']);
            }
            if (!array_key_exists('answer', $action) || !is_bool($action['answer'])) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'La respuesta debe ser Sí o No.', ['field' => 'answer']);
            }
            $foundIndex = null;
            foreach ($state['chat'] as $index => $entry) {
                if (($entry['id'] ?? '') === $questionId) {
                    $foundIndex = $index;
                    break;
                }
            }
            if ($foundIndex === null) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'La pregunta no existe.', ['field' => 'question_id']);
            }
            $entry = $state['chat'][$foundIndex];
            if (($entry['type'] ?? '') !== 'question') {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Ese mensaje no es una pregunta.', ['field' => 'question_id']);
            }
            if ((int) ($entry['player_id'] ?? 0) === $playerId) {
                throw new ApiException(403, 'FORBIDDEN', 'No puedes responder tu propia pregunta.');
            }
            if (!in_array((int) ($entry['player_id'] ?? 0), $state['player_ids'], true)) {
                throw new ApiException(409, 'INVALID_MOVE', 'La persona que preguntó ya no está en la partida.');
            }
            if (($entry['answer'] ?? null) !== null) {
                throw new ApiException(409, 'INVALID_MOVE', 'Esa pregunta ya fue respondida.');
            }
            $state['chat'][$foundIndex]['answer'] = $action['answer'];
            $state['chat'][$foundIndex]['answered_by'] = $playerId;
            $state['chat'][$foundIndex]['answered_at'] = $nowMs;
            return $state;
        }

        if ($type === 'guess') {
            if ((bool) ($state['solved'][$playerId] ?? false)) {
                throw new ApiException(409, 'INVALID_MOVE', 'Ya descubriste tu personaje.');
            }
            if ($nowMs < (int) ($state['guess_blocked_until'][$playerId] ?? 0)) {
                throw new ApiException(409, 'INVALID_MOVE', 'Espera unos segundos antes de volver a acusar.');
            }
            $characterId = $this->requireInt($action['character_id'] ?? null, 'Elige un personaje.');
            $character = $this->characterById($category, $characterId);
            if ($character === null) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Ese personaje no existe en esta categoría.');
            }
            $correct = (int) $state['secrets'][$playerId] === $characterId;
            $number = (int) ($state['next_message_number'] ?? 1);
            $state['next_message_number'] = $number + 1;
            $state['chat'][] = [
                'id' => 'm' . $number,
                'type' => 'guess',
                'player_id' => $playerId,
                'character_id' => $characterId,
                'name' => $character['name'],
                'correct' => $correct,
                'at' => $nowMs,
            ];
            if ($correct) {
                $state['solved'][$playerId] = true;
                $state['solved_order'][] = $playerId;
                $order = count($state['solved_order']) - 1;
                $state['scores'][$playerId] = self::POINTS_BY_ORDER[$order] ?? 20;
                $allSolved = true;
                foreach ($state['player_ids'] as $id) {
                    if (!($state['solved'][$id] ?? false)) {
                        $allSolved = false;
                        break;
                    }
                }
                if ($allSolved) {
                    $state['phase'] = 'finished';
                    $state['deadline_at'] = null;
                }
            } else {
                $state['guess_blocked_until'][$playerId] = $nowMs + self::GUESS_COOLDOWN_MS;
            }
            return $state;
        }

        throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
    }

    public function needsAdvance(array $state, int $nowMs): bool
    {
        if ($state['phase'] === 'finished') {
            return false;
        }
        $deadline = $state['deadline_at'] ?? null;
        return is_int($deadline) && $nowMs >= $deadline;
    }

    public function advance(array $state, int $nowMs): ?array
    {
        if ($state['phase'] === 'finished') {
            return null;
        }
        if ($nowMs < (int) $state['deadline_at']) {
            return null;
        }
        $state['phase'] = 'finished';
        $state['deadline_at'] = null;
        return $state;
    }

    public function onPlayerLeave(array $state, int $leftPlayerId, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if (!in_array($leftPlayerId, $ids, true)) {
            return $state;
        }
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        unset(
            $state['secrets'][$leftPlayerId],
            $state['solved'][$leftPlayerId],
            $state['scores'][$leftPlayerId],
            $state['eliminated'][$leftPlayerId],
            $state['guess_blocked_until'][$leftPlayerId]
        );
        $state['solved_order'] = $this->withoutPlayer($state['solved_order'], $leftPlayerId);
        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['forfeited_by'] = $leftPlayerId;
            return $state;
        }
        $allSolved = true;
        foreach ($remaining as $id) {
            if (!($state['solved'][$id] ?? false)) {
                $allSolved = false;
                break;
            }
        }
        if ($allSolved) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
        }
        return $state;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $scores = $state['scores'];
        if ($state['forfeited_by'] !== null && count($ids) === 1) {
            $id = $ids[0];
            return [[
                'player_id' => $id,
                'score' => (int) ($scores[$id] ?? 0),
                'position' => 1,
                'outcome' => 'win',
                'details' => ['reason' => 'abandono'],
            ]];
        }
        $ranking = $this->rankByScore($ids, $scores);
        $rows = [];
        foreach ($ids as $id) {
            $rows[] = [
                'player_id' => $id,
                'score' => (int) ($scores[$id] ?? 0),
                'position' => $ranking['positions'][$id],
                'outcome' => $ranking['outcomes'][$id],
                'details' => [],
            ];
        }
        usort($rows, static fn (array $a, array $b): int => $a['position'] <=> $b['position'] ?: $b['score'] <=> $a['score']);
        return $rows;
    }

    private function normalizeQuestionText(mixed $value): string
    {
        if (!is_string($value)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una pregunta de Sí o No.', ['field' => 'text']);
        }
        $text = trim((string) preg_replace('/\s+/u', ' ', $value));
        $length = mb_strlen($text, 'UTF-8');
        if ($length < self::MIN_QUESTION_LENGTH || $length > self::MAX_QUESTION_LENGTH) {
            throw new ApiException(
                422,
                'VALIDATION_ERROR',
                'La pregunta debe tener entre ' . self::MIN_QUESTION_LENGTH . ' y ' . self::MAX_QUESTION_LENGTH . ' caracteres.',
                ['field' => 'text']
            );
        }
        if (!preg_match('/[\p{L}\p{N}]/u', $text)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una pregunta con texto válido.', ['field' => 'text']);
        }
        return $text;
    }

    /**
     * @param array{characters:list<array<string,mixed>>} $category
     * @return array<string,mixed>|null
     */
    private function characterById(array $category, int $id): ?array
    {
        foreach ($category['characters'] as $character) {
            if ((int) $character['id'] === $id) {
                return $character;
            }
        }
        return null;
    }
}
