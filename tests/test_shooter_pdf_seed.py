"""La semilla conserva la fuente, referencias y ediciones de los operadores."""
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import patch

import pytest

from scripts.seed_shooter_pdf import aplicar, cargar_catalogo, main
from app.features.shooter.simulacion import Simulacion, simular_mano
from app.features.shooter.schemas import CartaResultado, EfectoResultado
from app.features.shooter.armas import ArmaResultado

pytestmark = pytest.mark.unit


class Collection:
    def __init__(self):
        self.documents = {}

    def update_one(self, query, update, upsert):
        assert upsert and set(update) == {'$setOnInsert'}
        id = query['_id']
        nuevo = id not in self.documents
        if nuevo:
            self.documents[id] = deepcopy(update['$setOnInsert'])
        return SimpleNamespace(upserted_id=id if nuevo else None)

    def find_one(self, query):
        return deepcopy(self.documents.get(query['_id']))


class Database(dict):
    def __missing__(self, key):
        self[key] = Collection()
        return self[key]


def test_cobertura_completa_sin_mezclar_balances():
    datos, todos, pendientes = cargar_catalogo('todos')
    assert len(datos['cartas']) == 46 and len(pendientes) == 12
    for perfil in ('principal', 'respaldo'):
        _, documentos, sin_definir = cargar_catalogo(perfil)
        assert len(documentos['shooter_cartas']) == 23
        assert all(perfil in d['_id'] for d in documentos['shooter_cartas'])
        assert len(sin_definir) == (2 if perfil == 'principal' else 10)
    assert len(todos['shooter_cartas']) == 46
    assert {d['nombre']: (d['dano_base'], d['balas_base']) for d in todos['shooter_armas']} == {
        'Rifle': (10, 10), 'Escopeta': (100, 3), 'Pistola': (30, 6)}
    assert len({d['_id'] for lista in todos.values() for d in lista}) == sum(map(len, todos.values()))


def test_carga_idempotente_preserva_ediciones_y_version():
    _, documentos, _ = cargar_catalogo()
    db = Database()
    primero = aplicar(db, documentos)
    assert len(primero['creados']) == 27
    segundo = aplicar(db, documentos)
    assert not segundo['creados'] and len(segundo['existentes']) == 27
    id = documentos['shooter_cartas'][0]['_id']
    db['shooter_cartas'].documents[id]['nombre'] = 'Edición manual'
    db['shooter_cartas'].documents[id]['version'] = 8
    tercero = aplicar(db, documentos)
    assert tercero['editados_preservados'] == [id]
    assert db['shooter_cartas'].documents[id]['nombre'] == 'Edición manual'
    assert db['shooter_cartas'].documents[id]['version'] == 8


def test_dry_run_y_estricto_no_abren_conexion(capsys):
    with patch('scripts.seed_shooter_pdf.MongoClient') as client:
        assert main(['--dry-run']) == 0
        assert main(['--estricto', '--database', 'test', '--apply']) == 2
        client.assert_not_called()
    assert 'No se escribió ningún documento' in capsys.readouterr().err


def test_catalogo_actual_carga_items_solo_al_aplicar_y_preserva_ediciones(capsys):
    db = Database()
    opciones = ['--catalogo-actual']
    with patch('scripts.seed_shooter_pdf.MongoClient') as client:
        assert main(opciones + ['--dry-run']) == 0
        client.assert_not_called()
        assert 'shooter_items: 14 documentos validados' in capsys.readouterr().out
        client.return_value.__enter__.return_value.__getitem__.return_value = db
        argumentos = opciones + ['--apply', '--database', 'test']
        assert main(argumentos) == 0
        items = db['shooter_items'].documents
        assert len(items) == 14
        assert items['item_cofre']['idacciones'] == []
        mochila = items['item_espacios_extra']
        assert mochila['idacciones'] == ['ESPACIOS_EXTRA']
        mochila['parametros']['ESPACIOS_EXTRA']['cantidad'] = 3
        assert main(argumentos) == 0
        assert len(items) == 14
        assert mochila['parametros']['ESPACIOS_EXTRA']['cantidad'] == 3


def test_base_destino_debe_ser_explicita(monkeypatch):
    monkeypatch.delenv('SHOOTER_SEED_MONGO_DB', raising=False)
    with pytest.raises(SystemExit):
        main(['--apply'])


