export function crearHistorial(modo) {
    return {
        formato: 'shooter-historial',
        version: 1,
        partida: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        modo,
        iniciada_en: new Date().toISOString(),
        operaciones: [],
        ultima_solicitud_resuelta: null,
        ultimo_resultado: null,
    };
}

export async function registrarOperacion(historial, operacion, ruta, solicitud, ejecutar) {
    const entrada = {operacion, ruta, fecha: new Date().toISOString()};
    historial.operaciones.push(entrada);
    try {
        const resultado = await ejecutar();
        Object.assign(entrada, {
            resultado: resultado.resultado,
            mano: resultado.numero_mano,
            turnos: resultado.turnos_resueltos ?? resultado.turnos,
            ofertas: resultado.ofertas,
            oferta_items: resultado.oferta_items,
        });
        // El servidor devuelve el recorrido acumulado. Guardar solo la versión más reciente.
        historial.ultima_solicitud_resuelta = solicitud;
        historial.ultimo_resultado = resultado;
        return resultado;
    } catch (error) {
        entrada.error = error.message;
        entrada.solicitud = solicitud;
        throw error;
    }
}

export function descargarHistorial(historial) {
    const contenido = {...historial, exportado_en: new Date().toISOString()};
    const archivo = new Blob([JSON.stringify(contenido, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `shooter-${historial.modo}-${historial.partida}.json`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
