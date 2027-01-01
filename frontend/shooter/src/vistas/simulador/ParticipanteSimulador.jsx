import React from 'react';
import {Boton} from '../../compartido/ui/Panel';
import {atributos, capacidadItems, espaciosExtra} from './simuladorPreparacion';

function Perfil({lado, seleccionado, perfiles, ejemplo, acciones}) {
    return <div className="sim-perfil d-flex flex-wrap align-items-end gap-2">
        <label>Perfil guardado<select id={`${lado}-perfil`} className="form-select" value={seleccionado}
            onChange={event => acciones?.seleccionarPerfil(lado, event.target.value)} disabled={ejemplo || !perfiles.length}>
            <option value="">{ejemplo ? 'Ejemplo aislado' : 'Elegí un perfil'}</option>
            {!ejemplo && perfiles.map(perfil => <option key={perfil.id} value={perfil.id}>{perfil.nombre} · {perfil.tipo}</option>)}
        </select></label>
        <Boton id={`${lado}-cargar-perfil`} disabled={!seleccionado} onClick={() => acciones?.cargarPerfil(lado)}>Cargar perfil</Boton>
    </div>;
}

function Atributos({lado, valores, acciones}) {
    return <div className="sim-fields">
        {atributos.map(([id, titulo, , min, max, step]) => <label key={id}>{titulo}
            <input className="form-control" id={`${lado}-${id}`} type="number"
                value={valores[id]} onChange={event => acciones?.cambiarAtributo(lado, id, event.target.value)}
                min={min} max={max} step={step} required/>
        </label>)}
    </div>;
}

function Equipamiento({lado, datos, catalogos, acciones}) {
    const cantidad = datos.items.length;
    const capacidad = capacidadItems(catalogos.items, datos.items);
    const exceso = cantidad > capacidad;
    return <>
        <h3>Pasivas</h3>
        <div id={`${lado}-passives`} className="sim-passives d-flex flex-wrap gap-3">
            {catalogos.pasivas.map(pasiva => <label key={pasiva.id}>
                <input type="checkbox" className="form-check-input" value={pasiva.id} checked={datos.pasivas.includes(pasiva.id)}
                    onChange={event => acciones?.cambiarEquipamiento(lado, 'pasivas', pasiva.id, event.target.checked)}/>
                {pasiva.nombre}
            </label>)}
            {!catalogos.pasivas.length && <span className="sim-hint">Sin pasivas en este catálogo.</span>}
        </div>
        <h3 id={`${lado}-espacios`} aria-live="polite">Ítems equipados · {cantidad}/{capacidad}{exceso && ' · Quitá ítems para continuar'}</h3>
        <div id={`${lado}-items`} className="sim-passives d-flex flex-wrap gap-3">
            {catalogos.items.map(item => {
                const marcado = datos.items.includes(item.id);
                return <label key={item.id} title={item.descripcion || ''}>
                    <input type="checkbox" className="form-check-input" value={item.id} checked={marcado}
                        disabled={!marcado && cantidad >= capacidad && !Number(espaciosExtra(item))}
                        ref={input => input?.setCustomValidity(marcado && exceso ? 'Excediste los espacios de ítems.' : '')}
                        onChange={event => acciones?.cambiarEquipamiento(lado, 'items', item.id, event.target.checked)}/>
                    {item.idacciones?.length ? item.nombre : `${item.nombre} · Por definir`}
                </label>;
            })}
            {!catalogos.items.length && <span className="sim-hint">Sin ítems en este catálogo.</span>}
        </div>
    </>;
}

function ManoPreparada({lado, mano, acciones}) {
    const jugador = lado === 'jugador';
    return <ol className="sim-hand list-unstyled p-0 my-3"
        aria-label={jugador ? 'Orden de jugadas del jugador' : 'Cartas disponibles del rival'}>
        {mano.length ? mano.map((nombre, indice) =>
            <li key={indice} className="d-flex align-items-center gap-2 py-2 border-bottom">
                <span className="sim-hand-label">{indice + 1}. {nombre}</span>
                {jugador && <>
                    <Boton className="btn-sm" disabled={indice === 0} aria-label={`Subir ${nombre}`}
                        onClick={() => acciones?.moverCarta(lado, indice, -1)}>Subir</Boton>
                    <Boton className="btn-sm" disabled={indice === mano.length - 1} aria-label={`Bajar ${nombre}`}
                        onClick={() => acciones?.moverCarta(lado, indice, 1)}>Bajar</Boton>
                </>}
                <Boton className="btn-sm" aria-label={`Quitar ${nombre} de ${jugador ? 'la mano del jugador' : 'la mano rival'}`}
                    onClick={() => acciones?.quitarCarta(lado, indice)}>Quitar</Boton>
            </li>
        ) : <li className="sim-hint">Todavía no agregaste cartas.</li>}
    </ol>;
}

export default function ParticipanteSimulador({lado, datos, catalogos, perfiles, ejemplo, acciones}) {
    const jugador = lado === 'jugador';
    const perfil = <Perfil lado={lado} seleccionado={datos.perfil} perfiles={perfiles} ejemplo={ejemplo} acciones={acciones}/>;
    const atributos = <Atributos lado={lado} valores={datos.valores} acciones={acciones}/>;
    const equipamiento = <Equipamiento lado={lado} datos={datos} catalogos={catalogos} acciones={acciones}/>;
    const mano = datos.mano.map(id => id === null ? 'Pasar turno' : catalogos.cartas.find(carta => carta.id === id)?.nombre || id);
    return <fieldset className="sim-participant card p-3 p-md-4">
        <legend>{jugador ? 'Vos' : 'Jugador 2'}</legend>
        {!jugador && perfil}
        <p id={`${lado}-estado-mazo`} className="sim-hint">
            {datos.mazo && `Mazo del perfil para combate completo · ${datos.mazo.length} cartas`}
        </p>
        {!jugador && atributos}
        <div className="sim-add-card d-flex flex-wrap align-items-end gap-2">
            <label>Agregar carta a la mano<select id={`${lado}-card`} className="form-select" value={datos.carta}
                onChange={event => acciones?.seleccionarCarta(lado, event.target.value)}>
                {!catalogos.cartas.length && <option value="">No hay cartas guardadas</option>}
                {catalogos.cartas.map(carta => <option key={carta.id} value={carta.id}>
                    {`${carta.nombre} · ${carta.categoria}${carta.grupo_arma ? ` · ${carta.grupo_arma}` : ''}`}
                </option>)}
            </select></label>
            <Boton id={`${lado}-add`} disabled={!datos.carta} onClick={() => acciones?.agregarCarta(lado)}>Agregar carta</Boton>
            {jugador && <Boton onClick={() => acciones?.agregarPase()}>Agregar pase</Boton>}
        </div>
        <ManoPreparada lado={lado} mano={mano} acciones={acciones}/>
        <p className="sim-hint">{jugador
            ? 'Ordená las jugadas antes de simular. Si una carta no cumple sus requisitos, el motor determina las jugadas válidas.'
            : 'El rival sortea una carta válida en cada turno; cuando no tiene jugadas válidas, pasa.'}</p>
        {jugador ? <details className="sim-ajustes-jugador">
            <summary>Configuración opcional</summary>
            {perfil}{atributos}{equipamiento}
        </details> : equipamiento}
    </fieldset>;
}
