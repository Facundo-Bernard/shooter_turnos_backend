#!/usr/bin/env python3
"""Carga repetible del contenido definido en Shooter_por_turnos.pdf.

Sin --apply solo valida y muestra el plan. Nunca actualiza ni borra documentos
existentes: los IDs de la semilla y $setOnInsert evitan duplicados y sobreescrituras.
"""
import argparse
import asyncio
import hashlib
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from app.features.shooter.armas import Arma
from app.features.shooter.catalogos_documentos import insertar_catalogo_actual
from app.features.shooter.schemas import Carta, Efecto

DATA = ROOT / 'scripts/data/shooter_pdf.json'
MODELOS = {'armas': ('shooter_armas', Arma), 'efectos': ('shooter_efectos', Efecto),
           'cartas': ('shooter_cartas', Carta)}


def resolver_principal(datos, decisiones):
    """Las únicas cifras no fijadas por el PDF requieren una elección explícita."""
    prefix = 'shooter_pdf_v1_principal_'
    resueltas = []
    for ficha in datos['pendientes']:
        id = ficha['id']
        if id == prefix + 'remedir' and decisiones.get('remedir_base'):
            base = decisiones['remedir_base']
            if base not in ('actual', 'maxima', 'faltante'):
                raise ValueError('Base de Remedir desconocida')
            acciones = [{'accion_id': 'AFECTAR_VIDA', 'parametros': {'objetivo': 'propio',
                'operacion': 'sumar', 'valor': {'tipo': 'variable', 'variable': 'propio.vida_' + base,
                'factor': .5}, 'mitigacion': 'ignorada'}, 'disparador': 'AL_EJECUTAR_CARTA',
                'duracion': 'instantanea'}]
            grupo = None
            nota = 'Base de curación elegida por el operador: vida ' + base + '.'
            ficha['descripcion'] = 'Recupera el 50 % de la vida ' + {'actual':'actual', 'maxima':'máxima', 'faltante':'faltante'}[base] + '.'
        elif id == prefix + 'rifle_cambio_apurado' and decisiones.get('cambio_apurado'):
            modo = decisiones['cambio_apurado']
            if modo not in ('dos-disparos', 'dano-doble'):
                raise ValueError('Interpretación de Cambio apurado desconocida')
            rifle = next(f['id'] for f in datos['armas'] if f['documento']['nombre'] == 'Rifle')
            acciones = [{'accion_id': 'CAMBIAR_ARMA', 'parametros': {'objetivo': 'propio',
                'arma_destino': 'especifica', 'arma_id': rifle, 'alcance': 'equipada'},
                'disparador': 'AL_EJECUTAR_CARTA', 'duracion': 'instantanea'}]
            if modo == 'dano-doble':
                acciones.append({'accion_id': 'AFECTAR_DANO', 'parametros': {'objetivo': 'propio',
                    'tipo': 'final', 'seleccion': 'actual', 'operacion': 'multiplicar',
                    'valor': {'tipo': 'fijo', 'valor': 2}}, 'disparador': 'AL_EJECUTAR_CARTA', 'duracion': 'jugada'})
            acciones.append({'accion_id': 'AFECTAR_DISPAROS', 'parametros': {'objetivo': 'propio',
                'seleccion': 'actual', 'operacion': 'fijar', 'cantidad': {'tipo': 'fijo',
                'valor': 2 if modo == 'dos-disparos' else 1}, 'costo_extra': 'normal'},
                'disparador': 'AL_EJECUTAR_CARTA', 'duracion': 'instantanea'})
            grupo = 'rifle'
            nota = 'Interpretación elegida por el operador: ' + modo + '.'
            ficha['descripcion'] = 'Cambia al rifle y ' + ('dispara 2 balas con su daño base.' if modo == 'dos-disparos' else 'dispara 1 bala con el doble de su daño base.')
        else:
            continue
        datos['cartas'].append({'id': id, 'perfil': 'principal', 'paginas': ficha['paginas'],
            'simulador_compatible': True, 'notas': [nota], 'documento': {'nombre': ficha['nombre'],
            'descripcion': ficha['descripcion'],
            'arte': '', 'categoria': 'utilidad' if grupo is None else 'ofensiva',
            'grupo_arma': grupo, 'requisitos': [], 'acciones': acciones}})
        resueltas.append(id)
    datos['pendientes'] = [f for f in datos['pendientes'] if f['id'] not in resueltas]


