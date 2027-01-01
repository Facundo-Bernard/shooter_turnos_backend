import {useState} from 'react';
import {AyudaContextual} from '../../compartido/ui/AyudaContextual';
import {formatearDescripcion, segmentosGlosario} from '../../compartido/glosario/glosario';
import PresetsMazo from './PresetsMazo';
import {Boton} from '../../compartido/ui/Panel';
import {limiteMazo, minimoMazo, moverEn, quitarEn} from '../../compartido/autoria/edicion';

export function SeleccionCartas({titulo, ayuda, cartas, valor, limite, cambiar}) {
    const [seleccion, setSeleccion] = useState('');
    const nombres = new Map(cartas.map(carta => [carta.id, carta.nombre]));
    return <fieldset className="perfil-campo">
        <legend>{titulo} ({valor.length})</legend>
        {ayuda && <p className="sim-hint">{ayuda}</p>}
        <div className="perfil-agregar d-flex align-items-end gap-2">
            <label className="flex-grow-1">Carta<select className="form-select" value={seleccion} onChange={e => setSeleccion(e.target.value)}>
                <option value="">Elegí una carta</option>
                {cartas.map(carta => <option key={carta.id} value={carta.id}>{carta.nombre}</option>)}
            </select></label>
            <Boton disabled={!nombres.has(seleccion) || valor.length >= limite}
                onClick={() => cambiar([...valor, seleccion])}>Agregar</Boton>
        </div>
        <ol className="perfil-lista-cartas list-group list-group-flush mb-0">{valor.map((id, i) => <li className="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-2 px-0" key={`${id}-${i}`}>
            <span className="perfil-nombre-carta">{nombres.get(id) || `Carta no disponible (${id})`}</span>
            <div className="perfil-acciones-carta d-flex flex-wrap gap-2">
                <Boton aria-label={`Subir carta ${i + 1}`} disabled={i === 0} onClick={() => cambiar(moverEn(valor, i, i - 1))}>Subir</Boton>
                <Boton aria-label={`Bajar carta ${i + 1}`} disabled={i === valor.length - 1} onClick={() => cambiar(moverEn(valor, i, i + 1))}>Bajar</Boton>
                <Boton aria-label={`Quitar carta ${i + 1}`} onClick={() => cambiar(quitarEn(valor, i))}>Quitar</Boton>
            </div>
        </li>)}</ol>
    </fieldset>;
}

function CartaDelMazo({carta, cantidad, alLimite, cambiar}) {
    const descripcion = segmentosGlosario(formatearDescripcion(carta.descripcion))
        .map(({texto}) => texto).join('').trim() || 'Esta carta no tiene descripción.';
    return <AyudaContextual titulo={carta.nombre} descripcion={descripcion}>
        {({'aria-describedby': id, onClick, ...interaccion}, ayuda) =>
            <li className="perfil-mazo-carta d-flex align-items-center border rounded" {...interaccion}>
                <label>
                    <input className="form-check-input" type="checkbox" checked={cantidad > 0} disabled={!cantidad && alLimite}
                        aria-describedby={id} onChange={e => cambiar(e.target.checked)}/>
                    <span>{carta.nombre}{cantidad > 1 && <small> · {cantidad} copias</small>}</span>
                </label>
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
            <label>
                <input className="form-check-input" type="checkbox" checked={todosMarcados}
                    ref={input => { if (input) input.indeterminate = seleccionParcial; }}
                    disabled={!todosMarcados && !cabenTodas}
                    onChange={e => cambiar(e.target.checked
                        ? [...mazo, ...faltantes.map(({id}) => id)]
                        : mazo.filter(id => !idsCatalogo.has(id)))}/>
                Todos
            </label>
            {!cabenTodas && <p>No hay espacio para marcar todas las cartas.</p>}
        </div>}
        {cartas.length ? <ul className="perfil-mazo-catalogo list-unstyled mb-0 overflow-auto" aria-label="Cartas disponibles">
            {cartas.map(carta => <CartaDelMazo key={carta.id} carta={carta} cantidad={cantidades.get(carta.id) ?? 0}
                alLimite={mazo.length >= limiteMazo} cambiar={marcada => cambiar(marcada
                    ? [...mazo, carta.id] : mazo.filter(id => id !== carta.id))}/>)}
        </ul> : <p>No hay cartas disponibles. Podés crearlas en la pestaña Cartas.</p>}
        {mazo.length > 0 && mazo.length < minimoMazo && <p>Te faltan {minimoMazo - mazo.length} para completar el mínimo.</p>}
        <PresetsMazo mazo={mazo} cambiar={cambiar} ocupado={ocupado} idsCatalogo={idsCatalogo}>
            <details className="presets-mazo border rounded p-3">
                <summary className="fw-bold">Orden y copias</summary>
                <div className="presets-mazo-contenido d-flex flex-column gap-2 mt-2 small">
                    <SeleccionCartas titulo="Cartas del mazo" ayuda="Agregá copias, ordená las cartas o quitá una copia por vez."
                        cartas={cartas} valor={mazo} limite={limiteMazo} cambiar={cambiar}/>
                </div>
            </details>
        </PresetsMazo>
    </fieldset>;
}
