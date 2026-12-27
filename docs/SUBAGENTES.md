# Subagentes con poco contexto

- El agente principal resuelve los cambios cortos. Delega cuando se lo piden o cuando las instrucciones del proyecto lo indican. Respeta la cantidad pedida. Si queda abierta, empieza con uno y usa un segundo solo si tiene una tarea independiente.
- Usa el modelo y esfuerzo más livianos adecuados al encargo, dentro de las opciones disponibles. Pasa un resumen corto con el objetivo, el directorio, los archivos relevantes y el resultado esperado. Evita copiar la conversación completa cuando ese resumen alcanza.
- Cada subagente recibe una tarea concreta. Para una revisión, pide hallazgos demostrables con archivo y línea. Para un cambio, asigna archivos exclusivos y una verificación puntual. Un subagente no delega a su vez.
- El principal integra, ejecuta las verificaciones compartidas y cierra la tarea. Reutiliza la evidencia existente y abre otra revisión solo si aparece un riesgo concreto. Pide una respuesta breve con resultado, pruebas y bloqueos.
