const base = '/api/admin/shooter';

export class ErrorSolicitud extends Error {
    constructor(status, detalle) {
        const errores = Array.isArray(detalle) ? detalle : [];
        const mensaje = typeof detalle === 'string' ? detalle : errores.map(error => error.msg).filter(Boolean).join('\n');
        super(mensaje || (status === 401 || status === 403
            ? 'Ingresá al panel con una cuenta administradora.'
            : 'No se pudo completar la solicitud.'));
        this.name = 'ErrorSolicitud';
        this.status = status;
        this.detalle = detalle;
    }
}

export function erroresPorCampo(error) {
    if (error.status !== 422 || !Array.isArray(error.detalle)) return {};
    return Object.fromEntries(error.detalle
        .filter(({loc, msg}) => loc?.[0] === 'body' && loc.length > 1 && msg)
        .map(({loc, msg}) => [loc.slice(1).join('.'), msg]));
}

export function request(path, body, method = 'POST', signal) {
    return enviar(base + path, body, method, signal, globalThis.shooterSession?.headers());
}

export function requestAuth(path, body, signal) {
    return enviar('/api/auth' + path, body, 'POST', signal);
}

async function enviar(url, body, method, signal, headers) {
    const controller = new AbortController();
    const cancelar = () => controller.abort();
    if (signal?.aborted) cancelar();
    else signal?.addEventListener('abort', cancelar, {once: true});
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
        const multipart = body instanceof globalThis.FormData;
        const response = await fetch(url, {
            signal: controller.signal,
            method: body === undefined ? 'GET' : method,
            headers: {...(multipart ? {} : {'Content-Type': 'application/json'}), ...headers},
            ...(body === undefined ? {} : {body: multipart ? body : JSON.stringify(body)}),
        });
        if (!response.ok) {
            const data = await response.json().catch(error => {
                if (controller.signal.aborted) throw error;
                return null;
            });
            throw new ErrorSolicitud(response.status, data?.detail);
        }
        return response.status === 204 ? null : await response.json();
    } catch (error) {
        if (!signal?.aborted && error.name === 'AbortError') throw Error('La solicitud tardó demasiado. Se canceló; podés volver a intentar.');
        throw error;
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancelar);
    }
}
