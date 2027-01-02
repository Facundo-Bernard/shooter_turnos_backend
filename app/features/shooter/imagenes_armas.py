import io
import re
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image

# Los volúmenes instalados ya tienen las imágenes de armas en este directorio.
directorio_imagenes_armas = Path(__file__).resolve().parents[2] / "static" / "narrative" / "armas"


async def guardar_imagen_arma(file: UploadFile) -> dict:
    contenido = await file.read()
    if not contenido:
        raise HTTPException(status_code=400, detail="El archivo enviado está vacío.")

    try:
        with Image.open(io.BytesIO(contenido)) as original:
            con_transparencia = original.mode in ("RGBA", "LA") or "transparency" in original.info
            imagen = original.convert("RGBA" if con_transparencia else "RGB")
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="No se pudo decodificar la imagen.") from exc

    imagen.thumbnail((600, 450), Image.Resampling.LANCZOS)
    nombre_original = Path(file.filename or "imagen").stem
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", nombre_original).strip("_").lower()[:30]
    nombre = f"{slug or 'imagen'}_{uuid4().hex[:6]}.webp"
    destino = directorio_imagenes_armas / nombre
    imagen.save(destino, "WEBP", quality=82, method=6)

    return {
        "success": True,
        "url": f"/assets/shooter/armas/{nombre}",
        "filename": nombre,
        "categoria": "armas",
        "size_kb": round(destino.stat().st_size / 1024, 1),
        "dimensions": f"{imagen.width}x{imagen.height}",
    }
