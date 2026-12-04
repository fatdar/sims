# Conectar el Registro de SIM a Firebase Spark

Esta aplicación usa Firebase Authentication para iniciar sesión y Cloud Firestore para sincronizar el inventario entre dispositivos. No requiere servidor propio. La configuración de Firebase para aplicaciones web es visible en el navegador por diseño; nunca uses ni compartas una clave de cuenta de servicio, una clave privada JSON o una contraseña de Google.

## En Firebase Console

1. Inicia sesión en [Firebase Console](https://console.firebase.google.com/) y crea un proyecto en Spark. El proyecto Firebase y sus datos quedarán en tu cuenta.
2. En **Configuración del proyecto → General → Tus apps**, añade una aplicación web. No hace falta activar Analytics para este inventario.
3. Copia los valores de la configuración del SDK web (`apiKey`, `authDomain`, `projectId`, `appId` y `messagingSenderId`). Para conectar el sitio, comparte esos campos públicos con quien esté implementando el proyecto. No envíes credenciales de administración.
4. Abre **Authentication → Sign-in method** y activa **Correo electrónico/contraseña**.
5. Abre **Firestore Database**, crea la base de datos y elige la ubicación que prefieras. La ubicación de Firestore debe elegirse con cuidado; comprueba las opciones disponibles antes de confirmar.

## Reglas de privacidad

1. Copia el contenido de `firestore.rules` en **Firestore Database → Rules**.
2. Sustituye los dos textos `REEMPLAZA_CON_UID_...` por los UID reales de las personas autorizadas. Puedes obtenerlos desde **Authentication → Users** después de que cada persona haya creado su cuenta desde el sitio.
3. Pulsa **Publish** en la consola de reglas. Hasta que se autorice un UID, esa cuenta no podrá consultar los registros.
4. No cambies las reglas a acceso público ni a “cualquier usuario autenticado”. Los registros contienen números telefónicos.

El sitio solo guarda ID, número, estado activo/inactivo y ubicación física. No almacena PIN, PUK ni claves de la SIM. Los registros no se borran desde la interfaz para evitar que se reutilice un ID físico.

## Configuración del sitio

La conexión del SDK se establece en `src/firebase-config.js`. Cuando el propietario cree la aplicación web Firebase, se completan allí los valores públicos del SDK. Después se valida la autenticación, Firestore y las reglas antes de añadir registros reales.
