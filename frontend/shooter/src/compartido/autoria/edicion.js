export function reemplazarEn(lista, indice, elemento) {
    return lista.map((actual, posicion) => posicion === indice ? elemento : actual);
}

export function moverEn(lista, desde, hasta) {
    const copia = [...lista];
    [copia[desde], copia[hasta]] = [copia[hasta], copia[desde]];
    return copia;
}

export function quitarEn(lista, indice) {
    return lista.filter((_, posicion) => posicion !== indice);
}

export function omitirReferencias(lista, ids) {
    const vigentes = lista.filter(id => ids.has(id));
    return {vigentes, omitidas: lista.length - vigentes.length};
}

export function evitarEnvioConEnter(evento) {
    if (evento.key === 'Enter') evento.preventDefault();
}

export const minimoMazo = 10;
export const limiteMazo = 80;