def modelos():
    datos, documentos, _ = cargar_catalogo('todos')
    def convertir(lista, modelo):
        return {d['_id']: modelo(id=d['_id'], **{k:v for k,v in d.items() if k != '_id'}) for d in lista}
    return datos, convertir(documentos['shooter_cartas'], CartaResultado), convertir(documentos['shooter_armas'], ArmaResultado), convertir(documentos['shooter_efectos'], EfectoResultado)


def test_escenario_inicial_jugable_sin_inventar_mazo_canonico():
    datos, cartas, armas, efectos = modelos()
    result = simular_mano(Simulacion.model_validate(datos['escenario_prueba']), cartas, armas, efectos)
    assert result['resultado'] in ('mano_finalizada', 'victoria', 'derrota', 'empate')
    assert result['turnos'] > 0


def test_cartas_marcadas_compatibles_no_fallan_en_el_motor():
    datos, cartas, armas, efectos = modelos()
    basicos = {'rifle':'rifle_basico','escopeta':'escopeta_fuerte','pistola':'pistola_basico'}
    for ficha in datos['cartas']:
        if not ficha['simulador_compatible']:
            continue
        gun = ficha['documento']['grupo_arma'] or 'rifle'
        siguiente = 'shooter_pdf_v1_principal_' + basicos[gun]
        mano = [ficha['id'], siguiente]
        if ficha['id'].endswith('_generador'):
            mano = [siguiente, ficha['id'], siguiente]
        lado = {'arma_id':'shooter_pdf_v1_arma_' + gun, 'cartas':mano, 'vida_maxima':1000, 'vida':500}
        request = Simulacion.model_validate({'jugador':lado, 'enemigo':{**lado, 'cartas':[]}, 'semilla':42})
        resultado = simular_mano(request, cartas, armas, efectos)
        assert resultado['turnos'] > 0, ficha['id']


@pytest.mark.parametrize('base', ['actual', 'maxima', 'faltante'])
@pytest.mark.parametrize('modo', ['dos-disparos', 'dano-doble'])
def test_principal_completo_con_decisiones_explicitas(base, modo):
    _, documentos, pendientes = cargar_catalogo(decisiones={'remedir_base': base, 'cambio_apurado': modo})
    assert not pendientes
    assert len(documentos['shooter_cartas']) == 25
    remedir = next(c for c in documentos['shooter_cartas'] if c['nombre'] == 'Remedir')
    assert remedir['acciones'][0]['parametros']['valor']['variable'] == 'propio.vida_' + base


@pytest.mark.parametrize('id,gun,danio', [
    ('principal_rifle_basico', 'rifle', 30),
    ('principal_rifle_cadera', 'rifle', 30),
    ('principal_rifle_apuntado', 'rifle', 20),
    ('principal_escopeta_rafaga', 'escopeta', 150),
    ('principal_escopeta_frenetico', 'escopeta', 75),
    ('principal_pistola_basico', 'pistola', 60),
    ('respaldo_rifle_rafaga', 'rifle', 25),
])
def test_cifras_del_pdf_y_limite_del_cargador(id, gun, danio):
    _, cartas, armas, efectos = modelos()
    lado = {'arma_id': 'shooter_pdf_v1_arma_' + gun, 'cartas': ['shooter_pdf_v1_' + id],
            'vida_maxima': 1000, 'vida': 1000}
    result = simular_mano(Simulacion.model_validate({'jugador':lado, 'enemigo':{**lado,'cartas':[]}}), cartas, armas, efectos)
    assert result['final']['enemigo']['vida'] == 1000 - danio



def test_recarga_rapida_y_combo_multiplican_la_rafaga_antes_del_limite_de_municion():
    _, cartas, armas, efectos = modelos()
    prefijo = "shooter_pdf_v1_principal_"
    id_arma = "shooter_pdf_v1_arma_pistola"
    mano = [prefijo + id for id in ("combo", "recarga_rapida", "pistola_vaciar")]
    solicitud = Simulacion.model_validate({
        "semilla": 42, "cambio_arma_automatico": True,
        "jugador": {"cartas": mano, "arma_id": id_arma, "municion": 1},
        "enemigo": {"cartas": [], "arma_id": id_arma, "vida_maxima": 1000},
    })
    resultado = simular_mano(solicitud, cartas, armas, efectos)
    rafaga, = [r for paso in resultado["pasos"] for r in paso.get("rafagas", [])]
    assert rafaga["disparos_base"] == 6
    assert [ajuste["operacion"] for ajuste in rafaga["ajustes_disparos"]] == ["multiplicar", "multiplicar"]
    assert rafaga["solicitados"] == 24
    assert len(rafaga["balas"]) == rafaga["municion_antes"] == 6
    assert rafaga["municion_despues"] == 0


