import React, {useEffect, useRef, useState} from 'react';
import {Boton, EstadoVista, Panel} from '../../compartido/ui/Panel';
import {erroresPorCampo} from '../../compartido/datos/api';
import {cambiosArma, cargarArma, guardarArma, rutaArmas, subirImagenArma} from './armasApi';
import ArmaFormulario from './ArmaFormulario';
import {useCatalogoPaginado} from '../../compartido/datos/useCatalogoPaginado';
import './armas.css';

function borradorArma(arma) {
    return {nombre: arma?.nombre ?? '', dano_base: arma?.dano_base ?? '', balas_base: arma?.balas_base ?? '',
        imagen: arma?.imagen ?? '', archivo: null};
}

export default function Armas() {
    const [borrador, setBorrador] = useState(borradorArma);
    const [editando, setEditando] = useState(null);
    const [errores, setErrores] = useState({});
    const [estado, setEstado] = useState(null);
    const [conflicto, setConflicto] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const [selectorArchivo, setSelectorArchivo] = useState(0);
    const nombreRef = useRef(null);
    const escritura = useRef(null);
    const lista = useCatalogoPaginado(rutaArmas);

    useEffect(() => () => escritura.current?.abort(), []);

    function restablecer(arma = null) {
        setEditando(arma);
        setBorrador(borradorArma(arma));
        setSelectorArchivo(valor => valor + 1);
        setErrores({});
        setEstado(null);
        setConflicto(null);
        if (arma) nombreRef.current?.focus();
    }

    function cambiar(campo, valor) {
        setBorrador(actual => ({...actual, [campo]: valor}));
        if (errores[campo]) setErrores(actual => ({...actual, [campo]: undefined}));
    }

    function elegirArchivo(archivo) {
        cambiar('archivo', archivo);
        setErrores(actual => ({...actual, file: undefined, imagen: undefined}));
    }

    async function cargarVigente() {
        if (escritura.current || !conflicto || !editando) return;
        const ciclo = new AbortController();
        escritura.current = ciclo;
        setGuardando(true);
        setEstado(null);
        try {
            const vigente = await cargarArma(editando.id, ciclo.signal);
            if (!ciclo.signal.aborted) setConflicto({vigente});
        } catch (error) {
            if (!ciclo.signal.aborted) setEstado({estado: 'error', mensaje: error.message});
        } finally {
            if (escritura.current === ciclo) escritura.current = null;
            if (!ciclo.signal.aborted) setGuardando(false);
        }
    }

    async function guardar(event) {
        event.preventDefault();
        const vigente = conflicto?.vigente;
        if (conflicto && (!vigente || event.nativeEvent.submitter?.value !== 'aplicar')) return;
        if (escritura.current) return;
        const ciclo = new AbortController();
        escritura.current = ciclo;
        setGuardando(true);
        setErrores({});
        setEstado(null);
        try {
            let imagen = borrador.imagen;
            if (borrador.archivo) {
                const respuesta = await subirImagenArma(borrador.archivo, ciclo.signal);
                if (ciclo.signal.aborted) return;
                imagen = respuesta.url;
                setBorrador(actual => ({...actual, imagen, archivo: null}));
                setSelectorArchivo(valor => valor + 1);
            }
            const local = {...borrador, imagen};
            const datos = vigente ? {...vigente, ...cambiosArma(local, editando)} : local;
            await guardarArma(datos, vigente ?? editando, ciclo.signal);
            if (ciclo.signal.aborted) return;
            restablecer();
            setEstado({estado: 'exito', mensaje: 'Arma guardada.'});
            await lista.recargar();
        } catch (error) {
            if (ciclo.signal.aborted) return;
            if (error.status === 409 && editando) {
                setConflicto({vigente: null});
                return;
            }
            setErrores(erroresPorCampo(error));
            setEstado({estado: 'error', mensaje: error.message});
        } finally {
            if (escritura.current === ciclo) escritura.current = null;
            if (!ciclo.signal.aborted) setGuardando(false);
        }
    }

    return <>
        <ArmaFormulario {...{borrador, editando, errores, guardando, nombreRef, selectorArchivo, conflicto}}
            onChange={cambiar} onArchivo={elegirArchivo} onSubmit={guardar} onCancel={() => restablecer()}
            onCargarVigente={cargarVigente}/>
        {estado && <EstadoVista {...estado} className="estado-arma mt-2"/>}
        <h2 className="mt-4 mb-3">Armas guardadas</h2>
        {lista.errorLista ? <EstadoVista estado="error" mensaje={lista.errorLista} onReintentar={() => lista.recargar()}/>
            : lista.cargando ? <EstadoVista estado="cargando" mensaje="Cargando armas…"/>
                : !lista.registros.length && <EstadoVista estado="vacio" mensaje="No hay armas guardadas."/>}
        <section className="d-flex flex-column gap-3">
            {lista.registros.map(arma => <Panel key={arma.id} as="article" className="d-flex flex-column align-items-start gap-2">
                <h3 className="fw-bold mb-0">{arma.nombre}</h3>
                <p className="text-body-secondary mb-0">Daño base {arma.dano_base} · Balas base {arma.balas_base}</p>
                {arma.imagen && <img src={arma.imagen} alt={arma.nombre}/>}
                <Boton disabled={guardando || !!conflicto} onClick={() => restablecer(arma)}>Editar</Boton>
            </Panel>)}
        </section>
        {lista.hayMas && <Boton className="mt-3" disabled={lista.cargando || guardando} onClick={lista.cargarMas}>Ver más</Boton>}
    </>;
}
