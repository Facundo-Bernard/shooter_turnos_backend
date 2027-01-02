import {CampoSelector} from '../../compartido/autoria/CamposShooter';
import React from 'react';
import CampoCatalogo from '../../compartido/ui/CampoCatalogo';
import {Boton, Casilla, ControlesOrden, Panel} from '../../compartido/ui/Panel';
import {atributos, capacidadItems, espaciosExtra} from './simuladorPreparacion';

function Perfil({lado, seleccionado, perfiles, ejemplo, onSeleccionar, onCargar}) {
    return <div className="sim-perfil d-flex flex-wrap align-items-end gap-2">
        <CampoSelector titulo="Perfil guardado" claseCampo="" id={`${lado}-perfil`} value={seleccionado}
            opciones={[['', ejemplo ? 'Ejemplo aislado' : 'Elegí un perfil'],
                ...(!ejemplo ? perfiles.map(p => [p.id, `${p.nombre} · ${p.tipo}`]) : [])]}
            disabled={ejemplo || !perfiles.length} onChange={onSeleccionar}/>
        <Boton id={`${lado}-cargar-perfil`} disabled={!seleccionado} onClick={onCargar}>Cargar perfil</Boton>
    </div>;
}

function Atributos({lado, valores, onCambiar}) {
    return <div className="sim-fields">
        {atributos.map(([id, titulo, , min, max, step]) => <CampoCatalogo key={id} titulo={titulo}
            id={`${lado}-${id}`} type="number" value={valores[id]} min={min} max={max} step={step} required
            onChange={event => onCambiar(id, event.target.value)}/>)}
    </div>;
}

function Equipamiento({lado, items, pasivas, catalogos, onPasiva, onItem}) {
    const cantidad = items.length;
    const capacidad = capacidadItems(catalogos.items, items);
    const exceso = cantidad > capacidad;
    return <>
        <h3>Pasivas</h3>
        <div id={`${lado}-passives`} className="sim-passives d-flex flex-wrap gap-3">
            {catalogos.pasivas.map(pasiva => <Casilla key={pasiva.id} value={pasiva.id} marcada={pasivas.includes(pasiva.id)}
                onCambiar={marcada => onPasiva(pasiva.id, marcada)}>
                {pasiva.nombre}
            </Casilla>)}
            {!catalogos.pasivas.length && <span className="sim-hint">Sin pasivas en este catálogo.</span>}
        </div>
        <h3 id={`${lado}-espacios`} aria-live="polite">Ítems equipados · {cantidad}/{capacidad}{exceso && ' · Quitá ítems para continuar'}</h3>
        <div id={`${lado}-items`} className="sim-passives d-flex flex-wrap gap-3">
            {catalogos.items.map(item => {
                const marcado = items.includes(item.id);
                return <Casilla key={item.id} title={item.descripcion || ''} value={item.id} marcada={marcado}
                    disabled={!marcado && cantidad >= capacidad && !Number(espaciosExtra(item))}
                    ref={input => { input?.setCustomValidity(marcado && exceso ? 'Excediste los espacios de ítems.' : ''); }}
                    onCambiar={marcada => onItem(item.id, marcada)}>
                    {item.idacciones?.length ? item.nombre : `${item.nombre} · Por definir`}
                </Casilla>;
            })}
            {!catalogos.items.length && <span className="sim-hint">Sin ítems en este catálogo.</span>}
        </div>
    </>;
}

function ManoPreparada({jugador, mano, onMover, onQuitar}) {
    return <ol className="sim-hand list-unstyled p-0 my-3"
        aria-label={jugador ? 'Orden de jugadas del jugador' : 'Cartas disponibles del rival'}>
        {mano.length ? mano.map((nombre, indice) =>
            <li key={indice} className="d-flex align-items-center gap-2 py-2 border-bottom">
                <span className="sim-hand-label">{indice + 1}. {nombre}</span>
                <ControlesOrden ordenar={jugador} claseBoton="btn-sm"
                    etiquetas={{subir: `Subir ${nombre}`, bajar: `Bajar ${nombre}`,
                        quitar: `Quitar ${nombre} de ${jugador ? 'la mano del jugador' : 'la mano rival'}`}}
                    subir={indice > 0 ? () => onMover(indice, -1) : undefined}
                    bajar={indice < mano.length - 1 ? () => onMover(indice, 1) : undefined}
                    quitar={() => onQuitar(indice)}/>
            </li>
        ) : <li className="sim-hint">Todavía no agregaste cartas.</li>}
    </ol>;
}

export default function ParticipanteSimulador({lado, datos, catalogos, perfiles, ejemplo, acciones}) {
    const jugador = lado === 'jugador';
    const perfil = <Perfil lado={lado} seleccionado={datos.perfil} perfiles={perfiles} ejemplo={ejemplo}
        onSeleccionar={id => acciones?.seleccionarPerfil(lado, id)} onCargar={() => acciones?.cargarPerfil(lado)}/>;
    const atributos = <Atributos lado={lado} valores={datos.valores}
        onCambiar={(campo, valor) => acciones?.cambiarAtributo(lado, campo, valor)}/>;
    const equipamiento = <Equipamiento lado={lado} items={datos.items} pasivas={datos.pasivas} catalogos={catalogos}
        onPasiva={(id, marcada) => acciones?.cambiarEquipamiento(lado, 'pasivas', id, marcada)}
        onItem={(id, marcada) => acciones?.cambiarEquipamiento(lado, 'items', id, marcada)}/>;
    const mano = datos.mano.map(id => id === null ? 'Pasar turno' : catalogos.cartas.find(carta => carta.id === id)?.nombre || id);
    return <Panel as="fieldset" className="sim-participant p-md-4">
        <legend>{jugador ? 'Vos' : 'Jugador 2'}</legend>
        {!jugador && perfil}
        <p id={`${lado}-estado-mazo`} className="sim-hint">
            {datos.mazo && `Mazo del perfil para combate completo · ${datos.mazo.length} cartas`}
        </p>
        {!jugador && atributos}
        <div className="sim-add-card d-flex flex-wrap align-items-end gap-2">
            <CampoSelector titulo="Agregar carta a la mano" claseCampo="" id={`${lado}-card`} value={datos.carta}
                opciones={catalogos.cartas.length ? catalogos.cartas.map(({id, nombre, categoria, grupo_arma}) => [
                    id, `${nombre} · ${categoria}${grupo_arma ? ` · ${grupo_arma}` : ''}`,
                ]) : [['', 'No hay cartas guardadas']]} onChange={id => acciones?.seleccionarCarta(lado, id)}/>
            <Boton id={`${lado}-add`} disabled={!datos.carta} onClick={() => acciones?.agregarCarta(lado)}>Agregar carta</Boton>
            {jugador && <Boton onClick={() => acciones?.agregarPase()}>Agregar pase</Boton>}
        </div>
        <ManoPreparada jugador={jugador} mano={mano}
            onMover={(indice, delta) => acciones?.moverCarta(lado, indice, delta)}
            onQuitar={indice => acciones?.quitarCarta(lado, indice)}/>
        <p className="sim-hint">{jugador
            ? 'Ordená las jugadas antes de simular. Si una carta no cumple sus requisitos, el motor determina las jugadas válidas.'
            : 'El rival sortea una carta válida en cada turno; cuando no tiene jugadas válidas, pasa.'}</p>
        {jugador ? <details className="sim-ajustes-jugador">
            <summary>Configuración opcional</summary>
            {perfil}{atributos}{equipamiento}
        </details> : equipamiento}
    </Panel>;
}