def test_disparo_medido_recarga_despues_de_disparar_lo_disponible():
    _, cartas, armas, efectos = modelos()
    arma = "shooter_pdf_v1_arma_pistola"
    for municion in (0, 1, 2):
        solicitud = Simulacion.model_validate({
            "jugador": {"cartas": ["shooter_pdf_v1_principal_pistola_medido"], "arma_id": arma, "municion": municion},
            "enemigo": {"cartas": [], "arma_id": arma},
        })
        resultado = simular_mano(solicitud, cartas, armas, efectos)
        rafaga, = [r for paso in resultado["pasos"] for r in paso.get("rafagas", [])]
        assert rafaga["solicitados"] == 3
        assert len(rafaga["balas"]) == municion
        assert rafaga["municion_despues"] == 0
        assert resultado["final"]["jugador"]["municion"] == 6


def test_elimina_bala_es_temporal_y_no_afecta_la_ofensiva_del_turno_actual():
    _, cartas, armas, efectos = modelos()
    prefijo = "shooter_pdf_v1_principal_"
    arma = "shooter_pdf_v1_arma_rifle"
    solicitud = Simulacion.model_validate({
        "jugador": {"cartas": [prefijo + "elimina_bala"], "arma_id": arma},
        "enemigo": {"cartas": [prefijo + "rifle_basico"] * 3, "arma_id": arma},
    })
    resultado = simular_mano(solicitud, cartas, armas, efectos)
    assert [r["solicitados"] for paso in resultado["pasos"] for r in paso.get("rafagas", [])] == [3, 2, 3]


@pytest.mark.parametrize(("carta_rival", "dano_segundo_turno"), [("rifle_basico", 20), ("recargar", 10)])
def test_gambito_mira_la_carta_revelada_solo_en_el_turno_siguiente(carta_rival, dano_segundo_turno):
    _, cartas, armas, efectos = modelos()
    prefijo = "shooter_pdf_v1_principal_"
    arma = "shooter_pdf_v1_arma_rifle"
    solicitud = Simulacion.model_validate({
        "interactiva": True,
        "jugador": {"cartas": [prefijo + "gambito", prefijo + "rifle_basico", prefijo + "rifle_basico"], "arma_id": arma},
        "enemigo": {"cartas": [prefijo + "rifle_basico", prefijo + carta_rival, prefijo + "rifle_basico"], "arma_id": arma},
        "jugadas": [{"jugador": "c1", "enemigo": "c4", "enemigo_automatico": False},
                    {"jugador": "c2", "enemigo": "c5", "enemigo_automatico": False},
                    {"jugador": "c3", "enemigo": "c6", "enemigo_automatico": False}],
    })
    resultado = simular_mano(solicitud, cartas, armas, efectos)
    assert [[b["dano_bruto"] for b in r["balas"]] for paso in resultado["pasos"] for r in paso.get("rafagas", [])
            if r["actor"] == "jugador"] == [[dano_segundo_turno] * 3, [10, 10, 10]]



def test_magia_blanca_resta_disparos_y_conserva_la_capacidad():
    _, cartas, armas, efectos = modelos()
    prefijo = "shooter_pdf_v1_principal_"
    arma = "shooter_pdf_v1_arma_rifle"
    solicitud = Simulacion.model_validate({
        "jugador": {"cartas": [prefijo + "magia_blanca", prefijo + "rifle_basico"], "arma_id": arma},
        "enemigo": {"cartas": [], "arma_id": arma},
    })
    resultado = simular_mano(solicitud, cartas, armas, efectos)
    rafaga, = [r for paso in resultado["pasos"] for r in paso.get("rafagas", [])]
    assert (rafaga["disparos_base"], rafaga["solicitados"], rafaga["capacidad"]) == (3, 1, 10)
    assert rafaga["balas"][0]["dano_bruto"] == 15
