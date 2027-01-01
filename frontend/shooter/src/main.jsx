import React from 'react';
import {createRoot} from 'react-dom/client';
import PanelShooter from './layout/PanelShooter';
import {PreferenciasGlosario} from './compartido/glosario/PreferenciasGlosario';
import 'bootstrap/dist/css/bootstrap.css';
import './layout/panel.css';
import './layout/narrativo.css';

class ShooterPanel extends HTMLElement {
    connectedCallback() {
        this.classList.add('shooter-bootstrap');
        this.dataset.bsTheme = 'dark';
        this.root = createRoot(this);
        this.root.render(<PreferenciasGlosario><PanelShooter/></PreferenciasGlosario>);
    }

    disconnectedCallback() {
        this.root.unmount();
    }
}

window.customElements.define('shooter-panel', ShooterPanel);
