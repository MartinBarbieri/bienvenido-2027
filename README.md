# Bienvenido 2027

Un juego para la noche de Año Nuevo, para jugar en casa con familia o amigos. La **tele** muestra el juego, cada grupo usa **un celular como mando** y el organizador maneja todo desde un **panel** en su compu.

Es gratis, no hay que registrarse y nadie instala nada en el celular: escanean un QR y listo.

| | |
|---|---|
| ![Los grupos entran con el celular](docs/sala.jpg) | ![El panel del organizador](docs/panel.jpg) |
| ![Los celulares como pulsadores](docs/pulsador.jpg) | ![La categoría antes de la pregunta](docs/trivia.jpg) |

## Qué necesitás

- Una compu con Windows, Mac o Linux, y Chrome.
- Una tele conectada por HDMI (o un proyector, o un segundo monitor).
- Un celular por grupo, **en el mismo WiFi que la compu**.
- Entre 2 y 8 grupos. Con 4 o 5 va muy bien.
- Internet, si vas a usar canciones de YouTube.
- Para los juegos de destreza: caramelos, bowls, pinzas, algo para vendar los ojos y papel para hacer bollos.

## Arrancarlo

### La forma fácil, en Windows

1. Bajá `bienvenido-2027-windows.zip` desde [Releases](https://github.com/MartinBarbieri/bienvenido-2027/releases/latest).
2. Descomprimilo entero (clic derecho > Extraer todo). No lo abras desde adentro del zip.
3. Doble clic en `iniciar-windows.bat`.

Ese zip ya trae todo, incluido Node.js. Si Windows muestra un aviso de seguridad, es porque el archivo se bajó de internet: tocá "Más información" y "Ejecutar de todas formas". Si pregunta el firewall, permití el acceso; si no, los celulares no pueden entrar.

### En Mac o Linux

1. Instalá [Node.js](https://nodejs.org), versión LTS.
2. Bajá el código (botón verde **Code > Download ZIP**) y descomprimilo.
3. Abrí una terminal en la carpeta y escribí:

```bash
npm install
npm start
```

En Mac, después de la primera vez también podés abrir `iniciar-mac.command`.

### Desde Visual Studio Code u otro editor

Necesitás [Node.js](https://nodejs.org) 18 o más nuevo y [Git](https://git-scm.com).

```bash
git clone https://github.com/MartinBarbieri/bienvenido-2027.git
cd bienvenido-2027
npm install
npm start
```

En VS Code: **Archivo > Abrir carpeta**, elegí `bienvenido-2027`, abrí **Terminal > Nueva terminal** y corré los dos últimos comandos. Para cortar el juego, `Ctrl + C`.

### Con una IA (Claude Code, Cursor, Copilot)

Abrí la carpeta en tu editor y pegale esto:

> Este proyecto es un juego de Año Nuevo hecho con Node.js. Leé README.md, server.js y la carpeta public antes de tocar nada. Fijate si tengo Node.js instalado; si no, decime cómo instalarlo. Después instalá las dependencias, arrancá el juego y guiame paso a paso para probarlo con la tele y un celular.

Y para personalizarlo:

> Cambiá preguntas.json: quiero 20 preguntas sobre [tus temas], con las mismas categorías repartidas. Respetá el formato: categoria, pregunta, respuesta y tres incorrectas. Verificá que cada respuesta sea correcta.

## La primera vez

Al arrancar se abre el panel en el navegador. Hay tres pantallas:

| Pantalla | Dirección | Quién la ve |
|---|---|---|
| Panel | `http://localhost:3000/admin` | Solo el organizador, y solo desde la compu que corre el juego |
| Tele | `http://localhost:3000/tele` | Todos |
| Mando | La del QR | Cada grupo, en su celular |

1. Poné la tele como **pantalla extendida**, no duplicada (en Windows, `Windows + P` > Extender). Si la duplicás, todos ven las respuestas.
2. En el panel tocá **Abrir pantalla de la tele**, arrastrá esa ventana a la tele y hacele clic para que ocupe toda la pantalla.
3. Elegí HDMI como salida de sonido.
4. En **Canciones**, tocá **Probar todas**: aparta las que YouTube no deja reproducir. Hacelo el mismo día.
5. Los grupos escanean el QR y escriben su nombre. Cuando estén todos, **Comenzar**.

No cierres la ventana negra y evitá que la compu se suspenda. La partida se guarda sola: si se corta, volvé a abrir el juego y sigue donde estaba.

## Los juegos

Se pueden jugar en cualquier orden y saltear los que no quieras. Los puntos de cada juego se suman al total **recién cuando lo terminás**, y al final hay podio.

**1. Mesa Vacía.** Con los ojos cerrados y una pinza, hay que pasar caramelos al bowl. El organizador carga cuántos juntó cada grupo. Cada caramelo es 1 punto.

**2. Papeles Lisos.** De a dos y abrazados, hay que alisar bollos de papel. Se carga la cantidad de papeles. Cada uno es 1 punto.

**3. En una nota.** Suenan los primeros 5, 10 o 15 segundos de una canción y los celulares se vuelven pulsadores.
- El primero que toca responde en voz alta y bloquea al resto.
- El organizador ve el título en su panel y marca **Bien** o **Mal**.
- Si está mal, ese grupo queda afuera de esa canción y siguen los demás.
- Cada canción vale 5 puntos.

**4. Cultura general.** Se sortea quién empieza y después van por turnos, sin tiempo.
1. La tele muestra **solo la categoría**, para que el grupo elija quién lo representa.
2. El organizador muestra la **pregunta**.
3. El grupo contesta directo o pide **ver las opciones**.
4. El organizador marca **+1**, **0** o **−1**. Si se equivoca, toca otro y lo reemplaza.
5. Se revela la respuesta y se pasa a la siguiente categoría.

## Hacelo tuyo

### Reglas y puntajes

- **Consignas:** entrá a un juego, editá el texto en el panel y tocá **Guardar consigna**. Es lo que se lee en la tele.
- **Puntos por canción:** en **Ajustes**.
- **Cualquier puntaje:** la tabla **Puntajes** del panel se puede corregir a mano en todo momento. También hay un botón **Deshacer**.

Las reglas las ponés vos. Si querés que una pregunta valga doble o que otro grupo pueda robarla, sumá los puntos con los botones que hay al lado de cada grupo.

### Los archivos `.json`

Son archivos de texto donde el juego guarda sus datos. Se abren con cualquier editor, como el Bloc de notas.

| Archivo | Qué tiene |
|---|---|
| `preguntas.json` | Las preguntas de Cultura general |
| `canciones.json` | La lista de canciones de En una nota |
| `partida.json` | La partida en curso. Se crea solo y no se sube al repo |

### Preguntas

Cada pregunta de `preguntas.json` es así:

```json
{"categoria": "Cine", "pregunta": "¿Quién compuso la música de Interstellar?", "respuesta": "Hans Zimmer", "incorrectas": ["John Williams", "Howard Shore", "Danny Elfman"]}
```

- Las categorías las inventás vos.
- Las preguntas salen en el orden del archivo. Las opciones se mezclan solas.
- Van separadas por coma, menos la última. Si algo queda mal escrito, el panel avisa que hay un error de formato.
- Se leen al empezar la trivia. Si ya la abriste, tocá **Reiniciar la trivia**.
- Para que sea parejo, usá una cantidad que se pueda dividir por la cantidad de grupos.

### Canciones

Lo más cómodo es hacerlo desde el panel, en **Canciones**:

- **De YouTube:** pegá el link de una playlist pública o no listada, o links de videos sueltos, y tocá **Cargar**. Después, **Probar todas**.
- **Archivos propios:** copialos en la carpeta `musica` con el nombre `Artista - Título.mp3` y tocá **Buscar MP3 en la carpeta musica**. Así no dependés de internet.
- Si un video tiene una intro larga, poné en **Desde** el segundo en que arranca la canción.

En `canciones.json`, `src` es el código del video de YouTube, `title` lo que se muestra al revelar y `start` el segundo de inicio.

## Si algo no anda

- **Un celular no entra:** tiene que estar en el mismo WiFi, no con datos ni en la red de invitados. Si sigue igual, revisá que el firewall permita Node.js. Si el panel ofrece otra dirección en la sala de espera, probala.
- **Un celular perdió su grupo:** que entre de nuevo con el mismo nombre.
- **Una canción no arranca:** puede haber una publicidad. Esperá o tocá **Saltear canción**.
- **Aviso de que no pudo guardar:** pasa si OneDrive o el antivirus bloquean el archivo. El juego sigue. Si se repite, pausá OneDrive o mové la carpeta afuera.

## Cómo está hecho

- `server.js`: el servidor, en Node.js con WebSockets. Tiene toda la lógica.
- `public/`: las tres pantallas (`admin.html`, `tele.html`, `mando.html`) y el reproductor de música.

Todo corre en tu compu. El juego no manda datos de los grupos a ningún lado; solo se conecta a YouTube si usás canciones de ahí. Está pensado para el WiFi de tu casa, no para publicarlo en internet.

## Usarlo y cambiarlo

Podés usarlo, copiarlo y modificarlo libremente. Para hacer tu versión, tocá **Fork** o cloná el repo: tus cambios quedan en tu copia. Este repo original solo lo cambia su dueño. Si tenés una mejora, mandá un pull request.

Licencia [MIT](LICENSE). Las tipografías Chango y Archivo tienen licencia SIL Open Font License, incluida en `public/fonts`. Las canciones son de sus autores: el repo solo tiene los links a YouTube.
