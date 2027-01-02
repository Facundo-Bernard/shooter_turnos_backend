import {useCarga} from '../../compartido/datos/useCarga';
import React, {useMemo} from 'react';
import {EstadoVista} from '../../compartido/ui/Panel';
import ListadoCatalogo from '../../compartido/ui/ListadoCatalogo';
import TarjetaCatalogo from '../../compartido/ui/TarjetaCatalogo';
import ItemFormulario from './ItemFormulario';
import {cargarAccionesItems, guardarItem, indexarAccionesItems, rutaItems} from './itemsApi';
import {useEditorCatalogo} from '../../compartido/datos/useEditorCatalogo';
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
    return <div><TarjetaCatalogo titulo={item.nombre} className="h-100 text-break" claseBoton="mt-auto"
        ocupado={guardando} onEditar={() => onEditar(item)}
        media={item.imagen && <img width={44} height={44} loading="lazy" referrerPolicy="no-referrer" src={item.imagen} alt={item.nombre}/>}>
        <p className="mb-0">{item.descripcion}</p>
        {item.rareza && <p className="mb-0">Rareza · {item.rareza}</p>}
        {ids.length ? ids.map(id => <p className="mb-0" key={id}>{detalleAccion(item, id, conocidas.get(id))}</p>)
            : <p className="mb-0">Por definir · Sin acciones</p>}
    </TarjetaCatalogo></div>;
}

export default function Items() {
    const {datos: acciones, error: errorAcciones, recargar: reintentarAcciones} = useCarga(cargarAccionesItems);
    const {borrador: form, setBorrador: setForm, editando, guardando, estado, errores, nombreRef: nombre, lista,
        cambiar, limpiarErrores, restablecer, guardar} = useEditorCatalogo({
        ruta: rutaItems, crearBorrador: borradorItem, mensajeGuardado: 'Ítem guardado.',
    });
    const conocidas = useMemo(() => indexarAccionesItems(acciones), [acciones]);

    function marcar(id) {
        setForm(prev => {
            const parametros = {...prev.parametros};
            delete parametros[id];
            return {...prev, parametros, idacciones: prev.idacciones.includes(id)
                ? prev.idacciones.filter(valor => valor !== id) : [...prev.idacciones, id]};
        });
        limpiarErrores('idacciones');
    }

    function ajustar(id, clave, valor) {
        setForm(prev => ({...prev, parametros: {...prev.parametros, [id]: {...prev.parametros[id], [clave]: valor}}}));
        limpiarErrores(`parametros.${id}.${clave}`);
    }

    function enviar(event) {
        event.preventDefault();
        if (acciones) return guardar(signal => guardarItem(form, editando, conocidas, signal));
    }

    return <>
        <ItemFormulario {...{form, editando, acciones, conocidas, guardando, errores, errorAcciones, nombre}}
            onCambiar={cambiar} onMarcar={marcar} onAjustar={ajustar} onSubmit={enviar}
            onLimpiar={() => restablecer()} onReintentar={reintentarAcciones}/>
        {estado && <EstadoVista {...estado} className="mt-2 mb-0"/>}
        <ListadoCatalogo {...lista} as="div" titulo="Ítems guardados" mensajeCarga="Cargando ítems…"
            mensajeVacio="No hay ítems guardados." ocupado={guardando} className="item-lista row g-3 row-cols-1 row-cols-lg-2"
            renderRegistro={item => <TarjetaItem key={item.id} {...{item, conocidas, guardando}} onEditar={restablecer}/>}/>
    </>;
}
