import pytest

from app.features.shooter.terminos import contar_terminos


@pytest.mark.unit
@pytest.mark.parametrize("texto, cantidad", [
    ("", 0),
    ("Temporal. Dispara 2 veces gratis. STACKEABLE.", 3),
    ("Atemporal. Daño base. Dispara 3 veces más.", 0),
    ("[[gratuito|Recarga gratis]] [[stackeable]] [[desconocido|gratis]] [[sumar]]", 2),
    (r"Recarga.\nRecarga. Llena el cargador.", 3),
])
def test_terminos_visibles_por_defecto(texto, cantidad):
    assert contar_terminos(texto) == cantidad
