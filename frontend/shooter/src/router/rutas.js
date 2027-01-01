export const secciones = [
    {id: 'cartas', etiqueta: 'Cartas', titulo: 'Cartas del shooter', vista: 'catalogos'},
    {id: 'efectos', etiqueta: 'Efectos y pasivas', titulo: 'Efectos y pasivas', vista: 'catalogos'},
    {id: 'acciones', etiqueta: 'Acciones', titulo: 'Catálogo de acciones', vista: 'catalogos'},
    {id: 'momentos', etiqueta: 'Momentos', titulo: 'Momentos del combate', vista: 'catalogos'},
    {id: 'variables', etiqueta: 'Variables', titulo: 'Variables generales del combate', vista: 'catalogos'},
    {id: 'armas', etiqueta: 'Armas', titulo: 'Armas del shooter', vista: 'armas'},
    {id: 'jugadores', etiqueta: 'Jugadores', titulo: 'Jugadores y enemigos', vista: 'jugadores'},
    {id: 'mapas', etiqueta: 'Mapas', titulo: 'Mapas del shooter', vista: 'mapas'},
    {id: 'simulador', etiqueta: 'Simulador', titulo: 'Simulador de Shooter', vista: 'simulador'},
    {id: 'items', etiqueta: 'Ítems', titulo: 'Ítems del shooter', vista: 'items'},
];

export function leerRuta(busqueda) {
    const params = new URLSearchParams(busqueda);
    const seccion = secciones.find(({id}) => id === params.get('tab')) ?? secciones[0];
    return {seccion, mapa: seccion.id === 'mapas' ? params.get('mapa') || null : null};
}

export function rutaShooter(tab, mapa) {
    const params = new URLSearchParams({seccion: 'shooter', tab});
    if (tab === 'mapas' && mapa) params.set('mapa', mapa);
    return '/admin/juegos?' + params;
}

export function registrarVisita(estado, ruta) {
    const {seccion} = ruta;
    return {
        ruta,
        visitadas: new Set([...(estado?.visitadas ?? []), seccion.id]),
        catalogoActivo: seccion.vista === 'catalogos' ? seccion.id : estado?.catalogoActivo ?? null,
    };
}
