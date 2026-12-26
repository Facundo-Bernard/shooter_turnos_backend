"""El grafo construido en el panel es el que ejecuta el combate."""
from copy import deepcopy
from unittest.mock import MagicMock, AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.dependencies import get_current_admin
from app.features.shooter.simulacion import Simulacion, simular_mano
from app.features.shooter.simulacion_grafo import GRAFO, Grafo
from app.features.shooter.simulacion_ejemplo import ejemplo
from app.features.shooter.router import router, coleccion_grafos

pytestmark = pytest.mark.unit


def ejecutar(grafo):
    datos = ejemplo()
    config = datos['configuracion']
    config['grafo'] = grafo
    return simular_mano(Simulacion.model_validate(config), {c.id:c for c in datos['cartas']},
                        {a.id:a for a in datos['armas']}, {})


def test_ids_editables_no_cambian_las_operaciones_del_motor():
    grafo = deepcopy(GRAFO)
    grafo['inicio'] = 'nuevo_' + grafo['inicio']
    for n in grafo['nodos']:
        n['id'] = 'nuevo_' + n['id']
    for a in grafo['aristas']:
        a['desde'], a['hasta'] = 'nuevo_' + a['desde'], 'nuevo_' + a['hasta']
    result = ejecutar(grafo)
    base = ejecutar(GRAFO)
    assert result['final'] == base['final']
    assert all(p['nodo'].startswith('nuevo_') for p in result['pasos'])


def grafo_con_accion():
    grafo = deepcopy(GRAFO)
    grafo['nodos'].append({'id':'curacion_extra','etiqueta':'Curación adicional','operacion':'accion',
        'parametros':{'actor':'jugador','accion':{'accion_id':'AFECTAR_VIDA','disparador':'AL_EJECUTAR_CARTA',
            'duracion':'instantanea','parametros':{'objetivo':'propio','operacion':'sumar',
                'valor':{'tipo':'fijo','valor':7},'mitigacion':'ignorada'}}}})
    next(a for a in grafo['aristas'] if a['desde']=='iniciar_mano' and a['rama']=='Con cartas')['hasta']='curacion_extra'
    grafo['aristas'].append({'desde':'curacion_extra','hasta':'iniciar_turno','rama':None})
    return grafo


def test_nodo_agregado_cambia_el_resultado_real():
    result = ejecutar(grafo_con_accion())
    assert result['final']['jugador']['vida'] == ejecutar(GRAFO)['final']['jugador']['vida'] + 7
    assert any(p['nodo']=='curacion_extra' for p in result['pasos'])


def test_condicion_elige_su_rama_en_el_servidor():
    grafo=grafo_con_accion()
    grafo['nodos'].append({'id':'control','etiqueta':'¿Vida baja?','operacion':'condicion',
        'parametros':{'actor':'jugador','condicion':{'variable':'propio.vida_actual','comparador':'menor','valor':80}}})
    next(a for a in grafo['aristas'] if a['hasta']=='curacion_extra')['hasta']='control'
    grafo['aristas'] += [{'desde':'control','hasta':'curacion_extra','rama':'Sí'}, {'desde':'control','hasta':'iniciar_turno','rama':'No'}]
    result=ejecutar(grafo)
    assert next(p for p in result['pasos'] if p['nodo']=='control')['rama']=='Sí'


@pytest.mark.parametrize('mutacion', ['destino','duplicado','operacion','sin_final','salida'])
def test_estructura_invalida_no_se_guarda_ni_ejecuta(mutacion):
    g=deepcopy(GRAFO)
    if mutacion=='destino': g['aristas'][0]['hasta']='no-existe'
    elif mutacion=='duplicado': g['nodos'].append(g['nodos'][0])
    elif mutacion=='operacion': g['nodos'][0]['operacion']='codigo_arbitrario'
    elif mutacion=='salida': g['aristas'].pop(0)
    else:
        for a in g['aristas']:
            if a['hasta'] in ['resultado','mano_finalizada','sin_jugadas']: a['hasta']='iniciar_mano'
    with pytest.raises(ValidationError): Grafo.model_validate(g)


def test_grafo_fuera_de_orden_falla_explicito_sin_error_500():
    g=deepcopy(GRAFO)
    g['inicio']='defensas'
    with pytest.raises(ValueError, match='paso previo'):
        ejecutar(g)


def test_guardado_versionado_y_conflicto():
    app=FastAPI(); app.include_router(router)
    store=MagicMock();store.insert_one=AsyncMock();store.find_one_and_update=AsyncMock(return_value=None)
    store.find_one=AsyncMock(return_value={'_id':'g'})
    app.dependency_overrides[coleccion_grafos]=lambda:store
    client=TestClient(app)
    assert client.get('/api/admin/shooter/simulador/operaciones').status_code==401
    app.dependency_overrides[get_current_admin]=lambda:{'tipo_usuario':2}
    assert client.post('/api/admin/shooter/simulador/validar',json={'grafo':GRAFO}).json()=={'valido':True}
    data={'nombre':'Grafo de prueba','grafo':GRAFO}
    r=client.post('/api/admin/shooter/simulador/grafos',json=data)
    assert r.status_code==201 and r.json()['version']==1
    assert client.put('/api/admin/shooter/simulador/grafos/g',json={**data,'version':1}).status_code==409
    store.find_one.return_value=None
    assert client.put('/api/admin/shooter/simulador/grafos/g',json={**data,'version':1}).status_code==404