def cargar_catalogo(perfil='principal', ruta=DATA, decisiones=None):
    """Valida el conjunto completo antes de permitir una sola escritura."""
    if perfil not in ('principal', 'respaldo', 'todos'):
        raise ValueError('Perfil desconocido')
    datos = json.loads(Path(ruta).read_text(encoding='utf-8'))
    if datos['version'] != 1:
        raise ValueError('Versión de semilla desconocida')
    if decisiones:
        resolver_principal(datos, decisiones)
    documentos, ids = {}, set()
    for grupo, (coleccion, modelo) in MODELOS.items():
        documentos[coleccion] = []
        for ficha in datos[grupo]:
            elegible = grupo == 'armas' or perfil == 'todos' or (
                ficha.get('perfil') == perfil if grupo == 'cartas' else perfil in ficha['perfiles'])
            if not elegible:
                continue
            id = ficha['id']
            if id in ids or not id.startswith('shooter_pdf_v1_'):
                raise ValueError(f'ID duplicado o fuera de la semilla: {id}')
            ids.add(id)
            if not ficha['paginas'] or any(p < 1 or p > datos['fuente']['paginas'] for p in ficha['paginas']):
                raise ValueError(f'Páginas inválidas: {id}')
            documento = modelo.model_validate(ficha['documento']).model_dump()
            documentos[coleccion].append({'_id': id, **documento, 'version': 1})
    armas = {d['_id'] for d in documentos['shooter_armas']}
    efectos = {d['_id'] for d in documentos['shooter_efectos']}
    cartas = {d['_id'] for d in documentos['shooter_cartas']}
    for grupo in ('shooter_cartas', 'shooter_efectos'):
        for documento in documentos[grupo]:
            for accion in documento['acciones']:
                p = accion['parametros']
                for campo, referencias in (('estado_id', efectos), ('arma_id', armas), ('carta_id', cartas)):
                    if campo in p and p[campo] not in referencias:
                        raise ValueError(f"{documento['_id']}: referencia inexistente {p[campo]}")
    pendientes = [f for f in datos['pendientes'] if perfil == 'todos' or f['perfil'] == perfil]
    return datos, documentos, pendientes


def aplicar(db, documentos):
    """Insert-only incluso si otro operador modifica o inserta el mismo ID en paralelo."""
    informe = {'creados': [], 'existentes': [], 'editados_preservados': []}
    for coleccion, lista in documentos.items():
        for documento in lista:
            resultado = db[coleccion].update_one(
                {'_id': documento['_id']}, {'$setOnInsert': documento}, upsert=True)
            if resultado.upserted_id is not None:
                informe['creados'].append(documento['_id'])
            else:
                actual = db[coleccion].find_one({'_id': documento['_id']})
                igual = actual is not None and {
                    k: v for k, v in actual.items() if k != 'version'
                } == {k: v for k, v in documento.items() if k != 'version'}
                informe['existentes' if igual else 'editados_preservados'].append(documento['_id'])
    return informe



def actualizar_descripciones(db, datos):
    """Modifica solo el texto de las 25 cartas principales ya existentes, con control de versión."""
    fichas = [f for f in datos['cartas'] if f['perfil'] == 'principal']
    textos = {f['id']: f['documento']['descripcion'] for f in fichas}
    textos.update({f['id']: f['descripcion'] for f in datos['pendientes'] if f['perfil'] == 'principal'})
    resultado = {'actualizadas': [], 'sin_cambios': [], 'ausentes': [], 'conflictos': []}
    for id, descripcion in textos.items():
        actual = db['shooter_cartas'].find_one({'_id': id})
        if actual is None:
            resultado['ausentes'].append(id)
        elif actual.get('descripcion') == descripcion:
            resultado['sin_cambios'].append(id)
        else:
            cambio = db['shooter_cartas'].update_one({'_id':id, 'version':actual['version']},
                {'$set': {'descripcion':descripcion}, '$inc': {'version':1}})
            resultado['actualizadas' if cambio.matched_count else 'conflictos'].append(id)
    return resultado

