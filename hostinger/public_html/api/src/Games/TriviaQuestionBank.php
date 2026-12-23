<?php

declare(strict_types=1);

namespace GameHub\Games;

final class TriviaQuestionBank
{
    /**
     * Banco de preguntas de cultura general, en español y para toda la familia.
     * Cada pregunta: prompt, options (2-4) y correct (índice 0-based).
     *
     * @return list<array{prompt:string, options:list<string>, correct:int}>
     */
    public static function all(): array
    {
        return [
            ['prompt' => '¿Cuál es el planeta más cercano al Sol?', 'options' => ['Mercurio', 'Venus', 'Tierra', 'Marte'], 'correct' => 0],
            ['prompt' => '¿Cuántas patas tiene una araña?', 'options' => ['4', '6', '8', '10'], 'correct' => 2],
            ['prompt' => '¿Cuál es el océano más grande del mundo?', 'options' => ['Atlántico', 'Índico', 'Pacífico', 'Ártico'], 'correct' => 2],
            ['prompt' => '¿Qué animal es conocido como el «rey de la selva»?', 'options' => ['Tigre', 'León', 'Elefante', 'Oso'], 'correct' => 1],
            ['prompt' => '¿Cuántos días tiene una semana?', 'options' => ['5', '6', '7', '8'], 'correct' => 2],
            ['prompt' => '¿Cuál es el idioma con más hablantes nativos en el mundo?', 'options' => ['Inglés', 'Español', 'Chino mandarín', 'Hindi'], 'correct' => 2],
            ['prompt' => '¿Qué fruta es amarilla y curva?', 'options' => ['Plátano', 'Manzana', 'Sandía', 'Fresa'], 'correct' => 0],
            ['prompt' => '¿Cuántos colores tiene tradicionalmente el arcoíris?', 'options' => ['5', '6', '7', '8'], 'correct' => 2],
            ['prompt' => '¿Qué instrumento tiene teclas blancas y negras?', 'options' => ['Guitarra', 'Piano', 'Flauta', 'Tambor'], 'correct' => 1],
            ['prompt' => '¿Cuál es el animal terrestre más grande?', 'options' => ['Elefante africano', 'Jirafa', 'Rinoceronte', 'Hipopótamo'], 'correct' => 0],
            ['prompt' => '¿En qué continente está Egipto?', 'options' => ['Asia', 'Europa', 'África', 'Oceanía'], 'correct' => 2],
            ['prompt' => '¿Cuántos minutos hay en una hora?', 'options' => ['30', '45', '60', '90'], 'correct' => 2],
            ['prompt' => '¿Qué gas necesitamos las personas para respirar?', 'options' => ['Oxígeno', 'Helio', 'Hidrógeno', 'Cloro'], 'correct' => 0],
            ['prompt' => '¿Cuál de estos animales pone huevos?', 'options' => ['Ballena', 'Murciélago', 'Gallina', 'Delfín'], 'correct' => 2],
            ['prompt' => '¿Cuál es la capital de España?', 'options' => ['Barcelona', 'Sevilla', 'Madrid', 'Valencia'], 'correct' => 2],
            ['prompt' => '¿Cuántos lados tiene un hexágono?', 'options' => ['5', '6', '7', '8'], 'correct' => 1],
            ['prompt' => '¿Qué estación del año viene después del invierno?', 'options' => ['Verano', 'Otoño', 'Primavera', 'Invierno otra vez'], 'correct' => 2],
            ['prompt' => '¿Cuál es el metal precioso de color amarillo brillante?', 'options' => ['Plata', 'Oro', 'Cobre', 'Hierro'], 'correct' => 1],
            ['prompt' => '¿Qué animal marino tiene ocho tentáculos?', 'options' => ['Medusa', 'Pulpo', 'Tiburón', 'Estrella de mar'], 'correct' => 1],
            ['prompt' => '¿Cuántos jugadores de un equipo de fútbol están en el campo?', 'options' => ['9', '10', '11', '12'], 'correct' => 2],
            ['prompt' => '¿Cuál es la moneda de México?', 'options' => ['Peso mexicano', 'Dólar', 'Euro', 'Sol'], 'correct' => 0],
            ['prompt' => '¿Qué parte de la planta absorbe el agua del suelo?', 'options' => ['La hoja', 'La flor', 'La raíz', 'El fruto'], 'correct' => 2],
            ['prompt' => '¿Cuál es el desierto cálido más grande del mundo?', 'options' => ['Sahara', 'Atacama', 'Gobi', 'Sonora'], 'correct' => 0],
            ['prompt' => '¿Cuántos corazones tiene un pulpo?', 'options' => ['1', '2', '3', '4'], 'correct' => 2],
            ['prompt' => '¿Qué significa «WWW» en una dirección web?', 'options' => ['World Wide Web', 'Web World Wide', 'Wide World Web', 'World Web Wide'], 'correct' => 0],
            ['prompt' => '¿Cuál es el río más largo de América del Sur?', 'options' => ['Amazonas', 'Paraná', 'Orinoco', 'Magdalena'], 'correct' => 0],
            ['prompt' => '¿Qué vitamina obtenemos principalmente al tomar sol?', 'options' => ['Vitamina A', 'Vitamina C', 'Vitamina D', 'Vitamina K'], 'correct' => 2],
            ['prompt' => '¿Cuál de estos animales es un mamífero?', 'options' => ['Pingüino', 'Delfín', 'Tiburón', 'Tortuga'], 'correct' => 1],
            ['prompt' => '¿Cuántas caras tiene un cubo?', 'options' => ['4', '5', '6', '8'], 'correct' => 2],
            ['prompt' => '¿Cuál es el país más grande del mundo por superficie?', 'options' => ['Canadá', 'China', 'Estados Unidos', 'Rusia'], 'correct' => 3],
            ['prompt' => '¿Qué instrumento mide la temperatura?', 'options' => ['Barómetro', 'Termómetro', 'Brújula', 'Cronómetro'], 'correct' => 1],
            ['prompt' => '¿Qué fruta lleva el mismo nombre que un color?', 'options' => ['Naranja', 'Pera', 'Kiwi', 'Melón'], 'correct' => 0],
            ['prompt' => '¿En qué mes se celebra la Navidad en la mayoría de los países?', 'options' => ['Noviembre', 'Diciembre', 'Enero', 'Octubre'], 'correct' => 1],
            ['prompt' => '¿Qué número romano representa el 50?', 'options' => ['X', 'L', 'C', 'D'], 'correct' => 1],
            ['prompt' => '¿Cuál es el ingrediente principal del guacamole?', 'options' => ['Tomate', 'Aguacate', 'Pepino', 'Pimiento'], 'correct' => 1],
            ['prompt' => '¿Qué deporte se juega con un volante y una raqueta?', 'options' => ['Bádminton', 'Fútbol', 'Baloncesto', 'Ciclismo'], 'correct' => 0],
            ['prompt' => '¿Qué planeta es conocido como el «planeta rojo»?', 'options' => ['Venus', 'Marte', 'Júpiter', 'Saturno'], 'correct' => 1],
            ['prompt' => '¿Cómo se llaman los animales que solo comen plantas?', 'options' => ['Carnívoros', 'Herbívoros', 'Omnívoros', 'Insectívoros'], 'correct' => 1],
            ['prompt' => '¿Cuál es la capital de Costa Rica?', 'options' => ['San José', 'Alajuela', 'Cartago', 'Heredia'], 'correct' => 0],
            ['prompt' => '¿Cuántos segundos hay en dos minutos?', 'options' => ['90', '100', '120', '140'], 'correct' => 2],
        ];
    }
}
