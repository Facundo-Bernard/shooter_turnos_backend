// Los identificadores son estables. El texto y el color viven en esta colección.
const numero = String.raw`\d+(?:[,.]\d+)?`;
const disparos = String.raw`(?:dispara(?:n|r)?\s+${numero}\s+ve(?:z|ces))`;
const entradas = [
    ['disparos-menos', 'Disparar N veces menos', '#ff9f96',
        'Resta disparos solicitados hasta un mínimo de cero. La capacidad del cargador se conserva.',
        String.raw`${disparos}\s+menos`, false],
    ['disparos-mas', 'Disparar N veces más', '#a6eea4',
        'Agrega disparos a la ráfaga. Los disparos normales siguen sujetos a la munición disponible.',
        String.raw`${disparos}\s+más`, false],
    ['gratuito', 'Disparos gratuitos', '#9af2de',
        'Estos disparos tienen costo cero. Salen aunque el cargador esté vacío o se agote durante el ataque.',
        String.raw`${disparos}\s+gratis|(?:${numero}\s+)?disparos?\s+gratuitos?|gratuit[oa]s?|gratis`, true],
    ['disparos', 'Disparar N veces', '#ffcf85',
        'Cantidad solicitada antes de aplicar modificadores y comprobar la munición.',
        disparos, false],
    ['stackeable', 'Stackeable', '#dcc0ff',
        'Cada copia compatible se acumula. El efecto puede esperar su disparador o permanecer activo durante la ventana indicada.',
        'stackeables?', true],
    ['temporal', 'Temporal', '#ffaec9',
        'Solo vale en el turno indicado. Si se reaplica la misma acción temporal, reemplaza su instancia anterior.',
        'temporal(?:es)?', true],
    ['multiplicar', 'Multiplicar', '#f5ba88',
        'Multiplica la cantidad indicada. Los multiplicadores compatibles se encadenan.',
        String.raw`dispara(?:n|r)?\s+el doble de veces|multiplica(?:n|r)?(?:\s+por\s+${numero})?|duplica(?:n|r)?|el doble`, true],
    ['sumar', 'Sumar', '#c4ed93',
        'Agrega la cantidad indicada a la variable que se está calculando.',
        String.raw`suma(?:n|r)?(?:\s+${numero})?|añade(?:n|r)?(?:\s+${numero})?`, false],
    ['restar', 'Restar', '#ffac83',
        'Quita la cantidad indicada a la variable que se está calculando.',
        String.raw`resta(?:n|r)?(?:\s+${numero})?|reduce(?:n|r)?\s+en\s+${numero}`, false],
    ['fijar', 'Fijar', '#eea6ff',
        'Reemplaza el valor por el indicado. Se aplica antes de los multiplicadores, las sumas y las restas.',
        String.raw`fija(?:n|r)?(?:\s+en\s+${numero}\s*%?)?`, false],
    ['precision', 'Precisión por disparo', '#a9e7ff',
        'Probabilidad de acertar en cada disparo. La tirada es individual y un fallo consume su costo normal.',
        String.raw`${numero}\s*%\s+de probabilidad de acierto(?:\s+por disparo)?|precisión(?:\s+por disparo)?`, false],
    ['turno-siguiente', 'Turno siguiente', '#ffd9a3',
        'Turno inmediatamente posterior dentro de la misma mano. El efecto vence al cerrarlo.',
        'turno siguiente|siguiente turno', false],
    ['este-turno', 'Este turno', '#ead692',
        'Turno de la jugada que aplica el efecto. Termina cuando se cierra ese turno.',
        'este turno', false],
    ['proximo-ataque', 'Próximo ataque', '#b2bfff',
        'Primera ráfaga propia con al menos un disparo real. Una ráfaga vacía conserva el efecto pendiente.',
        'próximo ataque(?: propio)?|primer ataque propio|ese ataque', false],
    ['mano', 'Resto de la mano', '#dfb5ef',
        'Desde la activación hasta el cierre de la mano. Al cerrar vencen también los buffs pendientes.',
        'resto de la mano|durante la mano', true],
    ['carta-rival', 'Carta rival revelada', '#ffb7b1',
        'Carta que el rival comprometió y reveló en el turno indicado. Pasar no revela una carta ofensiva.',
        'carta rival revelada|rival revela una carta ofensiva|rival revela una ofensiva', false],
    ['dano-base', 'Daño base', '#ffc6a7',
        'Valor de referencia del arma o del ataque. Se puede modificar antes de calcular el daño de cada impacto.',
        'daño base', false],
    ['dano-impacto', 'Daño final por impacto', '#ffd4de',
        'Daño de cada bala que acierta, con los modificadores del atacante y antes de la defensa del blanco.',
        'daño final(?: por impacto)?|daño por impacto|por impacto', false],
    ['dano-causado', 'Daño causado', '#ffdeb8',
        'Daño calculado después de aplicar la defensa. El historial muestra por separado la variación de vida.',
        'daño causado', false],
    ['bloqueo', 'Bloquear', '#91d9ff',
        'Anula el daño indicado dentro de la ventana de la carta.',
        'bloquea(?:r|n|s)?|bloqueos?', true],
    ['mitigacion', 'Mitigar', '#a5cfff',
        'Reduce el daño especificado. La carta indica si cambia el daño base, final o recibido.',
        String.raw`mitiga(?:r|n)?|mitigación|reduce(?:n|r)?\s+a la mitad`, false],
    ['recargar', 'Llenar el cargador', '#90f1b8',
        'Repone la munición del arma indicada hasta la capacidad efectiva de su cargador.',
        String.raw`llena(?:r|n)?\s+(?:el cargador|la munición)|recarga(?:r|n)?`, true],
    ['capacidad', 'Capacidad del cargador', '#c9f2a5',
        'Máximo efectivo de balas que admite el cargador. Aumentar la capacidad agrega espacio, sin cargar balas.',
        String.raw`capacidad(?:\s+(?:del cargador|de todos tus cargadores|efectiva))?`, false],
    ['municion', 'Munición', '#bbe6c1',
        'Balas disponibles en el cargador. Los disparos que tienen costo consumen munición.',
        'munición|balas disponibles', false],
    ['equipo', 'Equipamiento automático', '#cbbdff',
        'Al revelar, el tipo de arma de la carta determina qué arma se equipa para la jugada.',
        '(?:equipamiento|equipo|cambio) automático', false],
    ['arma-equipada', 'Arma equipada', '#b9d4ff',
        'Arma activa del combatiente en el momento en que se resuelve la acción.',
        'arma equipada|arma activa', false],
    ['orden', 'Orden de acciones', '#e2dfa6',
        'Cada línea es una acción. Se resuelven de arriba hacia abajo en el momento indicado por la carta.',
        'orden de acciones', false],
];


