import {shooterMapasApi} from "../../../app/static/admin/shooter-mapas-api.js";

export function montar(vista) {
    const COLORS = { empty: "#08090c", white: "#008acb", gray: "#ff953d", start: "#27c46b", end: "#ef4545" };
    const $ = id => vista.querySelector("#" + window.CSS.escape(id));
    const canvas = $("map");
    const ctx = canvas.getContext("2d");
    let grid = [];
    let size = 20;
    let entry = { x: 0, y: 0 };
    let exit = { x: 19, y: 19 };
    let generatedPaths = [];
    let branchCount = 0;
    let reconnectCount = 0;

    let mask=new Uint8Array(size*size).fill(100), allowed, tone=0, stroke=null;
    const past=[],future=[];
    const index=p=>p.y*size+p.x, point=i=>({x:i%size,y:Math.floor(i/size)});
    const can=p=>inside(p)&&!!allowed[index(p)];
    function resizeMask(n){
        if(n===size)return;
        const old=size;
        mask=Uint8Array.from({length:n*n},(_,i)=>mask[Math.floor((Math.floor(i/n)+.5)*old/n)*old+Math.floor((i%n+.5)*old/n)]);
        size=n; past.length=future.length=0; historyButtons();
    }
    function invalidate(){
        generatedPaths=[]; $("show").checked=false;
        vista.querySelectorAll(".stat strong").forEach(el=>el.textContent="–");
        for(const id of ["spreadInfo","turnInfo","notice"])$(id).textContent="";
        draw();
    }
    function historyButtons(){
        $("undo").disabled=!past.length; $("redo").disabled=!future.length;
    }
    function saveStroke(before){
        if(mask.some((p,i)=>p!==before[i])){
            past.push(before); if(past.length>80)past.shift();
            future.length=0;historyButtons();
        }
    }
    function restore(from,to){
        if(stroke||!from.length)return;
        to.push(mask);mask=from.pop();historyButtons();invalidate();if($("live").checked)generate();
    }
    $("undo").onclick=()=>restore(past,future);
    $("redo").onclick=()=>restore(future,past);
    $("clear").onclick=()=>{const old=mask.slice();mask.fill(100);saveStroke(old);invalidate();if($("live").checked)generate()};
    vista.addEventListener("keydown",e=>{
        if(e.target.matches("input, textarea, [contenteditable]"))return;
        if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){
            e.preventDefault();$(e.shiftKey?"redo":"undo").click();
        }
    });
    $("show").onchange=()=>{if(!generatedPaths.length&&$("show").checked)generate();else draw()};
    vista.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{
        tone=+b.dataset.p;
        vista.querySelectorAll("[data-p]").forEach(el=>el.setAttribute("aria-pressed",String(el===b)));
        brushLabels();
    });
    $("zoom").oninput=()=>{
        $("stage").style.setProperty("--zoom", $("zoom").value/100);
        $("zoomValue").textContent=$("zoom").value+"%";
    };
    // Los tonos identifican la pintura. Sus probabilidades se consultan al sortear.
    const chance={0:0,5:5,20:20,100:100};
    for(const id of [5,20]){
        const field=$("gray"+id);
        field.onfocus=()=>field.select();
        field.onclick=()=>field.select();
        field.onkeydown=e=>{if(e.key==="Enter")field.blur()};
        field.onchange=field.onblur=()=>{
            const value=field.value===""?chance[id]:Math.max(0,Math.min(100,Math.round(+field.value)));
            field.value=value;
            if(value===chance[id])return;
            chance[id]=value;
            if($("live").checked||generatedPaths.length)generate();
        };
    }
    function brushLabels(){
        $("rv").textContent=+$("radius").value===0?"Punto":$("radius").value;
        $("halo").disabled=tone>=20;
        $("hv").textContent=tone>=20?"–":$("halo").value;
    }
    $("radius").oninput=$("halo").oninput=brushLabels;
    function paintAt(e){
        const box=canvas.getBoundingClientRect(),unit=box.width/size;
        const x=Math.floor((e.clientX-box.left)/unit),y=Math.floor((e.clientY-box.top)/unit);
        const r=+$("radius").value,t=stroke?.tone??tone,h=t>=20?0:+$("halo").value;
        const cursor=$("cursor");cursor.hidden=false;
        Object.assign(cursor.style,{left:(x+.5)*unit+"px",top:(y+.5)*unit+"px",width:(2*(r+h)+1)*unit+"px",height:(2*(r+h)+1)*unit+"px"});
        if(!stroke||stroke.id!==e.pointerId||!inside({x,y}))return;
        const start=stroke.last||{x,y},steps=Math.max(1,Math.abs(x-start.x),Math.abs(y-start.y));
        for(let k=1;k<=steps;k++){
            const a=Math.round(start.x+(x-start.x)*k/steps),b=Math.round(start.y+(y-start.y)*k/steps);
            for(let j=Math.max(0,b-r-h);j<=Math.min(size-1,b+r+h);j++)
            for(let i=Math.max(0,a-r-h);i<=Math.min(size-1,a+r+h);i++){
                const d=Math.hypot(i-a,j-b)-r, id=j*size+i;
                if(d<=0)mask[id]=t;
                else if(d<=h)mask[id]=Math.min(mask[id],t===0&&d<=Math.ceil(h/2)?5:20);
            }
        }
        stroke.last={x,y};draw();
    }
    canvas.oncontextmenu=e=>e.preventDefault();
    canvas.onpointerdown=e=>{
        if(stroke||![0,2].includes(e.button))return;
        canvas.setPointerCapture(e.pointerId);
        stroke={id:e.pointerId,before:mask.slice(),tone:e.button===2?100:tone};
        invalidate();paintAt(e);
    };
    canvas.onpointermove=paintAt;
    canvas.onpointerleave=()=>$("cursor").hidden=true;
    canvas.onlostpointercapture=e=>{
        if(stroke?.id===e.pointerId){saveStroke(stroke.before);stroke=null;if($("live").checked)generate()}
        $("cursor").hidden=true;
    };

    const controls = ["size", "whitePaths", "separation", "variation", "branches", "branchLength", "reconnect", "gap", "spread", "turns"];
    controls.forEach(id => {
        $(id).addEventListener("input", updateLabels);
        $(id).addEventListener("change", generate);
    });
    let pinnedSize = null;
    $("rollPoints").addEventListener("click", () => generate(true));
    $("resetPoints").addEventListener("click", () => {
        $("autoPoints").checked = false; $("relocate").checked=false;
        pinnedSize = null;
        generate();
    });
    $("autoPoints").addEventListener("change", () => {
        if ($("autoPoints").checked) generate(true);
    });
    $("relocate").onchange=()=>generate();
    $("live").onchange=()=>{if($("live").checked)generate()};
    $("generate").addEventListener("click", generate);
    $("export").addEventListener("click", exportPng);

    function updateLabels() {
        $("sizeValue").textContent = `${$("size").value} × ${$("size").value}`;
        $("whitePathsValue").textContent = $("whitePaths").value;
        $("separationValue").textContent = `${$("separation").value} celdas`;
        $("gapValue").textContent = $("gap").value + (Number($("gap").value) === 1 ? " celda" : " celdas");
        $("spreadValue").textContent = $("spread").value + "%";
        $("turnsValue").textContent = $("turns").value + "%";
        $("variationValue").textContent = `${$("variation").value}%`;
        $("branchesValue").textContent = $("branches").value;
        $("branchLengthValue").textContent = `${$("branchLength").value} celdas`;
        $("reconnectValue").textContent = `${$("reconnect").value}%`;
    }

    const key = p => `${p.x},${p.y}`;
    const same = (a, b) => a.x === b.x && a.y === b.y;
    const inside = p => p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
    const neighbors = p => [{x:p.x+1,y:p.y},{x:p.x-1,y:p.y},{x:p.x,y:p.y+1},{x:p.x,y:p.y-1}].filter(inside);
    const shuffle = array => {
        const a = array.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    };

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
            if (spare && Math.random()*100 < Number($("spread").value)) {
                gaps[i]++;
                spare--;
            }
        }
        const offsets = [0];
        for (const gap of gaps) offsets.push(offsets[offsets.length-1]+gap);
        $("spreadInfo").textContent = gaps.length
            ? `Separaciones extra aplicadas en ${gaps.filter(g=>g>separation).length} de ${gaps.length} pares.`
            : "Se necesitan al menos dos caminos.";
        const first = Math.round(spare * (0.5 + (Math.random() - 0.5) * variation / 100));
        const paths = Array.from({length:count}, () => []);
        const turnChance = Number($("turns").value) / 100;
        const columns = Array(count).fill(0);
        const horizontal = Array(count).fill(null);
        const turns = Array(count).fill(0);
        const span = offsets[count-1];
        for (let t = 0; t <= w+h; t++) {
            const remaining = (t <= h ? h : w+h) - t + 1;
            // En la segunda mitad, el borde de salida reúne las rutas.
            const goal = t <= h ? first : w-span;
            paths.forEach((path,i) => {
                const previous = path[t-1];
                if (previous) {
                    const needed = goal-columns[i];
                    const mustAdvance = needed === remaining || (i>0 && columns[i]<columns[i-1]);
                    let moveX = horizontal[i];
                    if (mustAdvance) moveX = true;
                    else if (!needed) moveX = false;
                    else if (moveX === null) moveX = Math.random() < needed/remaining;
                    else if (Math.random() < turnChance) moveX = !moveX;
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
        $("turnInfo").textContent = "Giros por camino: " + turns.join(" · ");
        return paths;
    }

    // Sólo hay paso entre celdas unidas explícitamente.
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
        const sample=a=>a[Math.floor(Math.random()*a.length)];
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

    function initializeGrid(roll,_requested,_separation) {
        links = Array.from({length:size*size}, () => []);
        grid = Array.from({length:size}, () => Array(size).fill("empty"));
        if (roll || $("autoPoints").checked || (pinnedSize && pinnedSize !== size)) {
            pickConnected(true);
            pinnedSize=size;
        } else if (!pinnedSize) {
            entry = {x:0,y:0};
            exit = {x:size-1,y:size-1};
        }
        pointLabels();
    }
    function pointLabels(){
        const label = p => `(${p.x+1}, ${p.y+1})`;
        $("pointInfo").textContent = `Verde ${label(entry)} · Rojo ${label(exit)} · Columna, fila`;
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
                1+Math.floor(Math.random()*limit)));
            const wantsLoop = Math.random()*100 < reconnectChance;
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
                    current = options[Math.floor(Math.random()*options.length)];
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

    function countGrayDeadEnds() {
        let count = 0;
        for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
            if (grid[y][x] !== "gray") continue;
            const degree = passages({x,y}).length;
            if (degree <= 1) count++;
        }
        return count;
    }

    function countCompleteRoutes(limit=1000, nodeLimit=200000) {
        const start = entry, goal = exit;
        const visited = new Set([key(start)]);
        let count = 0, nodes = 0, exceeded = false;
        function dfs(p) {
            if (exceeded) return;
            if (same(p, goal)) { count++; if (count >= limit) exceeded = true; return; }
            for (const n of passages(p)) {
                nodes++;
                if (nodes > nodeLimit) { exceeded = true; return; }
                const type = grid[n.y][n.x];
                if (!["white","gray","start","end"].includes(type) || visited.has(key(n))) continue;
                visited.add(key(n));
                dfs(n);
                visited.delete(key(n));
                if (exceeded) return;
            }
        }
        dfs(start);
        return exceeded ? Math.max(count,generatedPaths.length) + "+" : String(count);
    }

    function routes(requested,sep){
        if(!can(entry)||!can(exit)||same(entry,exit))return [];
        const variation=+$("variation").value;
        const candidates=createWhitePaths(requested,sep,variation);
        if(candidates.length===requested&&candidates.every(path=>path.every(can)))return candidates;
        let best=candidates.filter(path=>path.every(can)),bestExtras=0;
        for(let trial=0;trial<(size<=25?40:12)&&best.length<requested;trial++){

        // Con obstáculos, medir la distancia desde la salida y buscar pasos libres.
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
                const p=path.at(-1),turn=Math.random()*100<+$("turns").value;
                const options=neighbors(p).filter(q=>distance[index(q)]===distance[index(p)]-1);
                const straight=q=>q.x-p.x===dx&&q.y-p.y===dy;
                const preferred=options.filter(q=>straight(q)!==turn);
                const pool=preferred.length?preferred:options;
                const q=Math.random()*100<variation?shuffle(pool)[0]:pool[0];
                dx=q.x-p.x;dy=q.y-p.y;path.push(q);
            }
            return path;
        }
        while(result.length<requested){
            const previous=blocked.slice();
            const extra=result.length>0&&Math.random()*100<+$("spread").value;
            function reserve(gap){
                const last=result.at(-1);
                if(!last)return;
                for(const p of last.slice(1,-1)){
                    for(let y=Math.max(0,p.y-gap+1);y<=Math.min(size-1,p.y+gap-1);y++)
                    for(let x=Math.max(0,p.x-gap+1);x<=Math.min(size-1,p.x+gap-1);x++){
                        // Compartir los tramos próximos a los extremos para poder bifurcar.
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
        $("spreadInfo").textContent="Separaciones extra en desvíos: "+bestExtras;
        $("turnInfo").textContent="Giros por camino: "+result.map(path=>path.filter((p,i)=>i>1&&p.x!==path[i-2].x&&p.y!==path[i-2].y).length).join(" · ");
        return result;
    }

    function draw(){
        const c=32;
        if(canvas.width!==size*c||canvas.height!==size*c)canvas.width=canvas.height=size*c;
        const tones={0:"#000",5:"#555",20:"#aaa",100:"#fff"};
        const visible=$("show").checked&&generatedPaths.length;
        for(let y=0;y<size;y++)for(let x=0;x<size;x++){
            ctx.fillStyle=tones[mask[y*size+x]];
            ctx.fillRect(x*c,y*c,c,c);
            ctx.strokeStyle="rgba(112,120,130,.32)";
            ctx.strokeRect(x*c+.5,y*c+.5,c-1,c-1);
        }
        if(visible)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
            const type=grid[y][x];if(type==="empty")continue;
            const w=type==="gray"?14:22;
            const cx=x*c+16,cy=y*c+16;
            ctx.fillStyle=COLORS[type];ctx.fillRect(cx-w/2,cy-w/2,w,w);
            for(const q of passages({x,y})){
                const dx=q.x-x,dy=q.y-y;
                ctx.fillRect(cx+(dx<0?-16:dx?0:-w/2),cy+(dy<0?-16:dy?0:-w/2),dx?16:w,dy?16:w);
            }
        }
        for(const p of [entry,exit]){
            ctx.beginPath();ctx.arc(p.x*c+16,p.y*c+16,10,0,Math.PI*2);
            ctx.fillStyle=p===entry?COLORS.start:COLORS.end;ctx.fill();
            ctx.strokeStyle="#15202b";ctx.lineWidth=2;ctx.stroke();ctx.lineWidth=1;
        }
        $("mapSize").textContent=size+" × "+size;
    }

    function generate(roll = false) {
        resizeMask(+$("size").value);
        const sampleMask=()=>mask.map(p=>Number(Math.random()*100<chance[p]));
        allowed=sampleMask();
        $("show").checked=true;
        const requested = Number($("whitePaths").value);
        const separation = Math.max(Number($("separation").value), 1 + Number($("gap").value));
        initializeGrid(roll === true,requested,separation);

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
            if(!success&&($("relocate").checked||roll===true||$("autoPoints").checked)){
                while(!(success=pickConnected(false))&&tries<64){allowed=sampleMask();tries++}
                if(success){moved=true;pinnedSize=size;pointLabels()}
            }
        }
        generatedPaths=success?routes(requested,separation):[];
        if(!generatedPaths.length){
            invalidate();
            $("notice").textContent = $("relocate").checked ? "No hay dos celdas conectadas disponibles. Abrí un tramo con el pincel blanco." : "Sin paso entre los puntos. Abrí un corredor blanco o activá la reubicación.";
            return;
        }
        markWhitePaths(generatedPaths);
        const desired = Number($("branches").value);
        const base = grid.map(row => row.slice());
        const baseLinks = links.map(list => list.slice());
        let bestMap;
        for (let attempt=0; attempt<6; attempt++) {
            grid = base.map(row => row.slice());
            links = baseLinks.map(list => list.slice());
            generateBranches(desired, Number($("branchLength").value), Number($("reconnect").value));
            if (!bestMap || branchCount > bestMap.branchCount)
                bestMap = {grid,links,branchCount,reconnectCount};
            if (branchCount === desired || !grid.some(row=>row.includes("empty"))) break;
        }
        ({grid,links,branchCount,reconnectCount} = bestMap);
        draw();

        $("statWhite").textContent = generatedPaths.length;
        $("statBranches").textContent = branchCount;
        $("statReconnect").textContent = reconnectCount;
        $("statDead").textContent = countGrayDeadEnds();
        $("statLength").textContent = generatedPaths.reduce((sum,p)=>sum+p.length,0);
        $("statRoutes").textContent = countCompleteRoutes();
        const amount = Number($("branches").value);
        const messages = [];
        if(moved)messages.push("Se reubicaron los puntos en la zona conectada más grande.");
        else if(tries>1)messages.push("Paso encontrado en el intento "+tries+".");
        if (generatedPaths.length < requested)
            messages.push(`Caminos: ${generatedPaths.length} de ${requested}. Probá sortear los puntos de nuevo, reducir la separación o ampliar la matriz.`);
        if (branchCount < amount)
            messages.push(`Ramificaciones: ${branchCount} de ${amount}. Faltan cruces libres en este mapa. Probá regenerarlo o ampliar la matriz.`);
        $("notice").textContent = messages.join(" ");
    }

    function exportPng() {
        const link = document.createElement("a");
        link.download = "laberinto.png";
        link.href = canvas.toDataURL("image/png");
        link.click();
    }

    // Las plantillas guardan la pintura y los ajustes, cada instancia guarda sus propios pasajes.
    const libraryActions = [$("saveHeatmap"), $("loadHeatmap"), $("playHeatmap")];
    let libraryBusy = false;

    function refreshLibraryButtons() {
        libraryActions[0].disabled = libraryBusy;
        for (const button of libraryActions.slice(1)) button.disabled = libraryBusy || !$("heatmaps").value;
        $("heatmaps").disabled = libraryBusy;
    }

    async function libraryAction(action) {
        if (libraryBusy) return;
        libraryBusy = true;
        refreshLibraryButtons();
        $("libraryStatus").textContent = "";
        try {
            await action();
        } catch (error) {
            $("libraryStatus").textContent = error.message;
        } finally {
            libraryBusy = false;
            refreshLibraryButtons();
        }
    }

    async function refreshHeatmaps(selected = "") {
        const heatmaps = await shooterMapasApi("/heatmaps");
        $("heatmaps").replaceChildren(new window.Option("Elegí una plantilla", ""), ...heatmaps.map(
            heatmap => new window.Option(`${heatmap.nombre} · ${heatmap.lado} × ${heatmap.lado}`, heatmap.id)
        ));
        $("heatmaps").value = selected;
    }

    function snapshotHeatmap(nombre) {
        return {
            nombre, lado: size, tonos: Array.from(mask), gris_oscuro: chance[5], gris_claro: chance[20],
            extremos: pinnedSize === size && !$("autoPoints").checked ? [index(entry), index(exit)] : null,
            parametros: {
                ...Object.fromEntries(controls.filter(id => id !== "size").map(id => [id, +$(id).value])),
                autoPoints: $("autoPoints").checked,
                relocate: $("relocate").checked,
            },
        };
    }

    function applyHeatmap(heatmap) {
        size = heatmap.lado;
        $("size").value = size;
        $("heatmapName").value = heatmap.nombre;
        mask = Uint8Array.from(heatmap.tonos);
        chance[5] = $("gray5").value = heatmap.gris_oscuro;
        chance[20] = $("gray20").value = heatmap.gris_claro;
        for (const [id, value] of Object.entries(heatmap.parametros)) {
            if (typeof value === "boolean") $(id).checked = value;
            else $(id).value = value;
        }
        pinnedSize = heatmap.extremos ? size : null;
        [entry, exit] = (heatmap.extremos || [0, size * size - 1]).map(point);
        past.length = future.length = 0;
        historyButtons();
        pointLabels();
        updateLabels();
        invalidate();
    }

    $("heatmaps").onchange = refreshLibraryButtons;
    $("saveHeatmap").onclick = () => libraryAction(async () => {
        const nombre = $("heatmapName").value.trim();
        if (!nombre) throw new Error("Ingresá un nombre para guardar el heatmap.");
        const saved = await shooterMapasApi("/heatmaps", snapshotHeatmap(nombre));
        await refreshHeatmaps(saved.id);
        $("libraryStatus").textContent = `Plantilla guardada: ${saved.nombre}.`;
    });
    const selectedHeatmap = () => shooterMapasApi(`/heatmaps/${$("heatmaps").value}`);
    $("loadHeatmap").onclick = () => libraryAction(async () => {
        applyHeatmap(await selectedHeatmap());
        $("libraryStatus").textContent = "Editá la pintura o los parámetros y guardá una nueva plantilla.";
    });
    $("playHeatmap").onclick = () => libraryAction(async () => {
        const heatmap = await selectedHeatmap();
        applyHeatmap(heatmap);
        generate();
        if (!generatedPaths.length) throw new Error("No se pudo conectar la entrada con la salida. Revisá el heatmap o volvé a generar.");
        const pasajes = links.flatMap((vecinos, a) => vecinos.map(index).filter(b => b > a).map(b => [a, b]));
        const mapa = await shooterMapasApi("/mapas", {heatmap_id: heatmap.id, entrada: index(entry), salida: index(exit), pasajes});
        window.location.assign(`/admin/shooter-explorar.html?mapa=${mapa.id}`);
    });

    updateLabels();
    brushLabels();
    generate();
    libraryAction(() => refreshHeatmaps());
}
