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