export const glosario = Object.fromEntries(entradas.map(([id, etiqueta, color, significado, _patron, mostrar]) =>
    [id, {etiqueta, color, significado, mostrar}]));

const identificadores = entradas.map(([id]) => id);
const coincidencia = new RegExp(
    String.raw`(?<![\p{L}\p{N}_])(?:${entradas.map(([, , , , patron]) => `(${patron})`).join('|')})(?![\p{L}\p{N}_])`, 'giu',
);
const codigo = /\[\[([a-z][a-z0-9-]*)(?:\|([^\[\]\r\n]+))?\]\]/g;

export function codificarGlosario(texto) {
    return texto.split(/(\[\[[\s\S]*?\]\])/).map((parte, indice) => {
        if (indice % 2) return parte;
        return parte.replaceAll(coincidencia, (frase, ...grupos) => {
            const id = identificadores[grupos.slice(0, identificadores.length).findIndex(grupo => grupo !== undefined)];
            return `[[${id}|${frase}]]`;
        });
    }).join('');
}

export function segmentosGlosario(texto) {
    const codificado = codificarGlosario(texto);
    const trozos = [];
    let inicio = 0;
    for (const match of codificado.matchAll(codigo)) {
        if (!Object.hasOwn(glosario, match[1])) continue;
        if (match.index > inicio) trozos.push({texto: codificado.slice(inicio, match.index)});
        const [, id, frase] = match;
        trozos.push({id, texto: frase ?? glosario[id].etiqueta});
        inicio = match.index + match[0].length;
    }
    if (inicio < codificado.length) trozos.push({texto: codificado.slice(inicio)});
    return trozos;
}

// Los saltos existentes se conservan. Cada oración de la descripción ocupa una línea.
export function formatearDescripcion(texto) {
    return (texto ?? '').replaceAll('\\n', '\n')
        .replace(/([.!?])[^\S\n]+(?=[A-ZÁÉÍÓÚÜÑ¿¡])/gu, '$1\n');
}
