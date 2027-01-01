import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cargarPaginas, prepararCatalogo} from './catalogo.js';
import {request} from './api.js';
const semilla=JSON.parse(readFileSync(new URL('../../../../../scripts/data/shooter_pdf.json',import.meta.url),'utf8'));
const catalogo={cartas:semilla.cartas.filter(f=>f.perfil==='principal').map(f=>({id:f.id,...f.documento})),armas:semilla.armas.map(f=>({id:f.id,...f.documento})),pasivas:[]};

test('al cargar cartas guardadas prepara manos reales y arma compatible',()=>{
    const config=prepararCatalogo(catalogo);
    for(const lado of ['jugador','enemigo']) {
        assert.equal(config[lado].cartas.length,5);
        assert.equal(config[lado].arma_id,'shooter_pdf_v1_arma_rifle');
        assert.equal(config[lado].municion,10);
        assert.ok(config[lado].cartas.every(id=>catalogo.cartas.some(c=>c.id===id&&(!c.grupo_arma||c.grupo_arma==='rifle'))));
    }
});
test('recargar no borra las cartas elegidas, pases ni valores del usuario',()=>{
    const config=prepararCatalogo(catalogo);
    const mano=['shooter_pdf_v1_principal_carga_plus',null,'shooter_pdf_v1_principal_hechizo'];
    config.jugador.cartas=mano.filter(Boolean);config.decisiones=mano;
    config.jugador.vida=55;config.jugador.municion=1;
    const antes=JSON.stringify(config);
    const recargado=prepararCatalogo(catalogo,config);
    assert.deepEqual(recargado.decisiones,mano);
    assert.equal(recargado.jugador.vida,55);assert.equal(recargado.jugador.municion,1);
    assert.equal(JSON.stringify(config),antes);
});
test('no conserva IDs de ejemplo ni cartas eliminadas y no inventa registros vacíos',()=>{
    const config=prepararCatalogo(catalogo,{jugador:{cartas:['cura','no-existe'],arma_id:'rifle'},enemigo:{cartas:[]}});
    assert.ok(config.jugador.cartas.every(id=>catalogo.cartas.some(c=>c.id===id)));
    assert.equal(prepararCatalogo({cartas:[],armas:[]}),null);
});
test('pagina hasta el final sin perder cartas',async()=>{
    const llamadas=[];
    const datos=Array.from({length:101},(_,i)=>({id:String(i)}));
    const result=await cargarPaginas('/cartas',async path=>{llamadas.push(path);return path.includes('skip=0&')?datos.slice(0,100):datos.slice(100);});
    assert.equal(result.length,101);assert.equal(llamadas.length,2);
});
test('se detiene si la API ignora la paginación en lugar de quedar cargando',async()=>{
    const pagina=Array.from({length:100},(_,i)=>({id:String(i)}));let llamadas=0;
    await assert.rejects(cargarPaginas('/cartas',async()=>{llamadas++;return pagina;}),/repitió/);
    assert.equal(llamadas,2);
});
test('una respuesta inválida del catálogo permite terminar la carga con error',async()=>{
    await assert.rejects(cargarPaginas('/cartas',async()=>null),/lista de registros/);
});
test('una solicitud que no responde se cancela y devuelve un error recuperable',async t=>{
    const timer=globalThis.setTimeout;
    globalThis.localStorage=globalThis.sessionStorage={getItem:()=>null};
    t.after(()=>{delete globalThis.localStorage;delete globalThis.sessionStorage;});
    t.mock.method(globalThis,'setTimeout',fn=>timer(fn,5));
    t.mock.method(globalThis,'fetch',(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>{const error=Error('cancelado');error.name='AbortError';reject(error);} )));
    await assert.rejects(request('/simulador'),/Se canceló; podés volver a intentar/);
});
