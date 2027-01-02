import {CampoSelector} from '../../compartido/autoria/CamposShooter';
import React from 'react';
import {AyudaAtributo} from '../../compartido/glosario/DescripcionGlosario';
import CampoCatalogo from '../../compartido/ui/CampoCatalogo';
import {Boton, Casilla} from '../../compartido/ui/Panel';
import {EditorMazo, SeleccionCartas} from './EditorMazo';
import {ayudaAtributos, camposCombatiente} from './perfil';

export default function PerfilFormulario({perfil, cartas, pasivas, guardando, mensaje, personalidad, onSubmit, onNombre, onTipo, onConfig}) {
    const config = perfil.configuracion;
    return <form className="perfil-editor d-flex flex-column gap-4" onSubmit={onSubmit}>
        <h2 className="mb-0 text-break border-bottom pb-3">{perfil.id ? `Editar ${perfil.nombre}` : 'Crear jugador o enemigo'}</h2>
        <fieldset className="perfil-campo" disabled={guardando}>
            <legend>Identidad</legend>
            <div className="perfil-campos">
                <CampoCatalogo titulo="Nombre" required maxLength={160} value={perfil.nombre}
                    onChange={e => onNombre(e.target.value)}/>
                <CampoSelector titulo="Tipo" claseCampo="" value={perfil.tipo}
                    opciones={[['jugador', 'Jugador'], ['enemigo', 'Enemigo']]} onChange={onTipo}/>
            </div>
        </fieldset>
        {personalidad}
        <fieldset className="perfil-campo" disabled={guardando}>
            <legend>Estadísticas y preferencia</legend>
            <div className="perfil-campos">
                <CampoSelector titulo="Arma preferida" claseCampo="" value={config.arma_preferida}
                    opciones={[['', 'Sin preferencia'], ['rifle', 'Rifle'], ['pistola', 'Pistola'], ['escopeta', 'Escopeta']]}
                    onChange={valor => onConfig({arma_preferida: valor || null})}/>
                {camposCombatiente.map(([campo, etiqueta, valor, min, paso, max]) => <div className="perfil-control" key={campo}>
                    <CampoCatalogo titulo={<span>{etiqueta}</span>} type="number" required min={min} step={paso}
                        max={campo === 'vida' ? config.vida_maxima : max}
                        value={config[campo] ?? (campo === 'vida' ? config.vida_maxima : valor)}
                        onChange={e => onConfig({[campo]: e.target.value === '' ? '' : e.target.valueAsNumber})}/>
                    {ayudaAtributos[campo] && <AyudaAtributo nombre={etiqueta} descripcion={ayudaAtributos[campo]}/>}
                </div>)}
            </div>
        </fieldset>
        <fieldset className="perfil-campo" disabled={guardando}>
            <legend>Pasivas</legend>
            {pasivas.length === 0 && !config.pasivas.length && <p>No hay pasivas en el catálogo.</p>}
            <div className="perfil-pasivas d-flex flex-wrap gap-2">{[...pasivas, ...config.pasivas.filter(id => !pasivas.some(p => p.id === id))
                .map(id => ({id, nombre: `Pasiva no disponible (${id})`}))].map(({id, nombre}) => <Casilla key={id} marcada={config.pasivas.includes(id)}
                onCambiar={marcada => onConfig({pasivas: marcada ? [...config.pasivas, id] : config.pasivas.filter(valor => valor !== id)})}>
                {nombre}
            </Casilla>)}</div>
        </fieldset>
        <div className="perfil-cartas d-flex flex-column gap-4 border-top pt-3" inert={guardando}>
            <SeleccionCartas titulo="Mano preparada" ayuda="Se usa en el simulador de una mano." cartas={cartas}
                valor={config.cartas} limite={20} cambiar={cartas => onConfig({cartas})}/>
            <EditorMazo cartas={cartas} mazo={config.mazo ?? []}
                cambiar={mazo => onConfig({mazo})} ocupado={guardando}/>
        </div>
        <div className="perfil-guardar d-flex flex-wrap align-items-center gap-2 border-top pt-3">
            <Boton type="submit" principal disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar perfil'}</Boton>
            <p role="status">{mensaje}</p>
        </div>
    </form>;
}
