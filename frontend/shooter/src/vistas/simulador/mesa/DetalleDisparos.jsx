import React from 'react';

const numero = new Intl.NumberFormat('es-AR', {maximumFractionDigits: 2});

function Cargador({etiqueta, balas, capacidad}) {
    return <div className="mesa-cargador d-grid gap-1">
        <span>{etiqueta} <strong>{balas}/{capacidad}</strong></span>
        {capacidad > 0 && capacidad <= 20
            ? <div className="mesa-cargador-celdas d-flex flex-wrap" aria-hidden="true">
                {Array.from({length: capacidad}, (_, indice) =>
                    <i key={indice} className={indice < balas ? 'cargada' : ''}/>)}
            </div>
            : capacidad > 0 && <progress aria-label={`Cargador ${etiqueta.toLowerCase()}`} max={capacidad} value={Math.min(balas, capacidad)}/>}
        {balas > capacidad && <small>+{balas - capacidad} sobre la capacidad</small>}
    </div>;
}

const operadores = {fijar: '=', multiplicar: '×', sumar: '+', restar: '−'};

function CalculoDisparos({rafaga}) {
    if (!rafaga.ajustes_disparos?.length) return null;
    return <ol className="mesa-calculo-disparos list-unstyled d-flex flex-wrap gap-2 my-2" aria-label="Cálculo de disparos">
        <li><span>Base de la ráfaga</span><strong>{rafaga.disparos_base}</strong></li>
        {rafaga.ajustes_disparos.map((ajuste, indice) => <li key={indice}>
            <span>{ajuste.nombre} <b>{operadores[ajuste.operacion]}{numero.format(ajuste.valor)}</b></span>
            <strong>{ajuste.antes} → {ajuste.despues}</strong>
        </li>)}
    </ol>;
}

function Rafaga({rafaga, varias}) {
    const total = rafaga.balas.reduce((suma, bala) => suma + bala.dano_neto, 0);
    const impactos = rafaga.balas.filter(bala => bala.impacto).length;

    return <section className="mesa-rafaga border rounded-3 p-3 mb-2" aria-label={`Ráfaga de ${rafaga.arma}`}>
        <div className="mesa-rafaga-titulo d-flex flex-wrap align-items-baseline justify-content-between gap-2">
            <strong>{rafaga.arma}</strong>
            <span>{rafaga.balas.length}/{rafaga.solicitados} {rafaga.solicitados === 1 ? 'disparo' : 'disparos'} · {impactos} {impactos === 1 ? 'impacto' : 'impactos'}</span>
        </div>
        <CalculoDisparos rafaga={rafaga}/>
        <div className="mesa-cargadores">
            <Cargador etiqueta="Antes" balas={rafaga.municion_antes} capacidad={rafaga.capacidad}/>
            <Cargador etiqueta="Después" balas={rafaga.municion_despues} capacidad={rafaga.capacidad}/>
        </div>
        {rafaga.motivo && <p className="mesa-stats">{rafaga.motivo}</p>}
        {!!rafaga.balas.length && <ol className="mesa-balas list-unstyled d-flex flex-wrap gap-2 mt-3 mb-0" aria-label="Daño por disparo">
            {rafaga.balas.map((bala, indice) => <li key={indice} data-impacto={bala.impacto}>
                <span>Bala {indice + 1} · {bala.impacto ? 'Impactó' : 'Falló'}</span>
                <strong>{numero.format(bala.dano_neto)} daño</strong>
                {bala.dano_bruto !== bala.dano_neto && <small>{numero.format(bala.dano_bruto)} antes de mitigar</small>}
                {bala.costo === 0 && <small>No consumió munición</small>}
            </li>)}
        </ol>}
        {varias && <p className="mesa-stats">Daño de la ráfaga {numero.format(total)}</p>}
    </section>;
}

export default function DetalleDisparos({rafagas, dano, inicial, final}) {
    const danoBalas = rafagas.reduce((total, rafaga) =>
        total + rafaga.balas.reduce((suma, bala) => suma + bala.dano_neto, 0), 0);
    const otros = dano - danoBalas;
    return <div className="mesa-debug">
        <div className="mesa-debug-resumen d-flex flex-wrap gap-3 mb-2">
            <div><span>Vida</span><strong>{inicial ? `${numero.format(inicial.vida)} → ` : ''}{numero.format(final.vida)}</strong></div>
            <div><span>Daño causado</span><strong>{numero.format(dano)}</strong></div>
        </div>
        {Math.abs(otros) >= .005 && <p className="mesa-stats">Por disparos {numero.format(danoBalas)} · Otros efectos {numero.format(otros)}</p>}
        {rafagas.map((rafaga, indice) => <Rafaga key={indice} rafaga={rafaga} varias={rafagas.length > 1}/>)}
        {!rafagas.length && final.arma_mostrada !== false &&
            <section className="mesa-rafaga border rounded-3 p-3 mb-2" aria-label="Cargador del arma equipada al cerrar el turno">
                <div className="mesa-rafaga-titulo d-flex flex-wrap align-items-baseline justify-content-between gap-2"><strong>{final.arma_nombre}</strong><span>Sin disparos</span></div>
                <div className="mesa-cargadores">
                    {inicial?.arma_id === final.arma_id && inicial.arma_mostrada !== false &&
                        <Cargador etiqueta="Antes" balas={inicial.municion} capacidad={inicial.capacidad}/>}
                    <Cargador etiqueta="Cierre" balas={final.municion} capacidad={final.capacidad}/>
                </div>
            </section>}
    </div>;
}
