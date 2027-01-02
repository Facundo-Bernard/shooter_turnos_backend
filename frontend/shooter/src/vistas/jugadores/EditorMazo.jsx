import {CampoSelector} from '../../compartido/autoria/CamposShooter';
import {useState} from 'react';
import {AyudaContextual} from '../../compartido/ui/AyudaContextual';
import {formatearDescripcion, segmentosGlosario} from '../../compartido/glosario/glosario';
import PresetsMazo from './PresetsMazo';
import {Boton, Casilla, ControlesOrden, PanelDesplegable} from '../../compartido/ui/Panel';
import {limiteMazo, minimoMazo, moverEn, quitarEn} from '../../compartido/autoria/edicion';

export function SeleccionCartas({titulo, ayuda, cartas, valor, limite, cambiar}) {
    const [seleccion, setSeleccion] = useState('');
    const nombres = new Map(cartas.map(carta => [carta.id, carta.nombre]));
    return <fieldset className="perfil-campo">
        <legend>{titulo} ({valor.length})</legend>
        {ayuda && <p className="sim-hint">{ayuda}</p>}
        <div className="perfil-agregar d-flex align-items-end gap-2">
            <CampoSelector titulo="Carta" claseCampo="flex-grow-1" value={seleccion} onChange={setSeleccion}
                opciones={[['', 'Elegí una carta'], ...nombres]}/>
            <Boton disabled={!nombres.has(seleccion) || valor.length >= limite}
                onClick={() => cambiar([...valor, seleccion])}>Agregar</Boton>
        </div>
        <ol className="perfil-lista-cartas list-group list-group-flush mb-0">{valor.map((id, i) => <li className="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-2 px-0" key={`${id}-${i}`}>
            <span className="perfil-nombre-carta">{nombres.get(id) || `Carta no disponible (${id})`}</span>
            <ControlesOrden className="perfil-acciones-carta d-flex flex-wrap gap-2"
                etiquetas={{subir: `Subir carta ${i + 1}`, bajar: `Bajar carta ${i + 1}`, quitar: `Quitar carta ${i + 1}`}}
                subir={i > 0 ? () => cambiar(moverEn(valor, i, i - 1)) : undefined}
                bajar={i < valor.length - 1 ? () => cambiar(moverEn(valor, i, i + 1)) : undefined}
                quitar={() => cambiar(quitarEn(valor, i))}/>
        </li>)}</ol>
    </fieldset>;
}

function CartaDelMazo({carta, cantidad, alLimite, cambiar}) {
    const descripcion = segmentosGlosario(formatearDescripcion(carta.descripcion))
        .map(({texto}) => texto).join('').trim() || 'Esta carta no tiene descripción.';
    return <AyudaContextual titulo={carta.nombre} descripcion={descripcion}>
        {({'aria-describedby': id, onClick, ...interaccion}, ayuda) =>
            <li className="perfil-mazo-carta d-flex align-items-center border rounded" {...interaccion}>
                <Casilla marcada={cantidad > 0} disabled={!cantidad && alLimite} aria-describedby={id} onCambiar={cambiar}>
                    <span>{carta.nombre}{cantidad > 1 && <small> · {cantidad} copias</small>}</span>
                </Casilla>
                <Boton aria-label={`Ver descripción de ${carta.nombre}`} aria-describedby={id}
                    className="perfil-mazo-info flex-shrink-0" onClick={onClick}>i</Boton>
                {ayuda}
            </li>}
    </AyudaContextual>;
}

export function EditorMazo({cartas, mazo, cambiar, ocupado}) {
    const cantidades = new Map();
    for (const id of mazo) cantidades.set(id, (cantidades.get(id) ?? 0) + 1);
    const idsCatalogo = new Set(cartas.map(({id}) => id));
    const faltantes = cartas.filter(({id}) => !cantidades.has(id));
    const todosMarcados = cartas.length > 0 && faltantes.length === 0;
    const seleccionParcial = faltantes.length > 0 && faltantes.length < cartas.length;
    const cabenTodas = mazo.length + faltantes.length <= limiteMazo;

    return <fieldset className="perfil-campo perfil-mazo d-flex flex-column gap-3 border-top pt-2">
        <legend>Mazo para combate completo</legend>
        <div className="perfil-mazo-cabecera d-flex flex-wrap align-items-baseline justify-content-between gap-2">
            <p>Marcá las cartas que querés incluir. Elegí al menos 10 o dejá el mazo vacío para sortear del catálogo.</p>
            <span role="status">{mazo.length} / {limiteMazo} cartas</span>
        </div>
        {cartas.length > 0 && <div className="perfil-pasivas d-flex flex-wrap gap-2">
            <Casilla marcada={todosMarcados} ref={input => { if (input) input.indeterminate = seleccionParcial; }}
                disabled={!todosMarcados && !cabenTodas} onCambiar={marcada => cambiar(marcada
                    ? [...mazo, ...faltantes.map(({id}) => id)] : mazo.filter(id => !idsCatalogo.has(id)))}>
                Todos
            </Casilla>
            {!cabenTodas && <p>No hay espacio para marcar todas las cartas.</p>}
        </div>}
        {cartas.length ? <ul className="perfil-mazo-catalogo list-unstyled mb-0 overflow-auto" aria-label="Cartas disponibles">
            {cartas.map(carta => <CartaDelMazo key={carta.id} carta={carta} cantidad={cantidades.get(carta.id) ?? 0}
                alLimite={mazo.length >= limiteMazo} cambiar={marcada => cambiar(marcada
                    ? [...mazo, carta.id] : mazo.filter(id => id !== carta.id))}/>)}
        </ul> : <p>No hay cartas disponibles. Podés crearlas en la pestaña Cartas.</p>}
        {mazo.length > 0 && mazo.length < minimoMazo && <p>Te faltan {minimoMazo - mazo.length} para completar el mínimo.</p>}
        <PresetsMazo mazo={mazo} cambiar={cambiar} ocupado={ocupado} idsCatalogo={idsCatalogo}>
            <PanelDesplegable className="presets-mazo border rounded p-3" titulo="Orden y copias" resumenClase="fw-bold">
                <div className="presets-mazo-contenido d-flex flex-column gap-2 mt-2 small">
                    <SeleccionCartas titulo="Cartas del mazo" ayuda="Agregá copias, ordená las cartas o quitá una copia por vez."
                        cartas={cartas} valor={mazo} limite={limiteMazo} cambiar={cambiar}/>
                </div>
            </PanelDesplegable>
        </PresetsMazo>
    </fieldset>;
}
