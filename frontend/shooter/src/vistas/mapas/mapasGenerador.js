export const indice = (point, size) => point.y * size + point.x;
export const coordenadas = (index, size) => ({x: index % size, y: Math.floor(index / size)});

function mezclar(valores, azar) {
    const copia = valores.slice();
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(azar() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
}

export function caminoPrincipal(grid) {
    return grid.flat().flatMap((tipo, i) => ['white', 'start', 'end'].includes(tipo) ? [i] : []);
}

function planificarEnsanches({size, grid, links, disponible}, azar) {
    const transitable = tipo => tipo === 'white' || tipo === 'gray';
    const cruces = grid.flat().flatMap((tipo, celda) => transitable(tipo) && links[celda].length >= 3 ? [celda] : []);
    const ocupadas = new Set();
    const ensanches = [];
    for (const celda of mezclar(cruces, azar)) {
        if (ocupadas.has(celda)) continue;
        const {x, y} = coordenadas(celda, size);
        const tipo = grid[y][x];
        const horizontales = links[celda].filter(p => p.y === y);
        const verticales = links[celda].filter(p => p.x === x);
        const opciones = horizontales.flatMap(a => verticales.flatMap(b => {
            const esquina = {x: a.x, y: b.y};
            const diagonal = indice(esquina, size);
            const celdas = [celda, indice(a, size), indice(b, size), diagonal];
            if (celdas.some(i => ocupadas.has(i)) || ![a, b].every(p => transitable(grid[p.y][p.x]))) return [];
            const colorEsquina = grid[esquina.y][esquina.x];
            const utilizable = colorEsquina === 'empty' ? disponible(esquina) : transitable(colorEsquina) &&
                [a, b].some(p => links[indice(p, size)].some(q => indice(q, size) === diagonal));
            if (!utilizable) return [];
            return [{a, b, esquina, celdas}];
        }));
        if (!opciones.length) continue;
        const {a, b, esquina, celdas} = opciones[Math.floor(azar() * opciones.length)];
        const colorEsquina = tipo === 'white' && [a, b].some(p => grid[p.y][p.x] === 'white') ? 'white' : 'gray';
        ensanches.push({celda, celdas, a, b, esquina, colorEsquina, tirada: azar() * 100});
        celdas.forEach(i => ocupadas.add(i));
    }
    return ensanches;
}

function contarRutas({links, size, entry, exit, caminos}, limite = 1000, limiteNodos = 200000) {
    const inicio = indice(entry, size), meta = indice(exit, size);
    const visitadas = new Set([inicio]);
    let rutas = 0, nodos = 0;
    function recorrer(celda) {
        if (celda === meta) {
            rutas++;
            return;
        }
        for (const punto of links[celda]) {
            if (rutas >= limite || ++nodos > limiteNodos) return;
            const siguiente = indice(punto, size);
            if (visitadas.has(siguiente)) continue;
            visitadas.add(siguiente);
            recorrer(siguiente);
            visitadas.delete(siguiente);
        }
    }
    recorrer(inicio);
    return rutas >= limite || nodos > limiteNodos ? Math.max(rutas, caminos) + '+' : String(rutas);
}

export function aplicarEnsanches(base, porcentaje) {
    const {size, entry, exit, caminos, ramas, reconexiones, longitud, planEnsanches} = base;
    const activos = planEnsanches.filter(ensanche => ensanche.tirada < porcentaje);
    const grid = activos.length ? base.grid.map(fila => fila.slice()) : base.grid;
    const links = activos.length ? base.links.map(vecinos => vecinos.slice()) : base.links;
    for (const {a, b, esquina, colorEsquina} of activos) {
        if (grid[esquina.y][esquina.x] === 'empty') grid[esquina.y][esquina.x] = colorEsquina;
        const idEsquina = indice(esquina, size);
        for (const punto of [a, b]) {
            const id = indice(punto, size);
            if (links[id].some(vecino => indice(vecino, size) === idEsquina)) continue;
            links[id].push(esquina);
            links[idEsquina].push(punto);
        }
    }
    const extremos = grid.flat().filter((tipo, i) => tipo === 'gray' && links[i].length === 1).length;
    return {grid, links, ensanches: activos.map(({celda, celdas}) => ({celda, celdas})),
        stats: [caminos, ramas, reconexiones, extremos, longitud, contarRutas({links, size, entry, exit, caminos})]};
}

function vecinosPermitidos(tipo) {
    if (tipo.vecinos != null) return tipo.vecinos;
    if (tipo.intersecciones === 'solo') return ['t', 'cruce'];
    if (tipo.intersecciones === 'excluidas') return ['callejon', 'recta', 'esquina'];
    return [];
}

function patronVecinos(celda, size, links) {
    const {x, y} = coordenadas(celda, size);
    return [-1, 0, 1].map(dy => [-1, 0, 1].map(dx => {
        if (!dx && !dy) return true;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= size || ny < 0 || ny >= size) return false;
        if (dx && dy) return links[ny * size + nx].length > 0;
        return links[celda].some(p => p.x === nx && p.y === ny);
    }));
}

