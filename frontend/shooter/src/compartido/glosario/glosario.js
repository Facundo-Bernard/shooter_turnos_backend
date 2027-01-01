import glosario from '../../../../../app/features/shooter/glosario.json' with {type: 'json'};

export {glosario};

const identificadores = Object.keys(glosario);
const coincidencia = new RegExp(
    String.raw`(?<![\p{L}\p{N}_])(?:${Object.values(glosario).map(({patron}) => `(${patron})`).join('|')})(?![\p{L}\p{N}_])`, 'giu',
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
