# SIM / Registro

Aplicación web adaptable para organizar tarjetas SIM por un ID permanente. La versión actual usa Firebase Authentication y Cloud Firestore cuando se completa la configuración del proyecto propietario.

## GitHub Pages

El workflow en `.github/workflows/pages.yml` compila `main` y publica `dist` automáticamente en GitHub Pages. Para el repositorio `fatdar/sims`, la dirección esperada será `https://fatdar.github.io/sims/` una vez que GitHub Actions y Pages completen su primer despliegue.

## Firebase

Sigue `SETUP_FIREBASE.md`. Antes de añadir números reales, configura Firebase Authentication, Firestore y las reglas de autorización por UID. `src/firebase-config.js` contiene valores vacíos hasta conectar el proyecto Firebase del propietario. Nunca añadas un archivo de cuenta de servicio, una clave privada, contraseñas ni datos reales de SIM al repositorio.
