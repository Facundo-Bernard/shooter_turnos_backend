(() => {
    const $ = id => document.getElementById(id);
    const api = '/api/admin/shooter';
    const svgNS = 'http://www.w3.org/2000/svg';
    const sides = ['jugador', 'enemigo'];
    const hand = {jugador: [], enemigo: []};
    let catalogs = {cartas: [], armas: [], pasivas: []};
    let graph = null;
    let simulation = null;
    let current = -1;
    let isExample = false;
    let busy = false;
    const nodeElements = new Map();
    const edgeElements = [];

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    }
    function svgElement(tag, attributes = {}) {
        const node = document.createElementNS(svgNS, tag);
        for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
        return node;
    }
    function headers() {
        for (const storage of [localStorage, sessionStorage]) {
            try {
                const token = JSON.parse(storage.getItem('asistodo_operador_session') || 'null')?.token;
                if (token) return {Authorization: 'Bearer ' + token};
            } catch {}
        }
        return {};
    }
    async function request(path, options = {}) {
        const response = await fetch(api + path, {...options, headers: {...headers(), ...options.headers}});
        const body = await response.json().catch(() => null);
        if (!response.ok) {
            if ([401, 403].includes(response.status)) throw Error('Ingresá al panel con una cuenta administradora para usar el simulador.');
            const detail = body?.detail;
            throw Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(item => `${item.loc?.slice(1).join(' · ')}: ${item.msg}`).join('\n') : 'No se pudo completar la solicitud. Volvé a intentar.');
        }
        return body;
    }
    async function listAll(path) {
        const result = [];
        for (let skip = 0; ; skip += 100) {
            const page = await request(`${path}?skip=${skip}&limit=100`);
            result.push(...page);
            if (page.length < 100) return result;
        }
    }
    function setBusy(value) {
        busy = value;
        $('run-simulation').disabled = value || !catalogs.armas.length || !graph;
        $('load-example').disabled = value;
        $('reload-catalogs').disabled = value;
        $('participants').inert = value;
        $('run-simulation').textContent = value ? 'Resolviendo mano…' : 'Simular una mano';
    }
    function makeParticipant(side) {
        const fieldset = element('fieldset', undefined, 'sim-participant');
        fieldset.append(element('legend', side === 'jugador' ? 'Jugador' : 'Rival aleatorio'));
        const fields = element('div', undefined, 'sim-fields');
        const definitions = [
            ['arma', 'Arma', 'select'], ['vida', 'Vida actual', 'number', 100, .01, 1000000, 'any'],
            ['vida_maxima', 'Vida máxima', 'number', 100, .01, 1000000, 'any'],
            ['municion', 'Munición inicial', 'number', 6, 0, 1000000, 1],
            ['precision', 'Precisión (0–1)', 'number', 1, 0, 1, .01],
            ['penetracion', 'Penetración (0–1)', 'number', 0, 0, 1, .01],
            ['resistencia', 'Resistencia (0–1)', 'number', 0, 0, 1, .01]
        ];
        for (const [key, title, type, value, min, max, step] of definitions) {
            const label = element('label', title, key === 'arma' ? 'sim-field-wide' : '');
            const input = element(type === 'select' ? 'select' : 'input');
            input.id = `${side}-${key}`;
            input.required = true;
            if (type !== 'select') Object.assign(input, {type, value, min, max, step});
            label.append(input);
            fields.append(label);
        }
        fieldset.append(fields);
        const add = element('div', undefined, 'sim-add-card');
        const cardLabel = element('label', 'Agregar carta a la mano');
        const select = element('select');
        select.id = `${side}-card`;
        cardLabel.append(select);
        const addButton = element('button', 'Agregar carta');
        addButton.type = 'button';
        addButton.id = `${side}-add`;
        addButton.addEventListener('click', () => {
            if (!select.value) return;
            if (hand[side].filter(Boolean).length >= 20) return void ($('sim-status').textContent = 'Cada mano admite hasta 20 cartas.');
            hand[side].push(select.value);
            renderHand(side);
        });
        add.append(cardLabel, addButton);
        if (side === 'jugador') {
            const pass = element('button', 'Agregar pase');
            pass.type = 'button';
            pass.addEventListener('click', () => {
                if (hand.jugador.length >= 40) return void ($('sim-status').textContent = 'El plan admite hasta 40 jugadas, contando pases.');
                hand.jugador.push(null);
                renderHand(side);
            });
            add.append(pass);
        }
        fieldset.append(add);
        const list = element('ol', undefined, 'sim-hand');
        list.id = `${side}-hand`;
        list.setAttribute('aria-label', side === 'jugador' ? 'Orden de jugadas del jugador' : 'Cartas disponibles del rival');
        fieldset.append(list, element('p', side === 'jugador' ? 'Ordená las jugadas antes de simular. Si una carta no cumple sus requisitos, el motor determina las jugadas válidas.' : 'El rival sortea una carta válida en cada turno; cuando no tiene jugadas válidas, pasa.', 'sim-hint'));
        fieldset.append(element('h3', 'Pasivas'));
        const passives = element('div', undefined, 'sim-passives');
        passives.id = `${side}-passives`;
        fieldset.append(passives);
        $('participants').append(fieldset);
        $(`${side}-arma`).addEventListener('change', () => {
            const weapon = catalogs.armas.find(item => item.id === $(`${side}-arma`).value);
            if (weapon) $(`${side}-municion`).value = weapon.balas_base;
        });
    }
    function renderHand(side) {
        clearSimulation();
        const list = $(`${side}-hand`);
        list.replaceChildren();
        if (!hand[side].length) {
            list.append(element('li', 'Todavía no agregaste cartas.', 'sim-hint'));
            return;
        }
        hand[side].forEach((id, index) => {
            const li = element('li');
            const name = id === null ? 'Pasar turno' : catalogs.cartas.find(card => card.id === id)?.nombre || id;
            li.append(element('span', `${index + 1}. ${name}`, 'sim-hand-label'));
            if (side === 'jugador') {
                for (const [delta, label] of [[-1, 'Subir'], [1, 'Bajar']]) {
                    const button = element('button', label);
                    button.type = 'button';
                    button.disabled = index + delta < 0 || index + delta >= hand[side].length;
                    button.setAttribute('aria-label', `${label} ${name}`);
                    button.addEventListener('click', () => {
                        const next = index + delta;
                        [hand[side][index], hand[side][next]] = [hand[side][next], hand[side][index]];
                        renderHand(side);
                    });
                    li.append(button);
                }
            }
            const remove = element('button', 'Quitar');
            remove.type = 'button';
            remove.setAttribute('aria-label', `Quitar ${name} de ${side === 'jugador' ? 'la mano del jugador' : 'la mano rival'}`);
            remove.addEventListener('click', () => { hand[side].splice(index, 1); renderHand(side); });
            li.append(remove);
            list.append(li);
        });
    }
    function populateCatalogs(configuration = null) {
        for (const side of sides) {
            const weaponSelect = $(`${side}-arma`);
            const cardSelect = $(`${side}-card`);
            weaponSelect.replaceChildren();
            cardSelect.replaceChildren();
            for (const weapon of catalogs.armas) {
                const option = element('option', `${weapon.nombre} · daño ${weapon.dano_base} · ${weapon.balas_base} balas`);
                option.value = weapon.id;
                weaponSelect.append(option);
            }
            if (!catalogs.armas.length) weaponSelect.append(element('option', 'No hay armas guardadas'));
            for (const card of catalogs.cartas) {
                const option = element('option', `${card.nombre} · ${card.categoria}`);
                option.value = card.id;
                cardSelect.append(option);
            }
            if (!catalogs.cartas.length) cardSelect.append(element('option', 'No hay cartas guardadas'));
            $(`${side}-add`).disabled = !catalogs.cartas.length;
            $(`${side}-passives`).replaceChildren();
            for (const passive of catalogs.pasivas) {
                const label = element('label', passive.nombre);
                const input = element('input');
                input.type = 'checkbox';
                input.value = passive.id;
                label.prepend(input);
                $(`${side}-passives`).append(label);
            }
            if (!catalogs.pasivas.length) $(`${side}-passives`).append(element('span', 'Sin pasivas en este catálogo.', 'sim-hint'));
            hand[side] = [...(configuration?.[side]?.cartas || [])];
            if (configuration?.[side]) {
                const config = configuration[side];
                weaponSelect.value = config.arma_id;
                const weapon = catalogs.armas.find(item => item.id === config.arma_id);
                const defaults = {vida: config.vida_maxima ?? 100, vida_maxima: 100, municion: weapon?.balas_base ?? 0, precision: 1, penetracion: 0, resistencia: 0};
                for (const key of Object.keys(defaults)) $(`${side}-${key}`).value = config[key] ?? defaults[key];
                for (const checkbox of $(`${side}-passives`).querySelectorAll('input')) checkbox.checked = (config.pasivas || []).includes(checkbox.value);
            } else {
                const weapon = catalogs.armas[0];
                const defaults = {vida: 100, vida_maxima: 100, municion: weapon?.balas_base ?? 0, precision: 1, penetracion: 0, resistencia: 0};
                for (const key of Object.keys(defaults)) $(`${side}-${key}`).value = defaults[key];
            }
            renderHand(side);
        }
        if (configuration?.decisiones?.length) {
            hand.jugador = [...configuration.decisiones];
            // Las decisiones pueden omitir cartas restantes, que el motor jugará después.
            const missing = [...configuration.jugador.cartas];
            for (const id of configuration.decisiones) {
                const i = missing.indexOf(id);
                if (i >= 0) missing.splice(i, 1);
            }
            hand.jugador.push(...missing);
            renderHand('jugador');
        }
        if (configuration?.semilla !== undefined) $('seed').value = configuration.semilla;
        setBusy(false);
    }
    async function loadCatalogs() {
        setBusy(true);
        $('catalog-status').textContent = 'Cargando catálogos…';
        try {
            const [cards, weapons, effects] = await Promise.all([listAll('/cartas'), listAll('/armas'), request('/efectos')]);
            catalogs = {cartas: cards, armas: weapons, pasivas: effects.filter(item => item.tipo === 'pasiva')};
            isExample = false;
            populateCatalogs();
            $('catalog-status').textContent = `${cards.length} cartas · ${weapons.length} armas · ${catalogs.pasivas.length} pasivas. ${!cards.length || !weapons.length ? 'Podés cargar el ejemplo aislado o crear contenido en las pestañas Cartas y Armas.' : 'Se usan copias de tus definiciones; no se modifican los catálogos.'}`;
        } catch (error) {
            $('catalog-status').textContent = error.message;
        } finally { setBusy(false); }
    }
    async function loadExample() {
        setBusy(true);
        $('catalog-status').textContent = 'Cargando ejemplo aislado…';
        try {
            const example = await request('/simulador/ejemplo');
            catalogs = {cartas: example.cartas, armas: example.armas, pasivas: example.pasivas};
            isExample = true;
            populateCatalogs(example.configuracion);
            $('catalog-status').textContent = 'Ejemplo aislado cargado. Podés cambiar el orden y los valores; no se guarda nada en tus catálogos.';
            $('sim-status').textContent = 'Ejemplo listo. Elegí «Simular una mano» para recorrer el grafo.';
        } catch (error) { $('catalog-status').textContent = error.message; }
        finally { setBusy(false); }
    }
    function configuration() {
        const config = {semilla: Number($('seed').value), ejemplo: isExample};
        for (const side of sides) {
            config[side] = {arma_id: $(`${side}-arma`).value, cartas: hand[side].filter(Boolean), pasivas: [...$(`${side}-passives`).querySelectorAll('input:checked')].map(input => input.value)};
            for (const key of ['vida', 'vida_maxima', 'municion', 'precision', 'penetracion', 'resistencia']) config[side][key] = Number($(`${side}-${key}`).value);
        }
        config.decisiones = [...hand.jugador];
        return config;
    }
    function lines(text, max = 30) {
        const result = [];
        for (const word of text.split(' ')) {
            if (!result.length || (result[result.length - 1] + ' ' + word).length > max) result.push(word);
            else result[result.length - 1] += ' ' + word;
        }
        return result;
    }
    function renderGraph() {
        const svg = $('combat-graph');
        svg.replaceChildren();
        nodeElements.clear();
        edgeElements.length = 0;
        const depth = new Map([[graph.inicio, 0]]);
        const queue = [graph.inicio];
        for (let index = 0; index < queue.length; index++) {
            const id = queue[index];
            for (const edge of graph.aristas.filter(item => item.desde === id)) {
                if (!depth.has(edge.hasta)) {
                    depth.set(edge.hasta, depth.get(id) + 1);
                    queue.push(edge.hasta);
                }
            }
        }
        let orphanDepth = Math.max(0, ...depth.values()) + 1;
        for (const node of graph.nodos) if (!depth.has(node.id)) depth.set(node.id, orphanDepth++);
        const rows = new Map();
        for (const node of graph.nodos) {
            const level = depth.get(node.id);
            if (!rows.has(level)) rows.set(level, []);
            rows.get(level).push(node);
        }
        const width = Math.max(600, Math.max(...[...rows.values()].map(row => row.length)) * 290 + 80);
        const height = (Math.max(...rows.keys()) + 1) * 125 + 60;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        const defs = svgElement('defs');
        const marker = svgElement('marker', {id: 'graph-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse'});
        marker.append(svgElement('path', {d: 'M 0 0 L 10 5 L 0 10 z', fill: 'context-stroke'}));
        defs.append(marker);
        svg.append(defs);
        const positions = new Map();
        for (const [level, row] of rows) row.forEach((node, i) => positions.set(node.id, {x: (width - row.length * 290) / 2 + i * 290 + 20, y: level * 125 + 24}));
        for (const edge of graph.aristas) {
            const from = positions.get(edge.desde), to = positions.get(edge.hasta);
            if (!from || !to) continue;
            const x1 = from.x + 125, y1 = from.y + 76, x2 = to.x + 125, y2 = to.y;
            const backwards = y2 <= y1;
            const d = backwards ? `M ${from.x + 250} ${from.y + 38} C ${width - 8} ${from.y + 38},${width - 8} ${to.y + 38},${to.x + 250} ${to.y + 38}` : `M ${x1} ${y1} C ${x1} ${y1 + 25},${x2} ${y2 - 25},${x2} ${y2}`;
            const path = svgElement('path', {d, class: 'sim-graph-edge', 'marker-end': 'url(#graph-arrow)'});
            svg.append(path);
            edgeElements.push({edge, element: path});
            if (edge.rama) {
                const label = svgElement('text', {x: backwards ? width - 12 : (x1 + x2) / 2 + 9, y: backwards ? (from.y + to.y) / 2 + 38 : (y1 + y2) / 2 + 4, class: 'sim-graph-edge-label', 'text-anchor': backwards ? 'end' : 'start'});
                label.textContent = edge.rama;
                svg.append(label);
            }
        }
        for (const node of graph.nodos) {
            const position = positions.get(node.id);
            const group = svgElement('g', {class: 'sim-graph-node', 'data-type': node.tipo, transform: `translate(${position.x} ${position.y})`, tabindex: 0, role: 'button', 'aria-label': node.etiqueta});
            group.append(svgElement('rect', {width: 250, height: 76, rx: node.tipo === 'fin' ? 30 : 12}));
            const title = svgElement('title');
            title.textContent = `${node.etiqueta} (${node.id})`;
            group.append(title);
            const wrapped = lines(node.etiqueta);
            wrapped.slice(0, 4).forEach((line, i) => {
                const text = svgElement('text', {x: 125, y: 38 - (Math.min(wrapped.length, 4) - 1) * 8 + i * 16, 'text-anchor': 'middle', 'dominant-baseline': 'middle'});
                text.textContent = line;
                group.append(text);
            });
            const inspect = () => {
                if (!simulation) return void ($('step-description').textContent = node.etiqueta);
                const indexes = simulation.pasos.map((step, i) => step.nodo === node.id ? i : -1).filter(i => i >= 0);
                const index = indexes.find(i => i > current) ?? indexes[0];
                if (index !== undefined) selectStep(index);
                else $('step-description').textContent = `${node.etiqueta}: este nodo no se recorrió en la simulación.`;
            };
            group.addEventListener('click', inspect);
            group.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inspect(); } });
            nodeElements.set(node.id, group);
            svg.append(group);
        }
        svg.style.width = `${width}px`;
    }
    function clearSimulation() {
        if (!simulation) return;
        simulation = null;
        current = -1;
        $('sim-result').hidden = true;
        $('state-inspector').hidden = true;
        $('trace-list').replaceChildren();
        for (const id of ['previous-step', 'next-step', 'end-step', 'step-range']) $(id).disabled = true;
        $('step-range').value = 0;
        $('step-label').textContent = 'Configuración modificada';
        $('step-description').textContent = 'Volvé a simular para inspeccionar este escenario.';
        $('step-events').textContent = '';
        $('sim-status').textContent = '';
        for (const group of nodeElements.values()) group.classList.remove('is-current', 'is-visited');
        for (const {element: path} of edgeElements) path.classList.remove('is-current');
    }
    function renderState(before, after) {
        $('state-inspector').hidden = false;
        $('state-before').textContent = JSON.stringify(before, null, 2);
        $('state-after').textContent = JSON.stringify(after, null, 2);
        const summary = $('state-summary');
        summary.replaceChildren();
        for (const side of sides) {
            const state = after[side];
            const panel = element('div', undefined, 'sim-side-state');
            panel.append(element('h3', side === 'jugador' ? 'Jugador' : 'Rival'));
            panel.append(element('p', `Vida ${state.vida} / ${state.vida_maxima} · Munición ${state.municion} / ${state.capacidad}`));
            panel.append(element('p', `Arma: ${state.arma_nombre} · Daño pendiente: ${state.dano_pendiente}`));
            panel.append(element('p', `Mano (${state.mano.length}): ${state.mano.map(card => card.nombre).join(', ') || 'vacía'}`));
            panel.append(element('p', `Carta seleccionada: ${state.seleccionada?.nombre || 'ninguna'}`));
            panel.append(element('p', `Descarte (${state.descarte.length}): ${state.descarte.map(card => card.nombre).join(', ') || 'vacío'}`));
            panel.append(element('p', `Estados: ${state.estados.join(', ') || 'ninguno'}`));
            summary.append(panel);
        }
    }
    function selectStep(index) {
        if (!simulation) return;
        current = Math.max(-1, Math.min(index, simulation.pasos.length - 1));
        const step = simulation.pasos[current];
        const previous = simulation.pasos[current - 1];
        const total = simulation.pasos.length;
        $('previous-step').disabled = current < 0;
        $('next-step').disabled = current >= total - 1;
        $('end-step').disabled = current >= total - 1;
        $('step-range').disabled = !total;
        $('step-range').max = total;
        $('step-range').value = current + 1;
        $('step-label').textContent = step ? `Paso ${current + 1} de ${total} · Turno ${step.turno}${step.actor ? ` · ${step.actor === 'jugador' ? 'Jugador' : 'Rival'}` : ''}` : `Estado inicial · ${total} pasos en la simulación`;
        $('step-description').textContent = step?.detalle || 'Manos preparadas. Avanzá al siguiente nodo para iniciar la resolución.';
        $('step-events').textContent = step ? [step.rama && `Salida: ${step.rama}`, step.eventos?.length && `Momentos: ${step.eventos.join(' · ')}`].filter(Boolean).join(' · ') : '';
        const visited = new Set(simulation.pasos.slice(0, current + 1).map(item => item.nodo));
        for (const [id, group] of nodeElements) {
            group.classList.toggle('is-current', id === step?.nodo);
            group.classList.toggle('is-visited', visited.has(id));
        }
        for (const {edge, element: path} of edgeElements) path.classList.toggle('is-current', previous?.nodo === edge.desde && step?.nodo === edge.hasta);
        const list = $('trace-list');
        list.replaceChildren();
        const start = Math.max(0, current - 15);
        for (let i = start; i < Math.min(total, start + 40); i++) {
            const item = simulation.pasos[i];
            const li = element('li');
            const button = element('button', `${i + 1}. ${graph.nodos.find(node => node.id === item.nodo)?.etiqueta || item.nodo}`);
            button.type = 'button';
            button.title = item.detalle;
            if (i === current) button.setAttribute('aria-current', 'step');
            button.addEventListener('click', () => selectStep(i));
            li.append(button);
            list.append(li);
        }
        renderState(previous?.estado || simulation.inicial, step?.estado || simulation.inicial);
    }
    function centerCurrentNode() {
        const id = simulation?.pasos[current]?.nodo || graph?.inicio;
        nodeElements.get(id)?.scrollIntoView({block: 'center', inline: 'center', behavior: 'instant'});
    }
    $('sim-form').addEventListener('submit', async event => {
        event.preventDefault();
        if (busy) return;
        if (!hand.jugador.some(Boolean) && !hand.enemigo.some(Boolean)) return void ($('sim-status').textContent = 'Agregá al menos una carta a alguna de las dos manos.');
        setBusy(true);
        $('sim-status').textContent = 'El backend está resolviendo la mano…';
        try {
            const result = await request('/simulador', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(configuration())});
            simulation = result;
            const labels = {victoria: 'Victoria del jugador', derrota: 'Victoria del rival', empate: 'Empate', mano_finalizada: 'Mano completada', sin_jugadas: 'Sin jugadas disponibles'};
            $('sim-result').hidden = false;
            $('result-title').textContent = labels[result.resultado] || result.resultado;
            $('result-description').textContent = `${result.turnos} turnos · Semilla ${result.semilla} · ${result.pasos.length} pasos. ${result.resultado === 'mano_finalizada' ? 'Ambos participantes completaron esta mano; no se prepara otra.' : 'Podés inspeccionar cada paso del recorrido.'}`;
            $('sim-status').textContent = 'Simulación completada. Avanzá nodo por nodo o elegí «Ver resultado».';
            selectStep(-1);
        } catch (error) { $('sim-status').textContent = error.message; }
        finally { setBusy(false); }
    });
    $('sim-form').addEventListener('input', clearSimulation);
    $('sim-form').addEventListener('change', clearSimulation);
    $('load-example').addEventListener('click', loadExample);
    $('reload-catalogs').addEventListener('click', loadCatalogs);
    $('previous-step').addEventListener('click', () => selectStep(current - 1));
    $('next-step').addEventListener('click', () => { selectStep(current + 1); centerCurrentNode(); });
    $('end-step').addEventListener('click', () => { selectStep(simulation.pasos.length - 1); centerCurrentNode(); });
    $('step-range').addEventListener('input', event => selectStep(Number(event.target.value) - 1));
    $('fit-graph').addEventListener('click', () => { $('combat-graph').style.width = `${Math.max(480, $('graph-viewport').clientWidth)}px`; });
    $('center-node').addEventListener('click', centerCurrentNode);
    for (const side of sides) makeParticipant(side);
    (async () => {
        try { graph = await request('/simulador/grafo'); renderGraph(); }
        catch (error) { $('sim-status').textContent = error.message; }
        await loadCatalogs();
    })();
})();
