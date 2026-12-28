const base = '/api/admin/shooter';
export async function request(path, body, method = 'POST', signal) {
    const controller = new AbortController();
    const cancelar = () => controller.abort();
    if (signal?.aborted) cancelar();
    else signal?.addEventListener('abort', cancelar, {once: true});
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetch(base + path, {
            signal: controller.signal,
            method: body === undefined ? 'GET' : method,
            headers: {'Content-Type': 'application/json', ...globalThis.shooterSession?.headers()},
            ...(body === undefined ? {} : {body: JSON.stringify(body)}),
        });
        const data = await response.json();
        if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : data.detail?.map(e => e.msg).join('\n') || 'No se pudo completar la solicitud.');
        return data;
    } catch (error) {
        if (!signal?.aborted && error.name === 'AbortError') throw Error('La solicitud tardó demasiado. Se canceló; podés volver a intentar.');
        throw error;
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancelar);
    }
}
