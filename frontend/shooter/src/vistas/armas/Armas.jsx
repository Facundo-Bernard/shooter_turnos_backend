import React, {useState} from 'react';
import {EstadoVista} from '../../compartido/ui/Panel';
import ListadoCatalogo from '../../compartido/ui/ListadoCatalogo';
import TarjetaCatalogo from '../../compartido/ui/TarjetaCatalogo';
import {cambiosArma, cargarArma, guardarArma, rutaArmas, subirImagenArma} from './armasApi';
import ArmaFormulario from './ArmaFormulario';
import {useEditorCatalogo} from '../../compartido/datos/useEditorCatalogo';
import './armas.css';

function borradorArma(arma) {
    return {nombre: arma?.nombre ?? '', dano_base: arma?.dano_base ?? '', balas_base: arma?.balas_base ?? '',
        imagen: arma?.imagen ?? '', archivo: null};
}

export default function Armas() {
    const [conflicto, setConflicto] = useState(null);
    const [selectorArchivo, setSelectorArchivo] = useState(0);
    const {borrador, setBorrador, editando, errores, estado, guardando, nombreRef, lista,
        cambiar, limpiarErrores, restablecer, ejecutar, guardar} = useEditorCatalogo({
        ruta: rutaArmas, crearBorrador: borradorArma, mensajeGuardado: 'Arma guardada.',
        onConflicto: () => setConflicto({vigente: null}),
        onRestablecer() {
            setConflicto(null);
            setSelectorArchivo(valor => valor + 1);
        },
    });

    function cargarVigente() {
        if (!conflicto || !editando) return;
        return ejecutar(async signal => {
            const vigente = await cargarArma(editando.id, signal);
            if (!signal.aborted) setConflicto({vigente});
        });
    }

    function enviar(event) {
        event.preventDefault();
        const vigente = conflicto?.vigente;
        if (conflicto && (!vigente || event.nativeEvent.submitter?.value !== 'aplicar')) return;
        return guardar(async signal => {
            let {imagen} = borrador;
            if (borrador.archivo) {
                const respuesta = await subirImagenArma(borrador.archivo, signal);
                if (signal.aborted) return;
                imagen = respuesta.url;
                setBorrador(actual => ({...actual, imagen, archivo: null}));
                setSelectorArchivo(valor => valor + 1);
            }
            const local = {...borrador, imagen};
            const datos = vigente ? {...vigente, ...cambiosArma(local, editando)} : local;
            await guardarArma(datos, vigente ?? editando, signal);
        });
    }

    return <>
        <ArmaFormulario {...{borrador, editando, errores, guardando, nombreRef, selectorArchivo, conflicto}}
            onChange={cambiar} onArchivo={archivo => {
                cambiar('archivo', archivo);
                limpiarErrores('file', 'imagen');
            }} onSubmit={enviar} onCancel={() => restablecer()}
            onCargarVigente={cargarVigente}/>
        {estado && <EstadoVista {...estado} className="estado-arma mt-2"/>}
        <ListadoCatalogo {...lista} titulo="Armas guardadas" mensajeCarga="Cargando armas…"
            mensajeVacio="No hay armas guardadas." ocupado={guardando} className="d-flex flex-column gap-3"
            renderRegistro={arma => <TarjetaCatalogo key={arma.id} titulo={arma.nombre}
                ocupado={guardando || !!conflicto} onEditar={() => restablecer(arma)}>
                <p className="text-body-secondary mb-0">Daño base {arma.dano_base} · Balas base {arma.balas_base}</p>
                {arma.imagen && <img src={arma.imagen} alt={arma.nombre}/>}
            </TarjetaCatalogo>}/>
    </>;
}
