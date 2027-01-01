import React, {useEffect, useState} from 'react';
import {Boton, Panel, Tabla} from '../../compartido/ui/Panel';
import CampoCatalogo from '../../compartido/ui/CampoCatalogo';
import {cambiosArma, camposArma} from './armasApi';

function CompararArma({original, vigente, borrador}) {
    const cambios = cambiosArma(borrador, original);
    return <Tabla nombre="Comparación del arma">
        <thead><tr>
            <th scope="col">Campo</th>
            <th scope="col">Versión vigente ({vigente.version})</th>
            <th scope="col">Tu borrador</th>
            <th scope="col">Al aplicar</th>
        </tr></thead>
        <tbody>{Object.entries(camposArma).map(([campo, titulo]) => {
            const archivo = campo === 'imagen' ? borrador.archivo : null;
            const cambioLocal = archivo || Object.hasOwn(cambios, campo);
            return <tr key={campo} className="text-break">
                <th scope="row">{titulo}</th>
                <td>{vigente[campo] || '—'}</td>
                <td>{archivo?.name ?? (borrador[campo] || '—')}</td>
                <td>{cambioLocal ? 'Aplicar borrador' : 'Conservar vigente'}</td>
            </tr>;
        })}</tbody>
    </Tabla>;
}

export default function ArmaFormulario({borrador, editando, errores, guardando, nombreRef, selectorArchivo, conflicto, onChange, onArchivo, onSubmit, onCancel, onCargarVigente}) {
    const [vistaLocal, setVistaLocal] = useState(null);
    const {archivo, imagen} = borrador;

    useEffect(() => {
        if (!archivo) return undefined;
        const url = URL.createObjectURL(archivo);
        setVistaLocal({archivo, url});
        return () => URL.revokeObjectURL(url);
    }, [archivo]);

    const vista = archivo && vistaLocal?.archivo === archivo ? vistaLocal.url : imagen;
    return <Panel as="form" onSubmit={onSubmit}>
        <fieldset disabled={guardando} className="row g-3">
            <CampoCatalogo className="col-12" id="arma-nombre" titulo="Nombre" ref={nombreRef}
                required maxLength={160} value={borrador.nombre} error={errores.nombre}
                onChange={event => onChange('nombre', event.target.value)}/>
            <CampoCatalogo className="col-sm-6" id="arma-dano" titulo="Daño base" required type="number" min="0.01" step="any"
                value={borrador.dano_base} error={errores.dano_base} onChange={event => onChange('dano_base', event.target.value)}/>
            <CampoCatalogo className="col-sm-6" id="arma-balas" titulo="Balas base" required type="number" min="1" step="1"
                value={borrador.balas_base} error={errores.balas_base} onChange={event => onChange('balas_base', event.target.value)}/>
            <CampoCatalogo key={selectorArchivo} className="col-12" id="arma-archivo" titulo="Imagen" type="file" accept="image/png,image/jpeg,image/webp"
                error={errores.file || errores.imagen} onChange={event => onArchivo(event.target.files[0] ?? null)}/>
            {vista && <div className="col-12 preview-arma"><img src={vista} alt="Vista previa"/></div>}
            {conflicto && <div className="col-12">
                {conflicto.vigente
                    ? <CompararArma original={editando} vigente={conflicto.vigente} borrador={borrador}/>
                    : <p role="alert" className="mb-0">El arma cambió mientras la editabas. Tu borrador sigue disponible. Cargá la versión vigente para comparar.</p>}
            </div>}
            <div className="col-12 d-flex flex-wrap gap-2">
                {conflicto && !conflicto.vigente
                    ? <Boton principal onClick={onCargarVigente}>{guardando ? 'Cargando…' : 'Cargar versión vigente'}</Boton>
                    : <Boton type="submit" value={conflicto ? 'aplicar' : undefined} principal>
                        {guardando ? 'Guardando…' : conflicto ? 'Aplicar mis cambios' : editando ? 'Guardar cambios' : 'Guardar arma'}
                    </Boton>}
                <Boton onClick={onCancel}>{conflicto ? 'Descartar borrador' : 'Limpiar'}</Boton>
            </div>
        </fieldset>
    </Panel>;
}
