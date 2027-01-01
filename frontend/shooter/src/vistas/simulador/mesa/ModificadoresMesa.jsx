import React, {useId, useState} from 'react';
import DescripcionGlosario from '../../../compartido/glosario/DescripcionGlosario';

const atributos = {
    base: ['dano', 'Daño base'], final: ['dano', 'Daño final'], recibido: ['defensa', 'Daño recibido'],
    resistencia: ['defensa', 'Resistencia'], mitigacion: ['defensa', 'Mitigación'], precision: ['mira', 'Precisión'],
    penetracion: ['mira', 'Penetración'], capacidad: ['carga', 'Capacidad'], costo: ['carga', 'Costo por disparo'], disparos: ['carga', 'Disparos'],
};
const iconos = {
    dano: 'm10 2 1.8 6.2L18 10l-6.2 1.8L10 18l-1.8-6.2L2 10l6.2-1.8Z',
    defensa: 'm10 2 6 3v5c0 3-2.5 6-6 8-3.5-2-6-5-6-8V5Z',
    mira: 'M10 2v4m0 8v4M2 10h4m8 0h4M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
    carga: 'M3 14V8l2-4 2 4v6m1 0V8l2-4 2 4v6m1 0V8l2-4 2 4v6M3 16h14',
};
const operaciones = {multiplicar: '×', sumar: '+', restar: '−', fijar: '='};
const duraciones = {
    mano: 'Resto de la mano', combate: 'Resto de la mano', permanente: 'Resto de la mano', turno: 'Este turno',
    siguiente_ataque: 'Próximo ataque', siguiente_carta: 'Próxima carta', siguiente_turno: 'Próximo turno',
    proximo_uso: 'Próximo uso', ataque: 'Este ataque', jugada: 'Esta jugada',
};
const momentosBuff = {
    ANTES_DE_ATACAR: 'Al atacar', ANTES_DE_RECIBIR_DAÑO: 'Al recibir daño',
    AL_INICIAR_TURNO: 'Al iniciar el turno', AL_FINALIZAR_TURNO: 'Al cerrar el turno',
    AL_INICIAR_MANO: 'Al iniciar la mano', AL_FINALIZAR_MANO: 'Al cerrar la mano',
};

function atributoBuff(mod) {
    return mod.atributo ?? mod.atributo_pendiente ?? (mod.accion === 'AFECTAR_DISPAROS' ? 'disparos' : undefined);
}

function IconoModificador({grupo, estado, abierto, abrir, cerrar}) {
    const mod = grupo[0];
    const descripcionId = useId();
    const tipo = atributoBuff(mod);
    const [icono, atributo] = atributos[tipo] ?? ['dano', tipo];
    const momento = momentosBuff[mod.disparador] ?? mod.disparador?.replaceAll('_', ' ').toLowerCase();
    const duracion = duraciones[mod.duracion] ?? mod.duracion?.replaceAll('_', ' ');
    const proximo = mod.duracion?.startsWith('siguiente_') || mod.duracion === 'proximo_uso';
    const vigencia = mod.estado === 'pendiente' ? ['Pendiente', proximo ? duracion : momento].filter(Boolean).join(' · ')
        : mod.estado === 'activo' ? ['Activo', duracion === 'Resto de la mano' ? 'resto de la mano' : duracion].filter(Boolean).join(' · ') : duracion;
    const arma = mod.arma === estado.arma_id ? estado.arma_nombre : mod.arma;
    const carta = estado.mano.find(c => c.instancia === mod.carta)?.nombre ?? mod.carta;
    const clase = mod.tipo_buff === 'temporal' ? 'Temporal' : mod.tipo_buff ? 'Stackeable' : null;
    const mostrarClase = clase && !mod.descripcion?.toLowerCase().includes(clase.toLowerCase());
    const detalles = grupo.flatMap(efecto => {
        const tipoEfecto = atributoBuff(efecto);
        const etiqueta = atributos[tipoEfecto]?.[1] ?? tipoEfecto;
        const valor = efecto.valor == null ? null : [operaciones[efecto.operacion], efecto.valor].filter(v => v != null).join(' ');
        return etiqueta ? [[etiqueta, valor]] : [];
    });
    if (arma) detalles.push(['Arma', arma]);
    if (carta) detalles.push(['Carta', carta]);

    return <li onMouseEnter={abrir} onMouseLeave={cerrar}>
        <button type="button" className="btn btn-secondary mesa-buff" aria-label={[mod.nombre, atributo, vigencia].filter(Boolean).join(' · ')}
            aria-describedby={descripcionId} onFocus={abrir} onBlur={cerrar}
            onClick={abrir} onKeyDown={evento => {
                if (evento.key === 'Escape') cerrar();
            }}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"><path d={iconos[icono]}/></svg>
        </button>
        <div className="mesa-buff-info" id={descripcionId} role="tooltip" hidden={!abierto}>
            <div className="mesa-buff-cabecera d-flex flex-wrap align-items-baseline justify-content-between gap-2">
                <strong>{mod.nombre}</strong>
                {mostrarClase && <span>{clase}</span>}
            </div>
            {vigencia && <p className="mesa-buff-vigencia">{vigencia}</p>}
            {mod.descripcion && <DescripcionGlosario texto={mod.descripcion} enBoton/>}
            {detalles.length > 0 && <ul className="mesa-buff-detalles list-unstyled d-grid gap-1 m-0 pt-2 border-top">
                {detalles.map(([etiqueta, valor], indice) => <li key={indice}>
                    <span>{etiqueta}</span>{valor !== null && <strong>{valor}</strong>}
                </li>)}
            </ul>}
        </div>
    </li>;
}

export default function Modificadores({estado}) {
    const [abierto, setAbierto] = useState(null);
    const activos = estado.buffs ?? estado.modificadores ?? [];
    if (!activos.length) return null;
    const grupos = new Map();
    for (const [indice, mod] of activos.entries()) {
        const clave = mod.grupo == null ? `buff-${indice}`
            : `${mod.grupo}-${mod.estado}-${mod.disparador}-${mod.duracion}-${mod.arma}-${mod.carta}`;
        if (!grupos.has(clave)) grupos.set(clave, []);
        grupos.get(clave).push(mod);
    }

    return <div className="mesa-buffs d-flex flex-wrap align-items-center gap-2">
        <span>Buffos</span>
        <ul className="list-unstyled d-flex flex-wrap gap-1 m-0" aria-label="Buffos pendientes y activos">{[...grupos].map(([clave, grupo]) => {
            return <IconoModificador key={clave} grupo={grupo} estado={estado} abierto={abierto === clave}
                abrir={() => setAbierto(clave)} cerrar={() => setAbierto(actual => actual === clave ? null : actual)}/>;
        })}</ul>
    </div>;
}
