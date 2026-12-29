// Preparación de una mano de prueba con las definiciones guardadas, sin calcular reglas de combate.
export async function cargarPaginas(path, request) {
    const resultado = [], vistos = new Set();
    for (let skip = 0; skip < 10000; skip += 100) {
        const pagina = await request(`${path}?skip=${skip}&limit=100`);
        if (!Array.isArray(pagina)) throw Error('El catálogo no devolvió una lista de registros. Volvé a cargarlo.');
        for (const registro of pagina) {
            if (!registro || typeof registro.id !== 'string' || vistos.has(registro.id)) throw Error('El catálogo repitió registros o devolvió datos inválidos. La carga se detuvo; podés volver a intentar.');
            vistos.add(registro.id);resultado.push(registro);
        }
        if (pagina.length < 100) return resultado;
    }
    throw Error('El catálogo excede el límite de carga. La carga se detuvo sin cambiar tus manos.');
}
function seleccionInicial(cartas, arma) {
    const grupo = arma.nombre.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const disponibles = cartas.filter(c=>!c.grupo_arma || c.grupo_arma.toLowerCase()===grupo);
    const candidatas = disponibles.length ? disponibles : cartas;
    const acciones = (c,tipo)=>c.acciones?.some(a=>a.accion_id===tipo);
    const ataques = candidatas.filter(c=>c.categoria==='ofensiva' && acciones(c,'AFECTAR_DISPAROS')).slice(0,3);
    const defensa = candidatas.find(c=>c.acciones?.length===1 && c.acciones[0].accion_id==='AFECTAR_DANO' && c.acciones[0].parametros?.tipo==='recibido');
    const recarga = candidatas.find(c=>c.acciones?.length===1 && c.acciones[0].accion_id==='AFECTAR_MUNICION' && c.acciones[0].parametros?.atributo==='municion');
    const sencillas = candidatas.filter(c=>c.acciones?.every(a=>a.accion_id!=='ALTERAR_CARTA' && a.disparador!=='AL_INICIAR_MANO'));
    return [...new Set([...ataques,...(defensa?[defensa]:[]),...(recarga?[recarga]:[]),...sencillas])].slice(0,5).map(c=>c.id);
}
export function prepararCatalogo(catalogos, anterior = null) {
    const {cartas,armas,pasivas=[]}=catalogos;
    if (!armas.length || !cartas.length) return null;
    const ids = new Set(cartas.map(c=>c.id));
    const inicial = armas.find(a=>a.nombre.toLowerCase()==='rifle') || armas[0];
    const config={};
    for(const lado of ['jugador','enemigo']) {
        const previo=anterior?.[lado];
        const arma=armas.find(a=>a.id===previo?.arma_id)||inicial;
        const conservadas=(lado==='jugador' && anterior?.decisiones ? anterior.decisiones : previo?.cartas || []).filter(id=>id===null || ids.has(id));
        const mano=conservadas.some(Boolean)?conservadas:seleccionInicial(cartas,arma);
        const mismaArma=previo?.arma_id===arma.id;
        config[lado]={...previo,arma_id:previo?.arma_id === null ? null : arma.id,cartas:mano.filter(Boolean),
            vida:previo?.vida??100,vida_maxima:previo?.vida_maxima??100,
            municion:mismaArma || previo?.arma_id === null ? previo.municion : arma.balas_base,
            precision:previo?.precision??1,penetracion:previo?.penetracion??0,resistencia:previo?.resistencia??0,
            pasivas:(previo?.pasivas||[]).filter(id=>pasivas.some(p=>p.id===id))};
        if(lado==='jugador')config.decisiones=mano;
    }
    return config;
}
