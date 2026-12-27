import React, {memo} from "react";

export default memo(function ArmasContenido() {
    return <>
<form id="form">
<label>Nombre<input id="nombre" required maxLength="160" /></label>
<label>Daño base<input id="dano" type="number" min="0.01" step="any" required /></label>
<label>Balas base<input id="balas" type="number" min="1" step="1" required /></label>
<label>Imagen<input id="file" type="file" accept="image/png,image/jpeg,image/webp" /></label>
<img id="preview" hidden alt="Vista previa" />
<p><button id="save">Guardar arma</button> <button type="button" id="cancel">Limpiar</button></p>
</form>
<p id="status" role="status"></p>
<h2>Armas guardadas</h2><section id="list"></section>
<button id="more" hidden>Ver más</button>
    </>;
});
