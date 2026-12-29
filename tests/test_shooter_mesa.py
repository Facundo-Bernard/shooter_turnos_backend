"""La mesa usa instancias reales y conserva el estado entre decisiones manuales."""
from copy import deepcopy
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.dependencies import get_current_admin
from app.features.shooter.simulacion import Simulacion, simular_mano
from app.features.shooter.simulacion_ejemplo import ejemplo
from app.features.shooter.router import router, coleccion, coleccion_efectos, coleccion_armas
from scripts.seed_shooter_pdf import cargar_catalogo, actualizar_descripciones

pytestmark = pytest.mark.unit


def setup_mesa():
    datos = ejemplo()
    config = {**datos['configuracion'], 'interactiva':True, 'jugadas':[]}
    catalogos = ({c.id:c for c in datos['cartas']}, {a.id:a for a in datos['armas']}, {})
    return config, catalogos


def ejecutar(config, catalogos):
    return simular_mano(Simulacion.model_validate(config), *catalogos)


def instancia(resultado, lado, id):
    return next(c['instancia'] for c in resultado['final'][lado]['mano'] if c['id']==id)


def test_mesa_espera_sin_elegir_ni_gastar_cartas():
    config, catalogos = setup_mesa()
    result = ejecutar(config,catalogos)
    assert result['resultado']=='esperando_jugadas' and result['turnos']==1
    assert len(result['final']['jugador']['mano'])==3
    assert len(result['disponibles']['enemigo'])==2
    assert not result['final']['enemigo']['seleccionada']
    assert not result['final']['jugador']['descarte']
    assert all(c['descripcion'] for c in result['final']['jugador']['mano'])


def test_dos_jugadores_eligen_y_completan_una_mano():
    config, catalogos = setup_mesa()
    actual = ejecutar(config,catalogos)
    for j1,j2 in [('tiro','defensa'),('cura','tiro'),('rafaga',None)]:
        config['jugadas'].append({'jugador':instancia(actual,'jugador',j1),
            'enemigo':instancia(actual,'enemigo',j2) if j2 else None, 'enemigo_automatico':False})
        actual = ejecutar(config,catalogos)
    assert actual['resultado']=='mano_finalizada' and actual['turnos']==3
    assert [c['id'] for c in actual['final']['jugador']['descarte']]==['tiro','cura','rafaga']
    assert actual['final']['jugador']['vida']==76
    assert actual['final']['enemigo']['vida']==38
    assert not actual['final']['jugador']['mano'] and not actual['final']['enemigo']['mano']


def test_no_admite_cartas_de_la_mano_ajena_o_ya_usadas():
    config, catalogos=setup_mesa(); inicial=ejecutar(config,catalogos)
    config['jugadas']=[{'jugador':instancia(inicial,'enemigo','tiro')}]
    with pytest.raises(ValueError, match='no pertenece'): ejecutar(config,catalogos)
    propia=instancia(inicial,'jugador','tiro')
    config['jugadas']=[{'jugador':propia},{'jugador':propia}]
    with pytest.raises(ValueError, match='no pertenece'): ejecutar(config,catalogos)


def test_copias_iguales_son_instancias_independientes():
    config,catalogos=setup_mesa();config['jugador']['cartas']=['tiro','tiro']
    inicial=ejecutar(config,catalogos); segunda=inicial['final']['jugador']['mano'][1]['instancia']
    config['jugadas']=[{'jugador':segunda}]
    result=ejecutar(config,catalogos)
    assert result['final']['jugador']['descarte'][0]['instancia']==segunda
    assert result['final']['jugador']['mano'][0]['instancia']!=segunda


def test_azar_reproducible_y_modo_manual_por_turno():
    config,catalogos=setup_mesa();inicial=ejecutar(config,catalogos)
    config['jugadas']=[{'jugador':instancia(inicial,'jugador','tiro'),'enemigo_automatico':True}]
    primero=ejecutar(config,catalogos)
    assert primero==ejecutar(config,catalogos)
    carta_enemiga=primero['final']['enemigo']['descarte'][0]['instancia']
    config['jugadas'].append({'jugador':instancia(primero,'jugador','cura'),
        'enemigo':primero['final']['enemigo']['mano'][0]['instancia'],'enemigo_automatico':False})
    assert ejecutar(config,catalogos)['final']['enemigo']['descarte'][0]['instancia']==carta_enemiga