function formaVecinos([[, norte], [oeste, , este], [, sur]]) {
    const cantidad = Number(norte) + Number(sur) + Number(oeste) + Number(este);
    if (cantidad === 4) return 'cruce';
    if (cantidad === 3) return 't';
    if (cantidad === 2) return norte === sur ? 'recta' : 'esquina';
    if (cantidad === 1) return 'callejon';
    return null;
}

function bloquesHabitacion(celda, size, grid, links, patron) {
    const {x, y} = coordenadas(celda, size);
    const bloques = [];
    for (const dy of [-1, 1]) for (const dx of [-1, 1]) {
        const fila = y + dy, columna = x + dx;
        if (fila < 0 || fila >= size || columna < 0 || columna >= size) continue;
        const esquina = Math.min(y, fila) * size + Math.min(x, columna);
        const celdas = [esquina, esquina + 1, esquina + size, esquina + size + 1];
        if (!celdas.every(i => ['white', 'gray'].includes(grid[Math.floor(i / size)][i % size]))) continue;
        const pendientes = [celda];
        for (const actual of pendientes) {
            for (const punto of links[actual]) {
                const otra = indice(punto, size);
                if (celdas.includes(otra) && !pendientes.includes(otra)) pendientes.push(otra);
            }
        }
        if (pendientes.length !== 4) continue;
        const marcas = [patron?.[1 + dy]?.[1], patron?.[1]?.[1 + dx], patron?.[1 + dy]?.[1 + dx]];
        bloques.push({celdas, prioridad: marcas.filter(valor => valor === true).length});
    }
    return bloques.sort((a, b) => b.prioridad - a.prioridad).map(bloque => bloque.celdas);
}

export function generarHabitaciones({grid, links, size, tipos_habitacion, ensanches = []}, azar = Math.random) {
    if (!tipos_habitacion?.some(tipo => tipo.probabilidad && tipo.maximo)) return [];
    const pendientes = caminoPrincipal(grid);
    const distancias = new Map(pendientes.map(celda => [celda, 0]));
    for (const celda of pendientes) {
        for (const punto of links[celda]) {
            const otra = indice(punto, size);
            if (distancias.has(otra)) continue;
            distancias.set(otra, distancias.get(celda) + 1);
            pendientes.push(otra);
        }
    }

    const colores = grid.flat();
    const candidatas = pendientes.filter(celda => ['gray', 'white'].includes(colores[celda]))
        .map(celda => {
            const patron = patronVecinos(celda, size, links);
            return {celda, profundidad: distancias.get(celda), patron, forma: formaVecinos(patron)};
        });
    const reglas = tipos_habitacion.flatMap((regla, tipo) => {
        if (!regla.probabilidad || !regla.maximo) return [];
        const finalPasillo = regla.ubicacion === 'final_pasillo';
        const formas = vecinosPermitidos(regla);
        const coincide = regla.patron_vecinos
            ? ({patron}) => regla.patron_vecinos.every((fila, y) =>
                fila.every((valor, x) => valor === null || valor === patron[y][x]))
            : ({forma}) => !formas.length || formas.includes(forma);
        const compatibles = candidatas.flatMap(candidata => {
            const {celda} = candidata;
            const interseccionPrincipal = !finalPasillo && regla.incluir_intersecciones_principales && colores[celda] === 'white'
                && links[celda].length >= 3;
            if ((finalPasillo && colores[celda] !== 'gray') ||
                (candidata.profundidad < regla.profundidad_minima && !interseccionPrincipal)
                || !coincide(candidata)) return [];
            const bloques = regla.unir_2x2 ? bloquesHabitacion(celda, size, grid, links, regla.patron_vecinos)
                : (colores[celda] === 'gray' || interseccionPrincipal) ? [[celda]] : [];
            const elegibles = finalPasillo ? bloques.filter(bloque => {
                if (!bloque.every(interior => colores[interior] === 'gray')) return false;
                const salidas = bloque.flatMap(interior => links[interior])
                    .filter(punto => !bloque.includes(indice(punto, size)));
                return salidas.length === 1;
            }) : bloques;
            return elegibles.length ? [{...candidata, bloques: elegibles}] : [];
        });
        return [{...regla, tipo, compatibles}];
    });
    const habitaciones = [];
    const ocupadas = new Set(ensanches.flatMap(ensanche => ensanche.celdas));
    for (const regla of mezclar(reglas, azar).sort((a, b) => a.compatibles.length - b.compatibles.length)) {
        let restantes = regla.maximo;
        for (const {celda, profundidad, bloques} of mezclar(regla.compatibles, azar)) {
            if (!restantes) break;
            const celdas = bloques.find(bloque => bloque.every(i => !ocupadas.has(i)));
            if (!celdas || azar() * 100 >= regla.probabilidad) continue;
            habitaciones.push({celda, tipo: regla.tipo, profundidad, ...(regla.unir_2x2 && {celdas})});
            celdas.forEach(i => ocupadas.add(i));
            restantes--;
        }
    }
    return habitaciones;
}

