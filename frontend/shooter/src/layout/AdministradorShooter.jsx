import {useEffect, useState} from 'react';
import {request, requestAuth} from '../compartido/datos/api';
import {Boton, EstadoVista, Panel} from '../compartido/ui/Panel';
import PanelShooter from './PanelShooter';

function tomarTicket() {
    const url = new URL(window.location.href);
    const ticket = url.searchParams.get('ticket');
    if (ticket !== null) {
        url.searchParams.delete('ticket');
        window.history.replaceState(window.history.state, '', url);
    }
    return ticket?.trim();
}

async function verificarAcceso(signal) {
    try {
        await request('/catalogo', undefined, 'GET', signal);
    } catch (error) {
        if (![401, 403].includes(error.status) || !window.shooterSession?.headers().Authorization) throw error;
        window.shooterSession.clear();
        await request('/catalogo', undefined, 'GET', signal);
    }
}

function Acceso({ocupado, error, onIngresar}) {
    return <Panel titulo="Ingresar al panel" className="shooter-acceso mx-auto">
        <form className="d-flex flex-column gap-3" onSubmit={onIngresar}>
            <label>Correo o usuario
                <input className="form-control" name="usuario" autoComplete="username" required disabled={ocupado}/>
            </label>
            <label>Contraseña
                <input className="form-control" type="password" name="clave" autoComplete="current-password" required disabled={ocupado}/>
            </label>
            <EstadoVista estado="error" mensaje={error}/>
            <Boton type="submit" principal disabled={ocupado}>{ocupado ? 'Ingresando…' : 'Ingresar'}</Boton>
        </form>
    </Panel>;
}

export default function AdministradorShooter() {
    const [comprobando, setComprobando] = useState(true);
    const [autorizado, setAutorizado] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        const {signal} = controller;
        async function iniciar() {
            const ticket = tomarTicket();
            try {
                if (ticket) {
                    window.shooterSession?.clear();
                    await requestAuth('/sso/canjear-ticket', {ticket}, signal);
                }
                await verificarAcceso(signal);
                setAutorizado(true);
            } catch (error) {
                if (!signal.aborted && (ticket || error.status !== 401)) setError(error.message);
            } finally {
                if (!signal.aborted) setComprobando(false);
            }
        }
        iniciar();
        return () => controller.abort();
    }, []);

    async function ingresar(evento) {
        evento.preventDefault();
        if (ocupado) return;
        const campos = new window.FormData(evento.currentTarget);
        const usuario = campos.get('usuario').trim().toLowerCase();
        const password = campos.get('clave').trim();
        if (!usuario || !password) {
            setError('Completá el usuario y la contraseña.');
            return;
        }
        setError('');
        setOcupado(true);
        try {
            window.shooterSession?.clear();
            const email = usuario.includes('@') ? usuario : usuario + '@sistemas.com';
            await requestAuth('/login-sistemas', {email, password});
            await verificarAcceso();
            setAutorizado(true);
        } catch (error) {
            setError(error.message);
        } finally {
            setOcupado(false);
        }
    }

    async function cerrarSesion() {
        if (ocupado) return;
        setError('');
        setOcupado(true);
        try {
            await requestAuth('/logout', {});
            window.shooterSession?.clear();
            setAutorizado(false);
        } catch (error) {
            setError(error.message);
        } finally {
            setOcupado(false);
        }
    }

    return <>
        <header className="shooter-admin-bar d-flex align-items-center justify-content-between gap-3 px-3 px-md-4 py-3">
            <strong>Shooter por turnos</strong>
            {autorizado && <Boton disabled={ocupado} onClick={cerrarSesion}>Cerrar sesión</Boton>}
        </header>
        <main className="shooter-admin-main mx-auto p-3 p-md-4">
            {comprobando ? <EstadoVista estado="cargando" mensaje="Comprobando acceso…"/>
                : autorizado ? <>
                    <EstadoVista estado="error" mensaje={error} className="mb-3"/>
                    <PanelShooter/>
                </> : <Acceso ocupado={ocupado} error={error} onIngresar={ingresar}/>}
        </main>
    </>;
}
