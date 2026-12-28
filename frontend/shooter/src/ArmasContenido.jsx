import React, {memo} from "react";
import {Boton, Panel} from "./Panel";

export default memo(function ArmasContenido() {
    return <>
<Panel as="form" id="form">
<label>Nombre<input id="nombre" required maxLength="160" /></label>
<label>DaÃ±o base<input id="dano" type="number" min="0.01" step="any" required /></label>
<label>Balas base<input id="balas" type="number" min="1" step="1" required /></label>
<label>Imagen<input id="file" type="file" accept="image/png,image/jpeg,image/webp" /></label>
<img id="preview" hidden alt="Vista previa" />
<p><Boton id="save" type="submit" principal>Guardar arma</Boton> <Boton id="cancel">Limpiar</Boton></p>
</Panel>
<p id="status" role="status"></p>
<h2>Armas guardadas</h2><section id="list"></section>
<button id="more" hidden>Ver mÃ¡s</button>
    </>;
});