export function generarMapa({size, mask, chance, parametros, entry, exit, pinnedSize}, roll = false, azar = Math.random) {
    const {whitePaths: requested, separation: minSeparation, gap, spread, turns: turnProbability,
        variation, branches: desired, branchLength, reconnect, autoPoints, relocate} = parametros;
    let grid, allowed, generatedPaths, branchCount, reconnectCount, spreadInfo, turnInfo;
    const index = p => indice(p, size);
    const point = i => coordenadas(i, size);
    const can = p => inside(p) && !!allowed[index(p)];
    const same = (a, b) => a.x === b.x && a.y === b.y;
    const inside = p => p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
    const neighbors = p => [{x:p.x+1,y:p.y},{x:p.x-1,y:p.y},{x:p.x,y:p.y+1},{x:p.x,y:p.y-1}].filter(inside);
    const shuffle = array => mezclar(array, azar);

    // En cada diagonal x+y=t, las rutas avanzan en paralelo.
    // Al tocar los bordes comparten un tronco de entrada o salida.
    function createWhitePaths(requested, separation, variation) {
        const w = Math.abs(exit.x-entry.x), h = Math.abs(exit.y-entry.y);
        const sx = Math.sign(exit.x-entry.x), sy = Math.sign(exit.y-entry.y);
        const capacity = Math.min(w,h);
        const count = Math.min(requested, 1 + Math.floor(capacity / separation));
        const gaps = Array(count-1).fill(separation);
        let spare = capacity - separation*gaps.length;
        for (const i of shuffle(gaps.map((_,i)=>i))) {
            if (spare && azar()*100 < spread) {
                gaps[i]++;
                spare--;
            }
        }
        const offsets = [0];
        for (const gap of gaps) offsets.push(offsets[offsets.length-1]+gap);
        spreadInfo = gaps.length
            ? `Separaciones extra aplicadas en ${gaps.filter(g=>g>separation).length} de ${gaps.length} pares.`
            : "Se necesitan al menos dos caminos.";
        const first = Math.round(spare * (0.5 + (azar() - 0.5) * variation / 100));
        const paths = Array.from({length:count}, () => []);
        const turnChance = turnProbability / 100;
        const columns = Array(count).fill(0);
        const horizontal = Array(count).fill(null);
        const turns = Array(count).fill(0);
        const span = offsets[count-1];
        for (let t = 0; t <= w+h; t++) {
            const remaining = (t <= h ? h : w+h) - t + 1;
            // En la segunda mitad, el borde de salida reÃºne las rutas.
            const goal = t <= h ? first : w-span;
            paths.forEach((path,i) => {
                const previous = path[t-1];
                if (previous) {
                    const needed = goal-columns[i];
                    const mustAdvance = needed === remaining || (i>0 && columns[i]<columns[i-1]);
                    let moveX = horizontal[i];
                    if (mustAdvance) moveX = true;
                    else if (!needed) moveX = false;
                    else if (moveX === null) moveX = azar() < needed/remaining;
                    else if (azar() < turnChance) moveX = !moveX;
                    if (moveX) columns[i]++;
                }
                const col = Math.max(0,t-h,Math.min(w,t,columns[i]+offsets[i]));
                const point = {x:entry.x+sx*col,y:entry.y+sy*(t-col)};
                if (previous) {
                    const movedX = point.x !== previous.x;
                    if (horizontal[i] !== null && horizontal[i] !== movedX) turns[i]++;
                    horizontal[i] = movedX;
                }
                path.push(point);
            });
        }
        turnInfo = "Giros por camino: " + turns.join(" Â· ");
        return paths;
    }

    // SÃ³lo hay paso entre celdas unidas explÃ­citamente.
    let links;
    const passages = p => links[p.y*size+p.x];
    function connect(a,b) {
        if (passages(a).some(p => same(p,b))) return;
        passages(a).push(b);
        passages(b).push(a);
    }

    // Dos barridos sobre una componente dan extremos alejados y conectados.
    function flood(start,seen=new Uint8Array(size*size)){
        if(!can(start))return [];
        const queue=[start];
        seen[index(start)]=1;
        for(let i=0;i<queue.length;i++){
            for(const p of neighbors(queue[i])){
                if(can(p)&&!seen[index(p)]){seen[index(p)]=1;queue.push(p)}
            }
        }
        return queue;
    }
    function pickConnected(randomize){
        const seen=new Uint8Array(size*size);
        let largest=[];
        for(let i=0;i<allowed.length;i++){
            if(!allowed[i]||seen[i])continue;
            const group=flood(point(i),seen);
            if(group.length>largest.length)largest=group;
        }
        if(largest.length<2){if(!inside(entry)||!inside(exit)){entry={x:0,y:0};exit={x:size-1,y:size-1}}return false;}
        const sample=a=>a[Math.floor(azar()*a.length)];
        if(randomize){
            let best=-1;
            for(let i=0;i<32;i++){
                const a=sample(largest),b=sample(largest);
                const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
                const score=dx+dy+Math.min(dx,dy)*2;
                if(score>best&&!same(a,b)){entry=a;exit=b;best=score}
            }
            if(best>0)return true;
        }
        entry=flood(largest[0]).at(-1);
        exit=flood(entry).at(-1);
        return true;
    }

    function initializeGrid() {
        links = Array.from({length:size*size}, () => []);
        grid = Array.from({length:size}, () => Array(size).fill("empty"));
        if (roll || autoPoints || (pinnedSize && pinnedSize !== size)) {
            pickConnected(true);
            pinnedSize=size;
        } else if (!pinnedSize) {
            entry = {x:0,y:0};
            exit = {x:size-1,y:size-1};
        }
    }
    function markWhitePaths(paths) {
        for (const path of paths) {
            for (let i=1; i<path.length; i++) connect(path[i-1],path[i]);
            for (const p of path) grid[p.y][p.x] = "white";
        }
        grid[entry.y][entry.x] = "start";
        grid[exit.y][exit.x] = "end";
    }

    function generateBranches(amount, maxLength, reconnectChance) {
        const empty = p => can(p) && grid[p.y][p.x] === "empty";
        const cells = grid.flatMap((row,y) => row.map((_,x) => ({x,y})));
        let free = cells.filter(empty).length;
        branchCount = reconnectCount = 0;
        const origins = new Set();
        function refresh(p) {
            const id = p.y*size+p.x;
            if (passages(p).length === 2 && !same(p,entry) && !same(p,exit)
                && neighbors(p).some(empty)) origins.add(id);
            else origins.delete(id);
        }
        cells.forEach(refresh);

        // Identificar las rutas que pasan por cada celda, incluidos los tramos comunes.
        const owners = new Uint16Array(size*size);
        const owner = p => owners[p.y*size+p.x];
        generatedPaths.forEach((path,i) => path.forEach(p => owners[p.y*size+p.x] |= 1<<i));

        // Priorizar puentes cortos entre rutas distintas.
        function bridge(ids,limit) {
            if (generatedPaths.length < 2) return null;
            for (const id of ids) {
                const origin = cells[id];
                if (!owner(origin)) continue;
                for (const first of shuffle(neighbors(origin))) {
                    const dx = first.x-origin.x, dy = first.y-origin.y;
                    const trail = [];
                    let q = first;
                    while (inside(q) && empty(q) && trail.length < limit) {
                        trail.push(q);
                        q = {x:q.x+dx,y:q.y+dy};
                    }
                    if (trail.length && inside(q) && owner(q) && !(owner(q)&owner(origin)))
                        return {origin,trail,end:q};
                }
            }
            return null;
        }
        while (branchCount < amount && origins.size) {
            const pending = amount-branchCount;
            // Reservar espacio para las siguientes ramas y crear nuevos cruces.
            const budget = Math.min(maxLength,Math.max(1,free-pending+1));
            const limit = Math.min(budget,Math.ceil(1.55*free/pending));
            const target = Math.min(limit, Math.max(pending > origins.size*0.75 ? 2 : 1,
                1+Math.floor(azar()*limit)));
            const wantsLoop = azar()*100 < reconnectChance;
            const ids = shuffle([...origins]);
            let best = wantsLoop ? bridge(ids,budget) : null;
            for (const id of ids) {
                if (best?.end) break;
                const origin = cells[id];
                const trail = [];
                let current = origin;
                while (trail.length < (wantsLoop ? limit : target)) {
                    const options = neighbors(current).filter(p => empty(p) && !trail.some(q=>same(p,q)));
                    if (!options.length) break;
                    current = options[Math.floor(azar()*options.length)];
                    trail.push(current);
                    if (wantsLoop) {
                        const end = shuffle(neighbors(current)).find(p =>
                            !empty(p) && !same(p,origin) && !same(p,entry) && !same(p,exit)
                            && passages(p).length >= 2 && !passages(origin).some(q=>same(q,p)));
                        if (end) {
                            best = {origin,trail,end};
                            break;
                        }
                    }
                }
                if (best?.end) break;
                if (!best || trail.length > best.trail.length) best = {origin,trail};
                if (!wantsLoop && trail.length >= target) break;
            }
            if (!best?.trail.length) break;
            const {origin,trail,end} = best;
            let prev = origin;
            for (const p of trail) {
                grid[p.y][p.x] = "gray";
                connect(prev,p);
                prev = p;
            }
            if (end) {
                connect(prev,end);
                reconnectCount++;
                refresh(end);
            }
            free -= trail.length;
            branchCount++;
            refresh(origin);
            for (const p of trail) {
                refresh(p);
                neighbors(p).forEach(refresh);
            }
        }
    }

    function routes(requested,sep){
        if(!can(entry)||!can(exit)||same(entry,exit))return [];
        const candidates=createWhitePaths(requested,sep,variation);
        if(candidates.length===requested&&candidates.every(path=>path.every(can)))return candidates;
        let best=candidates.filter(path=>path.every(can)),bestExtras=0;
        for(let trial=0;trial<(size<=25?40:12)&&best.length<requested;trial++){

        // Con obstÃ¡culos, medir la distancia desde la salida y buscar pasos libres.
        const result=[], blocked=new Uint8Array(size*size);
        let extras=0;
        function detour(){
            const distance=new Int32Array(size*size).fill(-1),queue=[exit];
            distance[index(exit)]=0;
            for(let i=0;i<queue.length;i++){
                const p=queue[i];
                for(const q of neighbors(p)){
                    const j=index(q);
                    if(!can(q)||blocked[j]||distance[j]>=0)continue;
                    distance[j]=distance[index(p)]+1;queue.push(q);
                }
            }
            if(distance[index(entry)]<0)return null;
            const path=[entry];let dx=0,dy=0;
            while(!same(path.at(-1),exit)){
                const p=path.at(-1),turn=azar()*100<turnProbability;
                const options=neighbors(p).filter(q=>distance[index(q)]===distance[index(p)]-1);
                const straight=q=>q.x-p.x===dx&&q.y-p.y===dy;
                const preferred=options.filter(q=>straight(q)!==turn);
                const pool=preferred.length?preferred:options;
                const q=azar()*100<variation?shuffle(pool)[0]:pool[0];
                dx=q.x-p.x;dy=q.y-p.y;path.push(q);
            }
            return path;
        }
        while(result.length<requested){
            const previous=blocked.slice();
            const extra=result.length>0&&azar()*100<spread;
            function reserve(gap){
                const last=result.at(-1);
                if(!last)return;
                for(const p of last.slice(1,-1)){
                    for(let y=Math.max(0,p.y-gap+1);y<=Math.min(size-1,p.y+gap-1);y++)
                    for(let x=Math.max(0,p.x-gap+1);x<=Math.min(size-1,p.x+gap-1);x++){
                        // Compartir los tramos prÃ³ximos a los extremos para poder bifurcar.
                        const trunk=Math.min(Math.floor((last.length-2)/2),gap*(requested-1)+trial%3);
                        const near=q=>Math.abs(x-q.x)+Math.abs(y-q.y)<=trunk;
                        if(!near(entry)&&!near(exit))blocked[y*size+x]=1;
                    }
                }
                if(last.length>2)blocked[index(last[Math.floor(last.length/2)])]=1;
            }
            reserve(sep+Number(extra));
            let path=detour();
            if(extra&&!path){blocked.set(previous);reserve(sep);path=detour()}
            else if(extra&&path)extras++;
            if(!path||result.some(old=>old.length===path.length&&old.every((p,i)=>same(p,path[i]))))break;
            result.push(path);
        }
        if(result.length>best.length){best=result;bestExtras=extras}
        }
        const result=best;
        spreadInfo="Separaciones extra en desvÃ­os: "+bestExtras;
        turnInfo="Giros por camino: "+result.map(path=>path.filter((p,i)=>i>1&&p.x!==path[i-2].x&&p.y!==path[i-2].y).length).join(" Â· ");
        return result;
    }

    const sampleMask=()=>mask.map(p=>Number(azar()*100<chance[p]));
    allowed=sampleMask();
    const separation = Math.max(minSeparation, 1 + gap);
    initializeGrid();

    const connected=()=>can(entry)&&can(exit)&&!same(entry,exit)&&flood(entry).some(p=>same(p,exit));
    let success=connected(),moved=false,tries=1;
    if(!success){
        const first=allowed;
        allowed=mask.map(p=>chance[p]);
        const possible=connected();
        allowed=first;
        while(possible&&!success&&tries<64){
            allowed=sampleMask();tries++;success=connected();
        }
        if(!success&&(relocate||roll||autoPoints)){
            while(!(success=pickConnected(false))&&tries<64){allowed=sampleMask();tries++}
            if(success){moved=true;pinnedSize=size}
        }
    }
    generatedPaths=success?routes(requested,separation):[];
    if (!generatedPaths.length) return {entry, exit, pinnedSize, grid, links, mapaBase: null, ensanches: [], stats: undefined, spreadInfo: "", turnInfo: ""};
    markWhitePaths(generatedPaths);
    const base = grid.map(row => row.slice());
    const baseLinks = links.map(list => list.slice());
    let bestMap;
    for (let attempt=0; attempt<6; attempt++) {
        grid = base.map(row => row.slice());
        links = baseLinks.map(list => list.slice());
        generateBranches(desired, branchLength, reconnect);
        if (!bestMap || branchCount > bestMap.branchCount)
            bestMap = {grid,links,branchCount,reconnectCount};
        if (branchCount === desired || !grid.some(row=>row.includes("empty"))) break;
    }
    ({grid,links,branchCount,reconnectCount} = bestMap);
    const mapaBase = {size, entry, exit, grid, links, caminos: generatedPaths.length, ramas: branchCount,
        reconexiones: reconnectCount, longitud: generatedPaths.reduce((sum, path) => sum + path.length, 0),
        planEnsanches: planificarEnsanches({size, grid, links, disponible: can}, azar)};
    return {entry, exit, pinnedSize, mapaBase, ...aplicarEnsanches(mapaBase, parametros.intersecciones2x2),
        spreadInfo, turnInfo, moved, tries};
}
