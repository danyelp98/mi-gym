# Mi Gym

App web instalable para registrar entrenamientos. Sin anuncios ni dependencias. Los datos se guardan en cada celular; solo sale lo que cada quien comparte en el ranking, que es opcional.

## Publicarla
Sube el contenido de esta carpeta a cualquier alojamiento con HTTPS (por ejemplo GitHub Pages). Sin HTTPS no se instala ni funciona sin internet.

## Instalarla
- **Android:** abre el enlace en Chrome, menú, "Instalar app" o "Agregar a pantalla principal".
- **iPhone:** abre el enlace en Safari, Compartir, "Agregar a inicio".

Ábrela desde el ícono y empieza a registrar ahí: en iPhone, los datos del navegador y los de la app instalada pueden estar separados. Usa siempre el mismo enlace, porque los datos van ligados a él.

## Registrar días anteriores
En Hoy, toca "Registrar uno anterior" o un día sin marcar del calendario. Puedes empezar en blanco, con una rutina o copiando otro entrenamiento. Las gráficas y los récords se ordenan por la fecha en que entrenaste.

## Agregar entrenamientos de un archivo
En Más, "Agregar entrenamientos de un archivo" suma días desde un JSON con `app: 'gym-log-add'` y `sessions`, igual que en una copia. No toca los días que ya tienen algo; si el entrenamiento vino antes de un archivo (mismo `id`), pregunta aparte si reemplazarlo.

## Índice de fuerza
Compara cada serie con personas comunes que entrenan, del mismo sexo y con peso o edad parecidos. Las tablas y sus fuentes están en `js/standards.js`; en la app, en Progreso, "De dónde sale". El índice es el promedio de los percentiles de los últimos 6 meses. Las tablas de sentadilla y peso muerto son CC BY-NC-ND: solo para uso no comercial, citando la fuente y sin modificarlas.

## Ranking
Opcional y por grupos con código, sin correo ni contraseña. Necesita un proyecto gratuito de Firebase: sus datos van en `js/cloud.js`. Si copias esta app, usa tu propio proyecto: activa el acceso anónimo sin limpieza automática y publica las reglas del final. El puntaje compara a las personas del grupo en cualquier ejercicio que hagan al menos dos: la mejor marca vale 100 y las demás su proporción; se promedian los ejercicios de empuje, tirón y pierna, y luego esos resultados. La marca es el 1RM estimado entre el peso corporal elevado a 2/3, con ajuste por sexo y por edad desde los 41 años. La constancia de la semana y la mejora del mes son extras que no cambian el puntaje. Sale de cada celular el nombre elegido, los ejercicios de los últimos 90 días con su marca ajustada, los días y la meta de la semana, la mejora del mes, la fecha de actualización y hasta cuándo vale el último peso; los entrenamientos, solo si la persona lo activa. Con entrenamientos y puntos a la vista se puede estimar el peso corporal, y la app lo avisa al activarlo. La copia de seguridad incluye el acceso al ranking: no se comparte, y conviene usar una sola instalación por persona. Quien conozca las series de alguien puede estimar su peso a partir de la marca. El peso corporal se pide cada 30 días y el puesto se pausa a los 45.

## Series con bajada de peso
Una serie puede llevar varias partes sin descanso, por ejemplo 40 kg × 5 + 30 kg × 5. Cuenta como una serie: el volumen suma todo y los récords, la sugerencia de subir y el ranking usan la primera parte.

## Convenciones
- **Descanso:** 3 minutos por defecto. Se cambia en Más, en cada rutina o en el menú de cada ejercicio.
- **Barra + discos:** se anotan los discos de un lado; la app los duplica y suma la barra.
- **Peso directo:** kg y lb se suman. En mancuernas, anota el peso de una.
- **Variantes:** agarre, accesorio, pies, posición y lado. Cada combinación lleva su propio historial. Se cambian en el menú del ejercicio, también al editar un entrenamiento viejo.
- **Unilateral:** anota el peso y las reps de un lado. En polea simple, máquina y peso corporal el volumen cuenta los dos lados; en mancuernas y poleas dobles sigue contando una.
- **1RM:** fórmula de Epley, solo hasta 12 repeticiones.
- **Dominadas y similares:** el volumen usa el peso corporal de esa semana; si no hay, el siguiente que registraste dentro de un mes y, si tampoco, el más cercano. Al anotar un día de hace más de un mes, si no hay un peso de esa misma semana, la app pregunta cuánto pesabas y lo guarda en Cuerpo.
- **Progresión:** propone subir cuando completas todas las series al máximo de reps, salvo con RPE 10.

- **Volumen:** en mancuernas cuenta una sola; en dominadas sin peso corporal registrado, solo cuenta el lastre.

## Límites
- **Aviso de descanso:** suena con la app abierta en pantalla. Con el celular bloqueado o en otra app puede llegar tarde, aunque el tiempo sigue bien contado. En iPhone no vibra.
- **Pantalla encendida:** en la app instalada en iPhone necesita iOS 18.4 o posterior.
- **Tus datos:** si pierdes el celular o borras los datos de la app, solo los recuperas con una copia. Hazla en Más, Copia de seguridad, y guárdala fuera del celular.

## Cambiar algo
1. Edita los archivos y prueba los cálculos abriendo `tests.html` desde un servidor local.
2. Sube el número de `VERSION` en `sw.js`; sin eso los celulares siguen con la versión anterior.

## Reglas de Firestore
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // El código del grupo es la llave: quien no lo tiene no puede listar los grupos ni adivinarlo.
    match /groups/{code}/members/{uid} {
      allow get, list: if request.auth != null && code.size() == 12;
      // Cada persona solo escribe su propia fila, y con tamaño limitado.
      allow create, update: if request.auth != null && request.auth.uid == uid && code.size() == 12
        && request.resource.data.keys().hasOnly(['name', 'card', 'log'])
        && request.resource.data.name.size() <= 30
        && request.resource.data.card.size() <= 2000
        && request.resource.data.log.size() <= 100000;
      // Cualquiera del grupo puede quitar una fila, por ejemplo la de un celular perdido.
      allow delete: if request.auth != null && code.size() == 12;
    }
  }
}
```
