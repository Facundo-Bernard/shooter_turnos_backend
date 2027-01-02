import React from 'react';
import {createRoot} from 'react-dom/client';
import AdministradorShooter from './layout/AdministradorShooter';
import {PreferenciasGlosario} from './compartido/glosario/PreferenciasGlosario';
import 'bootstrap/dist/css/bootstrap.css';
import './layout/panel.css';

class ShooterPanel extends HTMLElement {
    connectedCallback() {
        this.classList.add('shooter-bootstrap');
        this.dataset.bsTheme = 'dark';
        this.root = createRoot(this);
        this.root.render(<PreferenciasGlosario><AdministradorShooter/></PreferenciasGlosario>);
    }

    disconnectedCallback() {
        this.root.unmount();
    }
}

window.customElements.define('shooter-panel', ShooterPanel);
