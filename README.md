# English Master Academy (A1 → A2) — Software de Escritorio para Windows

Programa interactivo de inglés diseñado desde cero (**MCER A1 Breakthrough → A2 Waystage**) con rigor académico basado en la progresión de universidades y editoriales de referencia (Cambridge English, Oxford University Press). Funciona **100% sin internet** una vez descargado.

## ¿Qué incluye el programa?
- **12 Módulos Completos (6 de nivel A1 + 6 de nivel A2)** con teoría profunda, fórmulas codificadas, tablas gramaticales, alertas de errores frecuentes de hispanohablantes, lecturas graduadas y vocabulario con fonética IPA.
- **Audio nativo integrado (EE. UU. y Reino Unido)** a velocidad normal (1.0x) y lenta (0.7x) usando el motor de voz de Windows.
- **Más de 120 ejercicios interactivos** con corrección explicativa inmediata: opción múltiple, completar espacios, constructor de oraciones (orden sintáctico), detección de errores y comprensión auditiva.
- **Flashcards interactivas** con más de 180 palabras/expresiones clave y sistema de repaso.
- **Laboratorio de Fonética IPA** y **Tabla Maestra de 65 Verbos Irregulares** con audio en las 3 columnas.
- **Examen Diagnóstico** + **Examen Final Integrador estilo Cambridge A2 Key (30 preguntas)** con reporte y certificado de finalización.

---

## 3 formas de usarlo o generar tu `.exe`

### Opción 1: Usar el programa HOY en 2 segundos (sin compilar)
1. Descomprime este archivo `.zip` en cualquier carpeta de Windows.
2. Haz doble clic en **`iniciar_sin_compilar.bat`**.
   Se abrirá como aplicación de escritorio con ventana propia y progreso guardado automáticamente.

### Opción 2: Generar el `.exe` y el Instalador `Setup.exe` gratis en GitHub (sin instalar nada en tu PC)
1. Crea un repositorio nuevo en GitHub (puede ser público para que sea 100% gratis).
2. Sube todos los archivos y carpetas descomprimidos (incluyendo la carpeta oculta `.github`).
3. Ve a la pestaña **Actions** en GitHub y espera ~2 minutos a que termine el flujo **Compilar Windows EXE e Instalador**.
4. Al final de la ejecución verás dos archivos listos para descargar en **Artifacts**:
   - **`EnglishMaster_A1_A2_Portable_EXE`**: el `.exe` listo para abrir con doble clic.
   - **`EnglishMaster_A1_A2_Instalador_Windows`**: el `Setup.exe` profesional con asistente de instalación, icono en el escritorio y desinstalador.

### Opción 3: Compilar el `.exe` directamente en tu PC con Windows
1. Instala Python 3 desde [python.org](https://www.python.org/downloads/) (marcando *"Add Python to PATH"*).
2. Haz doble clic en **`compilar_exe_local.bat`**.
3. Al finalizar se abrirá la carpeta `dist\` con tu archivo **`EnglishMaster_A1_A2.exe`**.
