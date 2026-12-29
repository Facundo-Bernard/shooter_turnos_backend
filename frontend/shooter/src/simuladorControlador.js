import {crearHistorial, descargarHistorial, registrarOperacion} from './historialSimulacion';

export function montar(vista) {
    const $ = id => vista.querySelector("#" + window.CSS.escape(id));
    const api = '/api/admin/shooter';
    const sides = ['jugador', 'enemigo'];
    const hand = {jugador: [], enemigo: []};
    const mazos = {jugador: null, enemigo: null};
    let personalidadEnemigo = null;
    let perfiles = [];
    let catalogs = {cartas: [], armas: [], pasivas: [], items: []};
    let graph = null;
    let simulation = null;
    let historialAutomatico = null;
    let current = -1;
    let first = 0;
    let last = -1;
    const variables = [
        ['Vida', s => s.vida], ['Vida máxima', s => s.vida_maxima],
        ['Arma equipada', s => s.arma_mostrada === false ? 'Sin arma' : s.arma_nombre],
        ['Daño base', s => s.arma_mostrada === false ? null : s.arma_activa?.dano_base],
        ['Daño pendiente', s => s.dano_pendiente], ['Daño diferido', s => s.dano_diferido],
        ['Munición', s => s.arma_mostrada === false ? null : s.municion],
        ['Capacidad', s => s.arma_mostrada === false ? null : s.capacidad], ['Munición por arma', s => s.municion_por_arma],
        ['Precisión', s => s.precision], ['Penetración', s => s.penetracion],
        ['Resistencia', s => s.resistencia], ['Mitigación', s => s.mitigacion],
        ['Cartas en mano', s => s.mano.map(carta => carta.nombre)],
        ['Carta seleccionada', s => s.seleccionada?.nombre],
        ['Descarte', s => s.descarte.map(carta => carta.nombre)],
        ['Buffs pendientes y activos', s => s.buffs ?? s.modificadores ?? s.estados],
    ];
    let isExample = false;
    let busy = false;
    let modo = 'mano';

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    }
    async function request(path, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
            const response = await fetch(api + path, {...options, signal:controller.signal, headers:{...window.shooterSession.headers(),...options.headers}});
            const body = await response.json().catch(() => null);
            if (!response.ok) {
                if ([401,403].includes(response.status)) throw Error('Ingresá al panel con una cuenta administradora para usar el simulador.');
                const detail=body?.detail;
                throw Error(typeof detail==='string'?detail:Array.isArray(detail)?detail.map(item=>`${item.loc?.slice(1).join(' · ')}: ${item.msg}`).join('\n'):'No se pudo completar la solicitud. Volvé a intentar.');
            }
            if(body===null)throw Error('El servidor devolvió una respuesta inválida. Volvé a intentar.');
            return body;
        } catch(error) {
            if(error.name==='AbortError')throw Error('La solicitud tardó demasiado. Se canceló; podés volver a intentar.');
            throw error;
        } finally {clearTimeout(timer);}
    }
    async function listAll(path) {
        return window.shooterCatalog.cargarPaginas(path, request);
    }
    function setBusy(value) {
        busy = value;
        $('run-simulation').disabled = value || !catalogs.armas.length || !graph;
        $('load-example').disabled = value;
        $('reload-catalogs').disabled = value;
        $('participants').inert = value;
        $('shooter-graph-editor').inert = value;
        $('shooter-table').inert = value;
        $('run-simulation').textContent = value ? 'Resolviendo mano…' : 'Simular mano automáticamente';
    }
    function makeParticipant(side) {
        const fieldset = element('fieldset', undefined, 'sim-participant');
        fieldset.append(element('legend', side === 'jugador' ? 'Jugador 1' : 'Jugador 2'));
        const perfil = element('label', 'Perfil guardado');
        const selector = element('select');
        selector.id = `${side}-perfil`;
        selector.addEventListener('input', evento => evento.stopPropagation());
        selector.addEventListener('change', evento => evento.stopPropagation());
        perfil.append(selector);
        const aplicar = element('button', 'Cargar perfil');
        aplicar.type = 'button';
        aplicar.id = `${side}-cargar-perfil`;
        aplicar.disabled = true;
        selector.addEventListener('change', () => { aplicar.disabled = !selector.value; });
        aplicar.addEventListener('click', () => cargarPerfil(side));
        const controlesPerfil = element('div', undefined, 'sim-perfil');
        controlesPerfil.append(perfil, aplicar);
        fieldset.append(controlesPerfil);
        const estadoMazo = element('p', undefined, 'sim-hint');
        estadoMazo.id = `${side}-estado-mazo`;
        fieldset.append(estadoMazo);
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
        fields.querySelector(`#${side}-municion`).addEventListener('input', event => {
            delete event.currentTarget.dataset.maximo;
        });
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
        const contador = element('h3', 'Ítems equipados');
        contador.id = `${side}-espacios`;
        contador.setAttribute('aria-live', 'polite');
        fieldset.append(contador);
        const items = element('div', undefined, 'sim-passives');
        items.id = `${side}-items`;
        items.addEventListener('change', () => contarEspacios(side));
        fieldset.append(items);
        $('participants').append(fieldset);
        $(`${side}-arma`).addEventListener('change', () => {
            const weapon = catalogs.armas.find(item => item.id === $(`${side}-arma`).value);
            if (weapon) $(`${side}-municion`).value = weapon.balas_base;
        });
    }
    function contarEspacios(side) {
        const inputs = [...$(`${side}-items`).querySelectorAll('input')];
        const seleccion = inputs.filter(input => input.checked);
        const capacidad = seleccion.reduce((total, input) => total + Number(input.dataset.extra), 4);
        const exceso = seleccion.length > capacidad ? ' · Quitá ítems para continuar' : '';
        $(`${side}-espacios`).textContent = `Ítems equipados · ${seleccion.length}/${capacidad}${exceso}`;
        for (const input of inputs) {
            input.disabled = !input.checked && seleccion.length >= capacidad && !Number(input.dataset.extra);
            input.setCustomValidity(input.checked && exceso ? 'Excediste los espacios de ítems.' : '');
        }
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
            if (!catalogs.armas.length) {const vacia=element('option','No hay armas guardadas');vacia.value='';weaponSelect.append(vacia);}
            for (const card of catalogs.cartas) {
                const option = element('option', `${card.nombre} · ${card.categoria}${card.grupo_arma ? ` · ${card.grupo_arma}` : ''}`);
                option.value = card.id;
                cardSelect.append(option);
            }
            if (!catalogs.cartas.length) {const vacia=element('option','No hay cartas guardadas');vacia.value='';cardSelect.append(vacia);}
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
            const items = $(`${side}-items`);
            items.replaceChildren();
            for (const item of catalogs.items || []) {
                const label = element('label', item.idacciones?.length ? item.nombre : `${item.nombre} · Por definir`);
                label.title = item.descripcion || '';
                const input = element('input');
                input.type = 'checkbox';
                input.value = item.id;
                input.dataset.extra = item.idacciones?.includes('ESPACIOS_EXTRA') ? item.parametros?.ESPACIOS_EXTRA?.cantidad ?? 2 : 0;
                input.checked = (configuration?.[side]?.items || []).includes(item.id);
                label.prepend(input);
                items.append(label);
            }
            if (!catalogs.items?.length) items.append(element('span', 'Sin ítems en este catálogo.', 'sim-hint'));
            contarEspacios(side);
            aplicarCombatiente(side, configuration?.[side] ?? {arma_id: catalogs.armas[0]?.id});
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
        mostrarPerfiles();
        setBusy(false);
    }

    function aplicarCombatiente(side, config) {
        const arma = catalogs.armas.find(item => item.id === config.arma_id);
        $(`${side}-arma`).value = arma?.id ?? '';
        const defaults = {vida: config.vida_maxima ?? 100, vida_maxima: 100, municion: arma?.balas_base ?? 0,
            precision: 1, penetracion: 0, resistencia: 0};
        for (const [campo, valor] of Object.entries(defaults)) $(`${side}-${campo}`).value = config[campo] ?? valor;
        $(`${side}-municion`).dataset.maximo = String(config.municion === null);
        for (const checkbox of $(`${side}-passives`).querySelectorAll('input')) {
            checkbox.checked = (config.pasivas ?? []).includes(checkbox.value);
        }
        hand[side] = [...(config.cartas ?? [])];
        mazos[side] = config.mazo ?? null;
        if (side === 'enemigo') personalidadEnemigo = config.personalidad_id ?? null;
        $(`${side}-estado-mazo`).textContent = mazos[side]
            ? `Mazo del perfil para combate completo · ${mazos[side].length} cartas` : '';
        renderHand(side);
    }

    function mostrarPerfiles() {
        for (const side of sides) {
            const selector = $(`${side}-perfil`);
            const anterior = selector.value;
            const opcionesPerfil = isExample ? [] : perfiles;
            selector.replaceChildren(new Option(isExample ? 'Ejemplo aislado' : 'Elegí un perfil', ''),
                ...opcionesPerfil.map(perfil => new Option(`${perfil.nombre} · ${perfil.tipo}`, perfil.id)));
            if (opcionesPerfil.some(perfil => perfil.id === anterior)) selector.value = anterior;
            selector.disabled = !opcionesPerfil.length;
            $(`${side}-cargar-perfil`).disabled = !selector.value;
        }
    }

    async function cargarPerfiles() {
        try {
            const guardados = await listAll('/jugadores');
            if (ciclo.signal.aborted) return;
            perfiles = guardados;
            mostrarPerfiles();
            $('profile-status').textContent = perfiles.length ? '' : 'Creá un perfil en la pestaña Jugadores para seleccionarlo acá.';
        } catch (error) {
            if (ciclo.signal.aborted) return;
            $('profile-status').textContent = `No se pudieron cargar los perfiles. ${error.message}`;
        }
    }

    function cargarPerfil(side) {
        if (busy || isExample || window.shooterSimulator.tableBusy) return;
        const perfil = perfiles.find(item => item.id === $(`${side}-perfil`).value);
        if (!perfil) return;
        const config = perfil.configuracion;
        const arma = catalogs.armas.find(item => item.id === config.arma_id);
        const idsCartas = new Set(catalogs.cartas.map(carta => carta.id));
        const idsPasivas = new Set(catalogs.pasivas.map(pasiva => pasiva.id));
        if (!arma || config.municion > arma.balas_base || [...config.cartas, ...(config.mazo ?? [])].some(id => !idsCartas.has(id))
                || config.pasivas.some(id => !idsPasivas.has(id))) {
            $('profile-status').textContent = 'El perfil tiene referencias o munición que requieren revisión. Actualizá los catálogos o editá el perfil.';
            return;
        }
        aplicarCombatiente(side, config);
        $('profile-status').textContent = `Se cargó ${perfil.nombre} en ${side === 'jugador' ? 'Jugador 1' : 'Jugador 2'}.`;
    }
    async function loadCatalogs() {
        const anterior = !isExample && graph ? configuration() : null;
        const equipados = Object.fromEntries(sides.map(side => [side,
            [...$(`${side}-items`).querySelectorAll('input:checked')].map(input => input.value)]));
        setBusy(true);
        $('catalog-status').textContent = 'Cargando catálogos…';
        try {
            const [cards, weapons, effects, items] = await Promise.all([listAll('/cartas'), listAll('/armas'), request('/efectos'), listAll('/items')]);
            catalogs = {cartas: cards, armas: weapons, pasivas: effects.filter(item => item.tipo === 'pasiva'), items};
            const preparacion = window.shooterCatalog.prepararCatalogo(catalogs, anterior);
            if (preparacion) for (const side of sides) preparacion[side].items = equipados[side].filter(id => items.some(item => item.id === id));
            isExample = false;
            populateCatalogs(preparacion);
            $('catalog-status').textContent = `${cards.length} cartas · ${weapons.length} armas · ${catalogs.pasivas.length} pasivas. ${!cards.length || !weapons.length ? 'Podés cargar el ejemplo aislado o crear contenido en las pestañas Cartas y Armas.' : `Manos preparadas: ${hand.jugador.filter(Boolean).length} cartas para el jugador 1 y ${hand.enemigo.length} para el jugador 2. Se preservaron las cartas elegidas que siguen guardadas.`}`;
        } catch (error) {
            $('catalog-status').textContent = error.message;
        } finally { setBusy(false); }
    }
    async function loadExample() {
        setBusy(true);
        $('catalog-status').textContent = 'Cargando ejemplo aislado…';
        try {
            const example = await request('/simulador/ejemplo');
            catalogs = {cartas: example.cartas, armas: example.armas, pasivas: example.pasivas, items: catalogs.items || []};
            isExample = true;
            populateCatalogs(example.configuracion);
            $('catalog-status').textContent = 'Ejemplo aislado cargado. Podés cambiar el orden y los valores; no se guarda nada en tus catálogos.';
            $('sim-status').textContent = 'Ejemplo listo para jugar en la mesa.';
        } catch (error) { $('catalog-status').textContent = error.message; }
        finally { setBusy(false); }
    }
    function configuration() {
        const config = {grafo: window.shooterGraphEditor.getGraph(), semilla: Number($('seed').value), ejemplo: isExample,
            cambio_arma_automatico: $('auto-weapon').checked};
        for (const side of sides) {
            config[side] = {arma_id: $(`${side}-arma`).value, cartas: hand[side].filter(Boolean), pasivas: [...$(`${side}-passives`).querySelectorAll('input:checked')].map(input => input.value)};
            const items = [...$(`${side}-items`).querySelectorAll('input:checked')].map(input => input.value);
            if (items.length) config[side].items = items;
            if (mazos[side]) config[side].mazo = mazos[side];
            for (const key of ['vida', 'vida_maxima', 'municion', 'precision', 'penetracion', 'resistencia']) config[side][key] = Number($(`${side}-${key}`).value);
        }
        for (const side of sides) {
            if ($(`${side}-municion`).dataset.maximo === 'true') config[side].municion = null;
        }
        if (personalidadEnemigo) config.enemigo.personalidad_id = personalidadEnemigo;
        config.decisiones = [...hand.jugador];
        return config;
    }
    function clearSimulation() {
        window.dispatchEvent(new CustomEvent('shooter-scenario-change'));
        limpiarRecorrido();
    }
    function limpiarRecorrido() {
        if (!simulation) return;
        simulation = null;
        current = -1;
        $('sim-result').hidden = true;
        $('state-inspector').hidden = true;
        $('trace-list').replaceChildren();
        $('trace-filters').hidden = true;
        $('variable-history').hidden = true;
        for (const id of ['previous-step', 'next-step', 'end-step', 'step-range']) $(id).disabled = true;
        $('step-range').value = 0;
        $('step-label').textContent = 'Sin simulación';
        $('step-description').textContent = 'Jugá en la mesa para ver el recorrido.';
        $('step-events').textContent = '';
        $('sim-status').textContent = '';
        window.shooterGraphEditor?.showStep({pasos:[], current:-1});
        window.shooterHandGraph?.showStep({pasos:[], current:-1});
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
            panel.append(element('p', `Vida ${state.vida} / ${state.vida_maxima}${state.arma_mostrada === false ? '' : ` · Munición ${state.municion} / ${state.capacidad}`}`));
            const base = state.arma_mostrada !== false && state.arma_activa ? ` · Daño base: ${state.arma_activa.dano_base}` : '';
            panel.append(element('p', `Arma: ${state.arma_mostrada === false ? 'Sin arma' : state.arma_nombre}${base} · Daño pendiente: ${state.dano_pendiente}`));
            if (state.dano_diferido) panel.append(element('p', `Daño al cierre de la mano: ${state.dano_diferido}`));
            panel.append(element('p', `Mano (${state.mano.length}): ${state.mano.map(card => card.nombre).join(', ') || 'vacía'}`));
            panel.append(element('p', `Carta seleccionada: ${state.seleccionada?.nombre || 'ninguna'}`));
            panel.append(element('p', `Descarte (${state.descarte.length}): ${state.descarte.map(card => card.nombre).join(', ') || 'vacío'}`));
            panel.append(element('p', `Estados: ${state.estados.join(', ') || 'ninguno'}`));
            summary.append(panel);
        }
    }
    function snapshot(index) {
        return simulation.pasos[index]?.estado || simulation.inicial;
    }
    function nombrePaso(paso) {
        const grafoPaso = paso.grafo === 'mano' ? window.shooterHandGraph?.grafo : graph;
        return grafoPaso?.nodos.find(node => node.id === paso.nodo)?.etiqueta || paso.nodo;
    }
    function opciones(select, entradas, anterior) {
        select.replaceChildren(...entradas.map(([valor, nombre]) => new window.Option(nombre, valor)));
        if (entradas.some(([valor]) => String(valor) === anterior)) select.value = anterior;
    }
    function acotarRecorrido(turno) {
        const mano = Number($('trace-hand').value);
        const enMano = paso => (paso.mano ?? 1) === mano;
        const turnos = [...new Set(simulation.pasos.filter(paso => enMano(paso) && paso.turno > 0 && paso.grafo !== 'mano').map(paso => paso.turno))];
        opciones($('trace-turn'), [['', 'Mano entera'], ...turnos.map(n => [n, `Turno ${n}`])], turno);
        const seleccionado = Number($('trace-turn').value);
        const incluido = paso => enMano(paso) && (!seleccionado || paso.turno === seleccionado);
        const inicio = simulation.pasos.findIndex(incluido);
        first = Math.max(0, inicio);
        last = simulation.pasos.findLastIndex(incluido);
    }
    function mostrarEvolucion() {
        const side = $('variable-side').value;
        const leer = variables[Number($('variable-field').value)][1];
        const filas = document.createDocumentFragment();
        let anterior;
        for (let i = first - 1; i <= last; i++) {
            const valor = leer(snapshot(i)[side]);
            const texto = typeof valor === 'object' && valor !== null
                ? JSON.stringify(valor, null, 2) : String(valor ?? '—');
            if (i > first - 1 && texto === anterior) continue;
            anterior = texto;
            const fila = element('tr');
            const celda = element('td');
            const nombre = i === first - 1 ? 'Estado inicial de la selección' : `${i - first + 1}. ${nombrePaso(simulation.pasos[i])}`;
            const boton = element('button', nombre);
            boton.type = 'button';
            boton.addEventListener('click', () => selectStep(i, true));
            celda.append(boton);
            const cambio = element('td');
            cambio.append(element('pre', texto));
            fila.append(celda, cambio);
            filas.append(fila);
        }
        $('variable-values').replaceChildren(filas);
    }
    function selectStep(index, centrar = false) {
        if (!simulation) return;
        const inicial = first - 1;
        current = Math.max(inicial, Math.min(index, last));
        const step = current >= first ? simulation.pasos[current] : null;
        const total = last - first + 1;
        $('previous-step').disabled = current <= inicial;
        $('next-step').disabled = current >= last;
        $('end-step').disabled = current >= last;
        $('step-range').disabled = !total;
        $('step-range').max = total;
        $('step-range').value = current - inicial;
        $('step-label').textContent = step ? `Paso ${current - inicial} de ${total} · Turno ${step.turno}${step.actor ? ` · ${step.actor === 'jugador' ? 'Jugador' : 'Rival'}` : ''}` : `Estado inicial de la selección · ${total} pasos`;
        $('step-description').textContent = step?.detalle || 'Avanzá para ver el primer nodo de la selección.';
        $('step-events').textContent = step ? [step.rama && `Salida: ${step.rama}`, step.eventos?.length && `Momentos: ${step.eventos.join(' · ')}`].filter(Boolean).join(' · ') : '';
        for (const [tipo, editor] of [['turno', window.shooterGraphEditor], ['mano', window.shooterHandGraph]]) {
            const anteriores = simulation.pasos.slice(first, current + 1).filter(paso => (paso.grafo || 'turno') === tipo);
            editor?.showStep({pasos:anteriores, current:anteriores.length - 1});
        }
        const list = $('trace-list');
        list.replaceChildren();
        const start = Math.max(first, current - 15);
        for (let i = start; i <= Math.min(last, start + 39); i++) {
            const item = simulation.pasos[i];
            const li = element('li');
            const button = element('button', `${i - inicial}. ${nombrePaso(item)}`);
            button.type = 'button';
            button.title = item.detalle;
            if (i === current) button.setAttribute('aria-current', 'step');
            button.addEventListener('click', () => selectStep(i, true));
            li.append(button);
            list.append(li);
        }
        renderState(snapshot(step ? current - 1 : inicial), snapshot(current));
        if (centrar && step) centerCurrentNode();
    }
    function centerCurrentNode() {
        const paso = simulation?.pasos[current];
        const editor = paso?.grafo === 'mano' ? window.shooterHandGraph : window.shooterGraphEditor;
        editor?.centerCurrentNode(paso?.nodo || graph?.inicio);
    }
    const ciclo = new AbortController();
    window.addEventListener('shooter-graph-change', event => {
        graph = event.detail;
        clearSimulation();
    }, {signal: ciclo.signal});
    function showResult(result, mesa = false) {
        const continuar = mesa && simulation;
        const posicion = current;
        const mano = continuar ? $('trace-hand').value : String(result.numero_mano ?? 1);
        const turno = continuar ? $('trace-turn').value : '';
        simulation = result;
        const manos = [...new Set(result.pasos.map(paso => paso.mano ?? 1))];
        opciones($('trace-hand'), (manos.length ? manos : [1]).map(n => [n, `Mano ${n}`]), mano);
        acotarRecorrido(turno);
        $('trace-filters').hidden = false;
        $('variable-history').hidden = false;
        const labels = {esperando_item: 'Esperando elección de ítem', esperando_mano: 'Esperando selección de mano', esperando_jugadas: 'Esperando las jugadas del turno', victoria: 'Victoria del jugador', derrota: 'Victoria del rival', empate: 'Empate', mano_finalizada: 'Mano completada', sin_jugadas: 'Sin jugadas disponibles'};
        $('sim-result').hidden = false;
        $('result-title').textContent = labels[result.resultado] || result.resultado;
        const cantidad = result.turnos_resueltos ?? (result.turnos - Number(result.resultado === 'esperando_jugadas'));
        $('result-description').textContent = `${result.numero_mano ? `Mano ${result.numero_mano} · ` : ''}${cantidad} turnos · Semilla ${result.semilla} · ${result.pasos.length} pasos.`;
        $('sim-status').textContent = 'Explorá los pasos registrados y la evolución de las variables en el recorrido.';
        selectStep(continuar ? posicion : first - 1);
        mostrarEvolucion();
    }
    window.shooterSimulator = {
        configuration: completa => {
            if (!catalogs.armas.length || !graph) throw Error('Cargá el ejemplo o las armas y cartas guardadas antes de iniciar la mesa.');
            if (!$('sim-form').checkValidity()) {
                $('sim-setup').open = true;
                $('sim-form').reportValidity();
                throw Error('Completá los valores iniciales del simulador.');
            }
            if (!completa && !hand.jugador.some(Boolean) && !hand.enemigo.some(Boolean)) {
                $('sim-setup').open = true;
                throw Error('Agregá cartas a las manos antes de iniciar la mesa, o cargá el ejemplo.');
            }
            if (window.shooterGraphEditor.pending) throw Error('Esperá a que termine la operación del grafo.');
            return configuration();
        },
        showResult: result => showResult(result, true),
        limpiarRecorrido,
        explorarTurno(mano, turno) {
            if (!simulation) return;
            $('trace-hand').value = mano;
            acotarRecorrido(String(turno));
            selectStep(first, true);
            mostrarEvolucion();
        },
        tableBusy: false,
    };
    function cambiarModo(nuevo) {
        if (nuevo === modo || busy || window.shooterSimulator.tableBusy) return;
        modo = nuevo;
        const completo = modo === 'completo';
        $('mode-hand').setAttribute('aria-pressed', String(!completo));
        $('mode-complete').setAttribute('aria-pressed', String(completo));
        $('mode-description').textContent = completo
            ? 'Elegí tu mano entre diez cartas al inicio de cada mano. Jugá hasta resolver el combate.'
            : 'Jugá la mano preparada en la mesa o resolvela automáticamente desde Preparación.';
        $('run-simulation').hidden = completo;
        $('download-auto-history').hidden = completo || !historialAutomatico;
        $('participants').classList.toggle('sim-complete-setup', completo);
        limpiarRecorrido();
        window.dispatchEvent(new CustomEvent('shooter-mode-change', {detail:modo}));
    }
    $('mode-hand').addEventListener('click', () => cambiarModo('mano'));
    $('mode-complete').addEventListener('click', () => cambiarModo('completo'));
    $('sim-form').addEventListener('submit', async event => {
        event.preventDefault();
        if (modo !== 'mano' || busy || window.shooterSimulator.tableBusy) return;
        if (window.shooterGraphEditor.pending) return void ($('sim-status').textContent = 'Esperá a que termine la operación del grafo.');
        if (!hand.jugador.some(Boolean) && !hand.enemigo.some(Boolean)) return void ($('sim-status').textContent = 'Agregá al menos una carta a alguna de las dos manos.');
        window.dispatchEvent(new CustomEvent('shooter-scenario-change', {detail:'mano'}));
        setBusy(true);
        $('sim-status').textContent = 'El backend está resolviendo la mano…';
        try {
            const solicitud = configuration();
            const ruta = '/simulador';
            historialAutomatico = crearHistorial('mano-automatica');
            const result = await registrarOperacion(historialAutomatico, 'simular', ruta, solicitud, () => request(ruta, {
                method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(solicitud),
            }));
            showResult(result);
        } catch (error) { $('sim-status').textContent = error.message; }
        finally {
            $('download-auto-history').hidden = !historialAutomatico;
            setBusy(false);
        }
    });
    $('download-auto-history').addEventListener('click', () => descargarHistorial(historialAutomatico));
    $('sim-form').addEventListener('input', clearSimulation);
    $('sim-form').addEventListener('change', clearSimulation);
    $('load-example').addEventListener('click', loadExample);
    $('refresh-profiles').addEventListener('click', async () => {
        if (busy || window.shooterSimulator.tableBusy) return;
        await loadCatalogs();
        await cargarPerfiles();
    });
    window.addEventListener('shooter-jugadores-change', cargarPerfiles, {signal: ciclo.signal});
    $('reload-catalogs').addEventListener('click', async () => {
        const local = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);
        if (local && !window.confirm('¿Restaurar la copia del Shooter? Esto reemplaza cartas, armas, efectos, grafos, catálogos y mapas locales.')) return;
        setBusy(true);
        $('catalog-status').textContent = 'Insertando el catálogo incluido…';
        try {
            await request(local ? '/catalogo/cargar?restaurar=true' : '/catalogo/cargar', {method:'POST'});
            if (local) {
                window.localStorage.removeItem('shooter.glosario.visibilidad');
                window.location.reload();
                return;
            }
            await loadCatalogs();
        } catch (error) {
            $('catalog-status').textContent = error.message;
        } finally {
            setBusy(false);
        }
    });
    opciones($('variable-field'), variables.map(([nombre], i) => [i, nombre]));
    for (const id of ['trace-hand', 'trace-turn']) {
        $(id).addEventListener('change', () => {
            acotarRecorrido(id === 'trace-hand' ? '' : $('trace-turn').value);
            selectStep(first - 1);
            mostrarEvolucion();
        });
    }
    for (const id of ['variable-side', 'variable-field']) $(id).addEventListener('change', mostrarEvolucion);
    $('previous-step').addEventListener('click', () => selectStep(current - 1, true));
    $('next-step').addEventListener('click', () => selectStep(current + 1, true));
    $('end-step').addEventListener('click', () => selectStep(last, true));
    $('step-range').addEventListener('input', event => selectStep(first - 1 + Number(event.target.value), true));
    for (const side of sides) makeParticipant(side);
    (async () => {
        try {
            if (!window.shooterGraphEditor?.setGraph) await new Promise((resolve,reject) => {
                const listo=()=>{clearTimeout(timer);resolve();};
                const timer=setTimeout(()=>{window.removeEventListener('shooter-editor-ready',listo);reject(Error('No se pudo cargar el editor. Recargá la página.'));},15000);
                window.addEventListener('shooter-editor-ready',listo,{once:true, signal:ciclo.signal});
            });
            graph = await request('/simulador/grafo');
            if (!ciclo.signal.aborted) window.shooterGraphEditor.setGraph(graph);
        }
        catch (error) { $('sim-status').textContent = error.message; }
        if (!ciclo.signal.aborted) await loadCatalogs();
        if (!ciclo.signal.aborted) await cargarPerfiles();
    })();
    return () => ciclo.abort();
}