def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--perfil', choices=('principal', 'respaldo', 'todos'), default='principal')
    modo = parser.add_mutually_exclusive_group()
    modo.add_argument('--apply', action='store_true', help='Insertar en Mongo; sin esta opción no se conecta')
    modo.add_argument('--dry-run', action='store_true', help='Validar y mostrar el plan (predeterminado)')
    parser.add_argument('--database', default=os.environ.get('SHOOTER_SEED_MONGO_DB'),
                        help='Base destino explícita; obligatoria con --apply')
    parser.add_argument('--uri', default=os.environ.get('SHOOTER_SEED_MONGO_URI', 'mongodb://localhost:27017'),
                        help='URI Mongo; preferir SHOOTER_SEED_MONGO_URI si incluye credenciales')
    parser.add_argument('--verificar-pdf', type=Path, help='Comprobar que el PDF coincide con la fuente de la semilla')
    parser.add_argument('--escenario', type=Path, help='Exportar configuración de una mano de prueba del perfil principal')
    parser.add_argument('--remedir-base', choices=('actual', 'maxima', 'faltante'), help='Decisión explícita para el 50%% de HP de Remedir')
    parser.add_argument('--cambio-apurado', choices=('dos-disparos', 'dano-doble'), help='Decisión explícita para daño básico × 2 de Cambio apurado')
    parser.add_argument('--restaurar-exacto', action='store_true', help='Reemplazar el contenido Shooter de la base destino')
    parser.add_argument('--catalogo-actual', action='store_true', help='Cargar la copia del catálogo local incluido')
    parser.add_argument('--actualizar-descripciones', action='store_true', help='Con --apply actualiza solo descripciones principales existentes, sin insertar cartas ni cambiar acciones')
    parser.add_argument('--estricto', action='store_true', help='Abortar si el perfil contiene definiciones pendientes')
    args = parser.parse_args(argv)
    if args.restaurar_exacto and not (args.apply and args.catalogo_actual):
        parser.error('--restaurar-exacto requiere --apply y --catalogo-actual')
    if args.catalogo_actual and args.actualizar_descripciones:
        parser.error('Elegí un solo modo de carga')
    if args.apply and not args.database:
        parser.error('--apply requiere --database o SHOOTER_SEED_MONGO_DB')
    if args.escenario and args.perfil == 'respaldo':
        parser.error('El escenario de prueba requiere --perfil principal o todos')
    if args.perfil == 'respaldo' and (args.remedir_base or args.cambio_apurado):
        parser.error('Las decisiones de Remedir y Cambio apurado pertenecen al perfil principal')
    try:
        if args.restaurar_exacto:
            with AsyncIOMotorClient(args.uri, serverSelectionTimeoutMS=5000) as cliente:
                resumen = asyncio.run(insertar_catalogo_actual(cliente[args.database], restaurar=True))
            print(json.dumps(resumen, ensure_ascii=False))
            return 0
        datos, documentos, pendientes = cargar_catalogo(args.perfil, decisiones={'remedir_base': args.remedir_base, 'cambio_apurado': args.cambio_apurado})
        if args.verificar_pdf and hashlib.sha256(args.verificar_pdf.read_bytes()).hexdigest() != datos['fuente']['sha256']:
            raise ValueError('El PDF no coincide con la fuente de esta semilla. Revisá los datos antes de cargar.')
        print(f"Fuente: {datos['fuente']['archivo']} · perfil {args.perfil}")
        for coleccion, lista in documentos.items():
            print(f'  {coleccion}: {len(lista)} documentos validados')
        print(f'  Pendientes sin cargar: {len(pendientes)}')
        for ficha in pendientes:
            print(f"    - {ficha['nombre']} (p. {', '.join(map(str, ficha['paginas']))}): {ficha['motivo']}")
        if args.estricto and pendientes:
            raise ValueError('Hay definiciones pendientes. No se escribió ningún documento.')
        if args.apply:
            with MongoClient(args.uri, serverSelectionTimeoutMS=5000) as cliente:
                cliente.admin.command('ping')
                if args.catalogo_actual:
                    ruta_actual = ROOT / 'scripts/data/shooter_catalogo_actual.json'
                    contenido = json.loads(ruta_actual.read_text(encoding='utf-8'))
                    informe = aplicar(cliente[args.database], contenido)
                else:
                    informe = (actualizar_descripciones(cliente[args.database], datos) if args.actualizar_descripciones else aplicar(cliente[args.database], documentos))
            print('Carga completada: ' + ', '.join(f'{k}={len(v)}' for k, v in informe.items()))
            for id in informe.get('editados_preservados', []):
                print(f'  Preservado sin sobrescribir: {id}')
        else:
            print('Validación terminada. No se conectó a Mongo ni se escribió en la base.')
        if args.escenario:
            args.escenario.write_text(json.dumps(datos['escenario_prueba'], ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            print(f'Escenario de prueba exportado a {args.escenario}')
        return 0
    except (ValueError, OSError, KeyError) as error:
        print(f'No se pudo completar la carga: {error}', file=sys.stderr)
        return 2
    except PyMongoError:
        # No incluir excepciones de conexión que puedan contener URIs con credenciales.
        print('Falló la conexión o escritura en Mongo. La carga puede haber quedado parcial; '
              'se puede volver a ejecutar sin duplicar ni sobrescribir documentos.', file=sys.stderr)
        return 3


if __name__ == '__main__':
    raise SystemExit(main())
