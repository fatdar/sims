# SIM / Registro

Aplicación web adaptable para organizar tarjetas SIM por un ID permanente, buscar por ID, número o ubicación y marcar manualmente cada SIM como disponible u ocupada, independientemente de si su línea está activa o inactiva. Permite guardar ubicación física y ubicación virtual opcional (servicio o uso asociado, nunca credenciales). Usa Firebase Authentication y Cloud Firestore del proyecto propietario `sims-e427e`, una vez configurados esos servicios y publicadas las reglas de autorización.

## GitHub Pages

El workflow en `.github/workflows/pages.yml` compila `main` y publica `dist` automáticamente en GitHub Pages. Para el repositorio `fatdar/sims`, la dirección esperada es `https://fatdar.github.io/sims/` cuando GitHub Pages esté habilitado desde Settings → Pages con source **GitHub Actions**.

## Firebase

Sigue `SETUP_FIREBASE.md`. Antes de añadir números reales, activa correo/contraseña en Authentication, agrega `fatdar.github.io` a los dominios autorizados y configura las reglas de Firestore con los UID autorizados. La configuración web del proyecto está en `src/firebase-config.js` y es pública por diseño. Nunca añadas una clave de cuenta de servicio, una clave privada, contraseñas ni datos reales de SIM al repositorio.
