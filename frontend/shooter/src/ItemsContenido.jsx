import React, {useEffect, useRef, useState} from 'react';
import {request} from './api';
import {Boton, Panel} from './Panel';

const vacio = () => ({nombre: '', descripcion: '', rareza: '', imagen: '', idacciones: [], parametros: {}});
const grupos = [
    ['atributos_efectivos', 'Atributos efectivos'],
    ['reglas_por_evento', 'Reglas por evento'],
];

export default function ItemsContenido() {
    const [form, setForm] = useState(vacio);
    const [editando, setEditando] = useState(null);
    const [acciones, setAcciones] = useState(null);
    const [items, setItems] = useState([]);
    const [hayMas, setHayMas] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [mensaje, setMensaje] = useState('');
    const nombre = useRef(null);

    async function cargar(agregar = false, cantidad = 0) {
        const data = await request(`/items?skip=${cantidad}&limit=100`);
        setItems(prev => agregar ? [...prev, ...data] : data);
        setHayMas(data.length === 100);
    }
    useEffect(() => {
        const ciclo = new AbortController();
        Promise.all([
            request('/items?skip=0&limit=100', undefined, 'GET', ciclo.signal),
            request('/items/acciones', undefined, 'GET', ciclo.signal),
        ]).then(([lista, catalogo]) => {
            setItems(lista);
            setHayMas(lista.length === 100);
            setAcciones(catalogo);
        }).catch(error => { if (!ciclo.signal.aborted) setMensaje(error.message); });
        return () => ciclo.abort();
    }, []);
    function cambiar(campo, valor) { setForm(prev => ({...prev, [campo]: valor})); }
    function marcar(id) {
        setForm(prev => {
            const parametros = {...prev.parametros};
            delete parametros[id];
            return {...prev, parametros, idacciones: prev.idacciones.includes(id)
                ? prev.idacciones.filter(valor => valor !== id) : [...prev.idacciones, id]};
        });
    }
    function ajustar(id, clave, valor) {
        cambiar('parametros', {...form.parametros, [id]: {...form.parametros[id], [clave]: valor}});
    }
    function limpiar() { setEditando(null); setForm(vacio()); }
    function editar(item) {
        setEditando(item);
        setForm({nombre: item.nombre, descripcion: item.descripcion || '', rareza: item.rareza || '',
            imagen: item.imagen || '', idacciones: [...(item.idacciones || [])], parametros: item.parametros || {}});
        setMensaje('');
        nombre.current?.focus();
    }
    async function guardar(event) {
        event.preventDefault();
        setOcupado(true);
        setMensaje('');
        try {
            const body = {...form, nombre: form.nombre.trim(), descripcion: form.descripcion.trim(), rareza: form.rareza.trim()};
            body.parametros = {};
            for (const id of form.idacciones) {
                for (const [clave, campo] of Object.entries(conocidas.get(id)?.parametros || {})) {
                    body.parametros[id] ??= {};
                    body.parametros[id][clave] = Number(form.parametros[id]?.[clave] ?? campo.valor);
                }
            }
            if (editando) body.version = editando.version;
            await request(editando ? `/items/${encodeURIComponent(editando.id)}` : '/items', body, editando ? 'PUT' : 'POST');
            limpiar();
            setMensaje('Ítem guardado.');
            await cargar();
        } catch (error) { setMensaje(error.message); }
        finally { setOcupado(false); }
    }
    async function mas() {
        setOcupado(true);
        try { await cargar(true, items.length); }
        catch (error) { setMensaje(error.message); }
        finally { setOcupado(false); }
    }
    const conocidas = new Map(grupos.flatMap(([grupo]) => (acciones?.[grupo] || []).map(a => [a.id, a])));
    function detalle(item, id) {
        const accion = conocidas.get(id);
        if (!accion) return id;
        const valores = Object.entries(accion.parametros || {}).map(([clave, campo]) =>
            campo.etiqueta + ' · ' + (item.parametros?.[id]?.[clave] ?? campo.valor));
        return [accion.etiqueta, ...valores].join(' / ');
    }

    return <>
        <Panel as="form" onSubmit={guardar}>
            <h2>{editando ? 'Editar ítem' : 'Crear ítem'}</h2>
            <label>Nombre<input ref={nombre} required maxLength={160} value={form.nombre} onChange={e => cambiar('nombre', e.target.value)}/></label>
            <label>Descripción<textarea className="block w-full" maxLength={2000} value={form.descripcion} onChange={e => cambiar('descripcion', e.target.value)}/></label>
            <label>Rareza (opcional)<input maxLength={160} value={form.rareza} onChange={e => cambiar('rareza', e.target.value)}/></label>
            <label>Imagen (URL o ruta, opcional)<input maxLength={2048} value={form.imagen} onChange={e => cambiar('imagen', e.target.value)}/></label>
            {form.imagen && <img width={96} height={96} src={form.imagen} alt="Vista previa del ítem" referrerPolicy="no-referrer"/>}
            <fieldset className="item-acciones">
                <legend>Acciones del ítem</legend>
                {!acciones && <p>Cargando catálogo de acciones…</p>}
                {acciones && grupos.map(([grupo, titulo]) => <div key={grupo}>
                    <h3>{titulo}</h3>
                    {(acciones[grupo] || []).length ? acciones[grupo].map(({id, etiqueta, descripcion, parametros}) => <div key={id}>
                        <label>
                            <input type="checkbox" style={{display: 'inline', width: 'auto'}} checked={form.idacciones.includes(id)} onChange={() => marcar(id)}/>
                            {' '}{etiqueta} {descripcion && <small>· {descripcion}</small>}
                        </label>
                        {form.idacciones.includes(id) && Object.entries(parametros || {}).map(([clave, campo]) =>
                            <label key={clave}>{campo.etiqueta}
                                <input type="number" required step={1} min={campo.minimo} max={campo.maximo}
                                    value={form.parametros[id]?.[clave] ?? campo.valor}
                                    onChange={e => ajustar(id, clave, e.target.value)}/>
                            </label>)}
                    </div>) : <p>Sin acciones disponibles.</p>}
                </div>)}
                {form.idacciones.filter(id => !conocidas.has(id)).map(id => <label key={id}>
                    <input type="checkbox" style={{display: 'inline', width: 'auto'}} checked onChange={() => marcar(id)}/> {id}
                </label>)}
            </fieldset>
            <p style={{gridColumn: '1 / -1'}}><Boton type="submit" principal disabled={ocupado || !acciones}>{editando ? 'Guardar cambios' : 'Guardar ítem'}</Boton>{' '}
                <Boton disabled={ocupado} onClick={limpiar}>Limpiar</Boton></p>
        </Panel>
        <p role="status">{mensaje}</p>
        <h2>Ítems guardados</h2>
        {!items.length && <p>No hay ítems guardados.</p>}
        <div className="item-lista">{items.map(item => <Panel as="article" key={item.id}>
            <h3>{item.nombre}</h3>
            {item.imagen && <img width={44} height={44} loading="lazy" referrerPolicy="no-referrer" src={item.imagen} alt={item.nombre}/>}
            <p>{item.descripcion}</p>
            {item.rareza && <p>Rareza · {item.rareza}</p>}
            {item.idacciones.length ? item.idacciones.map(id => <p key={id}>{detalle(item, id)}</p>)
                : <p>Por definir · Sin acciones</p>}
            <Boton onClick={() => editar(item)}>Editar</Boton>
        </Panel>)}</div>
        {hayMas && <Boton disabled={ocupado} onClick={mas}>Ver más</Boton>}
    </>;
}
