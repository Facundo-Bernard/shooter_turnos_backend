// Marco visual del administrador para los editores estáticos existentes.
(() => {
    const main = document.querySelector('main');
    const page = document.body.classList.contains('shooter-simulator') ? 'simulador' : document.body.classList.contains('shooter-weapons') ? 'armas' : 'mapas';
    const exploring = document.body.classList.contains('shooter-explore');
    const title = exploring ? 'Exploración del mapa' : page === 'simulador' ? 'Simulador de una mano' : page === 'armas' ? 'Armas del shooter' : 'Mapas del shooter';
    const paths = {
        crown: 'm2 5 5 5 5-7 5 7 5-5-3 14H5L2 5Zm4 17h12',
        summary: 'm12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z',
        user: 'M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
        shield: 'm12 3 9 4v5c0 5-9 10-9 10S3 17 3 12V7l9-4Z',
        calendar: 'M5 5h14v16H5V5Zm3-3v6m8-6v6M5 11h14',
        coins: 'M14 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm4 4a5 5 0 1 1-7 7M9 6v4m7 5v4',
        bag: 'M5 4h14l2 5v12H3V9l2-5Zm-2 5h18M8 12a4 4 0 0 0 8 0',
        message: 'M3 4h18v14H8l-5 4V4Z',
        back: 'm14 6-6 6 6 6'
    };
    const icon = name => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"></path></svg>`;
    const sections = [
        ['resumen', 'Resumen', 'summary'], ['jugadores', 'Jugadores', 'user'],
        ['narrativo', 'Narrativo V2', 'crown'], ['shooter', 'Shooter por turnos', 'shield'],
        ['desafios', 'Desafíos', 'calendar'], ['economia', 'Economía', 'coins'],
        ['planes', 'Planes', 'bag'], ['consejos', 'Consejos', 'message']
    ];
    const link = ([id, label, glyph]) => `<a href="/admin/juegos?seccion=${id}"${id === 'shooter' ? ' aria-current="page"' : ''}>${icon(glyph)}${label}</a>`;
    const menu = `<nav aria-label="Panel administrador"><p class="shooter-menu-label">Panel</p>${sections.slice(0, 2).map(link).join('')}<p class="shooter-menu-label">Herramientas</p>${sections.slice(2).map(link).join('')}</nav>`;
    const aside = document.createElement('aside');
    aside.className = 'shooter-sidebar';
    aside.innerHTML = `<a class="shooter-brand" href="/admin/juegos"><span>${icon('crown')}</span><span><strong>CogniJuegos</strong><small>Torre de Control</small></span></a>${menu}`;
    const header = document.createElement('header');
    header.className = 'shooter-header';
    header.innerHTML = `<a class="shooter-summary" href="/admin/juegos">${icon('back')}Resumen</a><div><strong>Shooter por turnos</strong><span>Editor de cartas y acciones</span></div><div class="shooter-account"><div class="shooter-operator"><strong></strong><span></span></div></div>`;
    const session = window.shooterSession.read();
    header.querySelector('.shooter-operator strong').textContent = session?.user || 'Operador';
    header.querySelector('.shooter-operator span').textContent = session?.email || '';
    if (!session || session.email === 'shooter@localhost') {
        const login = document.createElement('a');
        login.className = 'shooter-summary shooter-login';
        login.href = '/admin/login?cuenta=1';
        login.textContent = 'Iniciar sesión';
        header.querySelector('.shooter-account').append(login);
    }
    const tabs = document.createElement('nav');
    tabs.className = 'shooter-tabs';
    tabs.setAttribute('aria-label', 'Administración del shooter');
    for (const [id, label] of [['cartas', 'Cartas'], ['efectos', 'Efectos y pasivas'], ['acciones', 'Acciones'], ['momentos', 'Momentos'], ['variables', 'Variables'], ['armas', 'Armas'], ['mapas', 'Mapas'], ['simulador', 'Simulador']]) {
        const a = document.createElement('a');
        a.href = ['armas', 'mapas', 'simulador'].includes(id) ? `/admin/shooter-${id}.html` : `/admin/juegos?seccion=shooter&tab=${id}`;
        a.textContent = label;
        if (id === page) a.setAttribute('aria-current', 'page');
        tabs.append(a);
    }
    const heading = exploring ? main.querySelector('h1') : document.createElement('h2');
    heading.className = 'shooter-page-title';
    if (!exploring) heading.textContent = title;
    const mobile = document.createElement('details');
    mobile.className = 'shooter-mobile-nav';
    mobile.innerHTML = `<summary>Menú del panel</summary>${menu}`;
    const content = document.createElement('div');
    content.className = 'shooter-content';
    document.body.classList.add('shooter-integrated');
    main.prepend(heading, tabs);
    content.append(header, mobile, main);
    document.body.prepend(aside, content);
})();