def test_ambos_pueden_pasar_sin_gastar_cartas():
    config,catalogos=setup_mesa();config['jugadas']=[{'jugador':None,'enemigo':None,'enemigo_automatico':False}]
    result=ejecutar(config,catalogos)
    assert result['resultado']=='esperando_jugadas' and result['turnos']==2
    assert not result['final']['jugador']['descarte']
    assert len(result['final']['enemigo']['mano'])==2


def test_una_baja_cierra_el_combate_sin_pedir_otra_jugada():
    config,catalogos=setup_mesa();config['jugador'].update(cartas=['tiro'],vida=10)
    config['enemigo'].update(cartas=['tiro'],vida=10)
    inicial=ejecutar(config,catalogos)
    config['jugadas']=[{'jugador':instancia(inicial,'jugador','tiro')}]
    assert ejecutar(config,catalogos)['resultado']=='victoria'


def test_las_25_descripciones_son_breves_y_no_son_notas_de_fuente():
    _,docs,_=cargar_catalogo(decisiones={'remedir_base':'maxima','cambio_apurado':'dos-disparos'})
    assert len(docs['shooter_cartas'])==25
    for carta in docs['shooter_cartas']:
        assert 15<=len(carta['descripcion'])<=220
        assert 'Fuente:' not in carta['descripcion'] and '.pdf' not in carta['descripcion']


def test_actualizacion_de_texto_no_cambia_acciones_y_controla_version():
    datos,docs,_=cargar_catalogo();original=deepcopy(docs['shooter_cartas'][0]);original['descripcion']='Texto viejo';original['version']=8
    collection=MagicMock()
    collection.find_one.side_effect=lambda q: deepcopy(original) if q['_id']==original['_id'] else None
    collection.update_one.return_value.matched_count=1
    informe=actualizar_descripciones({'shooter_cartas':collection},datos)
    assert informe['actualizadas']==[original['_id']]
    query,update=collection.update_one.call_args.args
    assert query=={'_id':original['_id'],'version':8}
    assert set(update['$set'])=={'descripcion'} and update['$inc']=={'version':1}


def test_catalogo_modificado_invalida_la_mesa_sin_mutaciones():
    app=FastAPI();app.include_router(router)
    for dep in (coleccion,coleccion_efectos,coleccion_armas):app.dependency_overrides[dep]=lambda:MagicMock()
    app.dependency_overrides[get_current_admin]=lambda:{'tipo_usuario':2}
    client=TestClient(app);config,_=setup_mesa()
    r=client.post('/api/admin/shooter/simulador',json=config)
    assert r.status_code==200
    config['firma_catalogo']=r.json()['firma_catalogo']
    assert client.post('/api/admin/shooter/simulador',json=config).status_code==200
    config['firma_catalogo']='0'*64
    assert client.post('/api/admin/shooter/simulador',json=config).status_code==409


def test_personalidad_prioriza_combo_y_ataque_solo_en_automatico():
    from app.features.shooter.personalidades import PERSONALIDAD_EJEMPLO

    config, catalogos = setup_mesa()
    cartas, _, _ = catalogos
    combo_id = PERSONALIDAD_EJEMPLO.reglas[0].elegir.valor
    cartas[combo_id] = cartas["cura"].model_copy(update={"id": combo_id})
    config["enemigo"]["cartas"] = ["tiro", "defensa", combo_id]

    def simular():
        return simular_mano(Simulacion.model_validate(config), *catalogos, personalidad=PERSONALIDAD_EJEMPLO)

    inicial = simular()
    config["jugadas"] = [{"jugador": None, "enemigo_automatico": True}] * 2
    assert [c["id"] for c in simular()["final"]["enemigo"]["descarte"]] == [combo_id, "tiro"]
    config["jugadas"] = [{"jugador": None, "enemigo": instancia(inicial, "enemigo", "defensa"),
                         "enemigo_automatico": False}]
    assert [c["id"] for c in simular()["final"]["enemigo"]["descarte"]] == ["defensa"]
