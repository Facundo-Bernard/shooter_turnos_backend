async function shooterMapasApi(path, payload) {
    const headers = {Accept: "application/json"};
    for (const storage of [localStorage, sessionStorage]) {
        try {
            const session = JSON.parse(storage.getItem("asistodo_operador_session") || "null");
            if (session?.token) {
                headers.Authorization = `Bearer ${session.token}`;
                break;
            }
        } catch {
            // El backend también admite la cookie de sesión del panel.
        }
    }
    if (payload !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(`/api/admin/shooter${path}`, {
        method: payload === undefined ? "GET" : "POST",
        headers,
        body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const message = response.status === 401 || response.status === 403
            ? "Iniciá sesión en el panel de administración para continuar."
            : typeof data.detail === "string" ? data.detail : "No se pudo completar la operación.";
        const error = new Error(message);
        error.status = response.status;
        throw error;
    }
    return response.json();
}
