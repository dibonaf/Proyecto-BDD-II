# MVP Syslog Tracker - Parcial 2 BD2

**Materia:** Bases de Datos 2 - UTN Avellaneda
**Profesor:** Juan Pablo Sosa
**Alumnos:** Juan Pablo Bianchi, Thomas Correa, Fabián DiBona, Thiago Salaberry

## 📌 ¿Qué hace el programa?

Este proyecto es un MVP desarrollado en Node.js que simula un sistema de seguimiento de logs e incidentes de infraestructura. El programa realiza las siguientes operaciones:

1. Se conecta a una base de datos MongoDB local (`syslog_tracker`).
2. Limpia los datos de ejecuciones anteriores e inserta un set de datos de prueba.
3. Ejecuta tres **Aggregation Pipelines** para extraer reportes analíticos:
* **Reporte de Incidentes:** Cruza datos de incidentes con servidores y logs para generar un resumen del estado actual.
* **Alertas Críticas por Servidor:** Agrupa los logs de tipo ERROR por servidor y cuenta cuántos errores tiene cada uno, ordenándolos de mayor a menor.
* **Top Tags de Infraestructura:** Desglosa los arrays de tags de los logs para encontrar cuáles son las 5 categorías con más apariciones.


4. Muestra los resultados en la consola utilizando formato de tabla con `console.table`.

## 🚀 ¿Cómo ejecutarlo?

### Requisitos previos:

* Tener **Node.js** instalado en el equipo.
* Tener **MongoDB** ejecutándose de manera local.

### Pasos para la ejecución:

1. Clonar el repositorio o descargar los archivos.
2. Abrir una terminal en la carpeta del proyecto.
3. Instalar las dependencias incluidas en el archivo `package.json`:
```bash
npm install

```
4. Crear un archivo .env en la raíz del proyecto con el siguiente contenido (de ser otra la dirección, modificar el valor de la variable MONGODB_URI)
```plaintext
MONGODB_URI=mongodb://localhost:27017

```

5. Ejecutar el script principal:
```bash
node app.js

```



## 🗄️ Descripción de las colecciones y Estructura del Modelo

El modelo de datos está compuesto por tres colecciones principales:

* **`servers`**: Almacena la información de la infraestructura física o virtual.
* Atributos: `_id`, `hostname`, `ip`, `role`.


* **`logs`**: Registra los eventos o alertas emitidas por los servidores.
* Atributos: `_id`, `server_id` (referencia), `timestamp`, `type`, `service`, `details` (documento anidado con `status_code` y `message`), `tags` (array de strings).


* **`incidents`**: Representa los tickets generados a partir de logs críticos.
* Atributos: `_id`, `log_id` (referencia), `server_id` (referencia), `status`, `assigned_to`, `actions` (array de documentos anidados con `date` y `note`).



## ⚖️ Justificación de las decisiones de diseño

Para el diseño del esquema se tomaron decisiones combinando **Embedding** y **Referencing**, buscando un equilibrio entre rendimiento de lectura y normalización, acorde a la filosofía NoSQL:

### ¿Dónde se usó Embedding y por qué?

* **En la colección `logs` (`details` y `tags`):** El campo `details` se modeló como un subdocumento porque esa información (el código de estado y el mensaje) pertenece intrínsecamente a ese log específico y se consulta siempre junto a él. Lo mismo ocurre con `tags`, que se modeló como un array de strings. Al ser una relación "1 a pocos", el anidamiento evita hacer múltiples consultas (o `$lookup`) para recuperar la información completa del evento.
* **En la colección `incidents` (`actions`):** El historial de acciones (notas de los operadores) se anidó dentro del incidente. Dado que un incidente generalmente tendrá un número limitado de interacciones (relación contenida), es mucho más eficiente tener todo el contexto del ticket en un solo documento de lectura rápida.

### ¿Dónde se usó Referencing y por qué?

* **Relación Servidor - Log (`server_id` en `logs`):** Se utilizó referenciación porque un servidor puede generar millones de logs a lo largo del tiempo. Si anidáramos los logs dentro del documento del servidor, rápidamente superaríamos el límite de 16MB por documento de MongoDB.
* **Relación Log - Incidente (`log_id` y `server_id` en `incidents`):** Los incidentes referencian a los logs y servidores afectados. Esto permite que las entidades mantengan su independencia (un servidor puede ser consultado por su inventario, sin importar sus incidentes actuales) y se evita la duplicación masiva de datos estructurados en múltiples tickets. Para unir estas piezas al momento de reportar, se aprovecha la etapa `$lookup` del Aggregation Pipeline.
