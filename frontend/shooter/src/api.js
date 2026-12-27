const base = '/api/admin/shooter';
export async function request(path, body, method = 'POST') {
    let token;
    for (const storage of [localStorage, sessionStorage]) {
        try {token = JSON.parse(storage.getItem('asistodo_operador_session') || 'null')?.token;} catch { /* Puede no haber sesión aquí. */ }
        if (token) break;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetch(base + path, {
            signal: controller.signal,
            method: body === undefined ? 'GET' : method,
            headers: {'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})},
            ...(body === undefined ? {} : {body: JSON.stringify(body)}),
        });
        const data = await response.json();
        if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : data.detail?.map(e => e.msg).join('\n') || 'No se pudo completar la solicitud.');
        return data;
    } catch (error) {
        if (error.name === 'AbortError') throw Error('La solicitud tardó demasiado. Se canceló; podés volver a intentar.');
        throw error;
    } finally {
        clearTimeout(timer);
    }
}
