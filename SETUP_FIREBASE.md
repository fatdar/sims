# Conectar el Registro de SIM a Firebase Spark

Esta aplicación usa Firebase Authentication para iniciar sesión y Cloud Firestore para sincronizar el inventario entre dispositivos. No requiere servidor propio. La configuración web del SDK ya está conectada en `src/firebase-config.js`; esos valores identifican el proyecto y son visibles en el navegador por diseño. Nunca uses ni compartas una clave de cuenta de servicio, una clave privada JSON o una contraseña de Google.

## En Firebase Console

1. Inicia sesión en [Firebase Console](https://console.firebase.google.com/) con la cuenta propietaria del proyecto `sims-e427e`.
2. En **Authentication → Sign-in method**, activa **Correo electrónico/contraseña**.
3. En **Authentication → Settings → Authorized domains**, agrega `fatdar.github.io` cuando el sitio de GitHub Pages esté activo.
4. En **Firestore Database**, crea la base de datos y elige cuidadosamente la ubicación disponible que prefieras.

## Reglas de privacidad

1. Copia el contenido de `firestore.rules` en **Firestore Database → Rules**.
2. Sustituye los dos textos `REEMPLAZA_CON_UID_...` por los UID reales de las personas autorizadas. Puedes obtenerlos desde **Authentication → Users** después de que cada persona haya creado su cuenta desde el sitio.
3. Pulsa **Publish** en la consola de reglas. Hasta que se autorice un UID, esa cuenta no podrá consultar los registros.
4. No cambies las reglas a acceso público ni a “cualquier usuario autenticado”. Los registros contienen números telefónicos.

Si ya habías publicado reglas antes de añadir la disponibilidad o la ubicación virtual, vuelve a copiar la versión actual de `firestore.rules` desde el repositorio y pulsa **Publish** otra vez. Las reglas aceptan ambos campos sin abrir el acceso a usuarios no autorizados.

El sitio guarda ID, número, disponibilidad (disponible/ocupada), estado de línea (activa/inactiva), ubicación física y ubicación virtual opcional (servicio o uso asociado). No almacena PIN, PUK, OTP, contraseñas ni claves de la SIM. La disponibilidad se cambia manualmente desde la ficha; no comprueba automáticamente si un número está en uso. Los registros no se borran desde la interfaz para evitar que se reutilice un ID.

## GitHub Pages

El repositorio es público, así que su código fuente es visible. La configuración Firebase web forma parte del cliente público; la privacidad de los registros depende de Authentication y de las reglas de Firestore. Nunca añadas al repositorio archivos de cuenta de servicio, claves privadas, contraseñas ni números reales de SIM.
