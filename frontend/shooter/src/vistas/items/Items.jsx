import React, {useEffect, useMemo, useRef, useState} from 'react';
import {erroresPorCampo} from '../../compartido/datos/api';
import {Boton, EstadoVista, Panel} from '../../compartido/ui/Panel';
import ItemFormulario from './ItemFormulario';
import {cargarAccionesItems, guardarItem, indexarAccionesItems, rutaItems} from './itemsApi';
import {useCatalogoPaginado} from '../../compartido/datos/useCatalogoPaginado';
import './items.css';

function borradorItem(item) {
    return {nombre: item?.nombre ?? '', descripcion: item?.descripcion ?? '', rareza: item?.rareza ?? '',
        imagen: item?.imagen ?? '', idacciones: item?.idacciones ?? [], parametros: item?.parametros ?? {}};
}

function detalleAccion(item, id, accion) {
    if (!accion) return id;
    const valores = Object.entries(accion.parametros || {}).map(([clave, campo]) =>
        campo.etiqueta + ' · ' + (item.parametros?.[id]?.[clave] ?? campo.valor));
    return [accion.etiqueta, ...valores].join(' / ');
}

function TarjetaItem({item, conocidas, guardando, onEditar}) {
    const ids = item.idacciones ?? [];
    return <div><Panel as="article" className="h-100 d-flex flex-column align-items-start gap-2 text-break">
        <h3 className="mb-0 fw-bold">{item.nombre}</h3>
        {item.imagen && <img className="order-first" width={44} height={44} loading="lazy" referrerPolicy="no-referrer" src={item.imagen} alt={item.nombre}/>}
        <p className="mb-0">{item.descripcion}</p>
        {item.rareza && <p className="mb-0">Rareza · {item.rareza}</p>}
        {ids.length ? ids.map(id => <p className="mb-0" key={id}>{detalleAccion(item, id, conocidas.get(id))}</p>)
            : <p className="mb-0">Por definir · Sin acciones</p>}
        <Boton className="mt-auto" disabled={guardando} onClick={() => onEditar(item)}>Editar</Boton>
    </Panel></div>;
}

export default function Items() {
    const [form, setForm] = useState(borradorItem);
    const [editando, setEditando] = useState(null);
    const [acciones, setAcciones] = useState(null);
    const [errorAcciones, setErrorAcciones] = useState('');
    const [reintento, setReintento] = useState(0);
    const [guardando, setGuardando] = useState(false);
    const [estado, setEstado] = useState(null);
    const [errores, setErrores] = useState({});
    const nombre = useRef(null);
    const escritura = useRef(null);
    const lista = useCatalogoPaginado(rutaItems);
    const conocidas = useMemo(() => indexarAccionesItems(acciones), [acciones]);

    useEffect(() => {
        const ciclo = new AbortController();
        cargarAccionesItems(ciclo.signal).then(catalogo => {
            if (!ciclo.signal.aborted) setAcciones(catalogo);
        }).catch(error => {
            if (!ciclo.signal.aborted) setErrorAcciones(error.message);
        });
        return () => ciclo.abort();
    }, [reintento]);

    useEffect(() => () => escritura.current?.abort(), []);

    function cambiar(campo, valor) {
        setForm(prev => ({...prev, [campo]: valor}));
        if (errores[campo]) setErrores(actual => ({...actual, [campo]: undefined}));
    }

    function marcar(id) {
        setForm(prev => {
            const parametros = {...prev.parametros};
            delete parametros[id];
            return {...prev, parametros, idacciones: prev.idacciones.includes(id)
                ? prev.idacciones.filter(valor => valor !== id) : [...prev.idacciones, id]};
        });
        setErrores(actual => ({...actual, idacciones: undefined}));
    }

    function ajustar(id, clave, valor) {
        setForm(prev => ({...prev, parametros: {...prev.parametros, [id]: {...prev.parametros[id], [clave]: valor}}}));
        setErrores(actual => ({...actual, [`parametros.${id}.${clave}`]: undefined}));
    }

    function restablecer(item = null) {
        setEditando(item);
        setForm(borradorItem(item));
        setEstado(null);
        setErrores({});
        if (item) nombre.current?.focus();
    }

    async function guardar(event) {
        event.preventDefault();
        if (escritura.current || !acciones) return;
        const ciclo = new AbortController();
        escritura.current = ciclo;
        setGuardando(true);
        setEstado(null);
        setErrores({});
        try {
            await guardarItem(form, editando, conocidas, ciclo.signal);
            if (ciclo.signal.aborted) return;
            restablecer();
            setEstado({estado: 'exito', mensaje: 'Ítem guardado.'});
            await lista.recargar();
        } catch (error) {
            if (ciclo.signal.aborted) return;
            setEstado({estado: 'error', mensaje: error.message});
            setErrores(erroresPorCampo(error));
        } finally {
            if (escritura.current === ciclo) escritura.current = null;
            if (!ciclo.signal.aborted) setGuardando(false);
        }
    }

    function reintentarAcciones() {
        setErrorAcciones('');
        setReintento(actual => actual + 1);
    }

    return <>
        <ItemFormulario {...{form, editando, acciones, conocidas, guardando, errores, errorAcciones, nombre}}
            onCambiar={cambiar} onMarcar={marcar} onAjustar={ajustar} onSubmit={guardar}
            onLimpiar={() => restablecer()} onReintentar={reintentarAcciones}/>
        {estado && <EstadoVista {...estado} className="mt-2 mb-0"/>}
        <h2 className="mt-4 mb-3">Ítems guardados</h2>
        {lista.errorLista ? <EstadoVista estado="error" mensaje={lista.errorLista} onReintentar={() => lista.recargar()}/>
            : lista.cargando ? <EstadoVista estado="cargando" mensaje="Cargando ítems…"/>
                : !lista.registros.length && <EstadoVista estado="vacio" mensaje="No hay ítems guardados."/>}
        <div className="item-lista row g-3 row-cols-1 row-cols-lg-2">
            {lista.registros.map(item => <TarjetaItem key={item.id} {...{item, conocidas, guardando}} onEditar={restablecer}/>)}
        </div>
        {lista.hayMas && <Boton className="mt-3" disabled={lista.cargando || guardando} onClick={lista.cargarMas}>Ver más</Boton>}
    </>;
}
