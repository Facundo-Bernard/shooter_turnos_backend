// Recupera la sesión del panel. El servidor sigue validando firma y permisos.
(() => {
    const key = 'asistodo_operador_session';

    function read(storageName) {
        try {
            const session = JSON.parse(window[storageName].getItem(key));
            if (typeof session?.token !== 'string') return null;
            const segments = session.token.split('.');
            if (segments.length !== 3) return null;
            const payload = JSON.parse(atob(segments[1].replace(/-/g, '+').replace(/_/g, '/')));
            if (payload.exp && payload.exp * 1000 <= Date.now()) return null;
            return session;
        } catch {
            return null;
        }
    }

    function session() {
        const saved = read('localStorage');
        if (saved) return saved;
        const current = read('sessionStorage');
        if (!current) return null;
        const {user, email, token, loginTime} = current;
        const tipoUsuario = current.tipoUsuario ?? current.tipo_usuario ?? current.rol;

        try {
            window.localStorage.setItem(key, JSON.stringify({user, email, token, tipoUsuario, loginTime}));
        } catch {
            // Cuando el almacenamiento persistente está bloqueado, se usa la sesión de esta pestaña.
        }
        return current;
    }

    window.shooterSession = {
        clear() {
            for (const storage of ['localStorage', 'sessionStorage']) {
                try {
                    window[storage].removeItem(key);
                } catch {
                    // El navegador puede bloquear el almacenamiento.
                }
            }
        },
        headers() {
            const token = session()?.token;
            return token ? {Authorization: 'Bearer ' + token} : {};
        },
    };
})();
