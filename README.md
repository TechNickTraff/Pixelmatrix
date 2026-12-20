# Pixelmatrix
Code, PCB and 3D Printing files for the TechNickTräff Pixelmatrix.

## Project Structure
- `Pixelmatrix.ino` & `src/` — Arduino firmware (`config.h`, `pmx.h/.cpp`, `storage.h/.cpp`, `display.h/.cpp`, `webserver.h/.cpp`)
- `web/` — Web editor source (HTML, CSS, ES modules, unit tests)
- `sd/` — Ready-to-copy SD card contents (`index.htm`, `style.css`, minified `main.mjs`, pre-compressed `.gz` assets, `gallery/` in `PMX1` format)
- `tools/` — Helper scripts (`build_web.mjs`, `check_gallery.py`, `png2pmx.py`, `json2pmx.py`, `generate_examples.py`, `ha_cover_push.py`) and sample frames (`tools/examples/`)
- `docs/` — Integration guides (e.g. [Home Assistant + Music Assistant cover display](docs/home-assistant-music-assistant.md))
- `resources/` — KiCad PCB, Gerber, Fusion 360, and 3D print files

## TODOs
- ~~Make Animations work~~ (done via `PMX1` binary format & direct-to-`leds[]` loading)
- ~~Make it possible to save files bigger than 4000 bytes via the web interface~~ (done via streaming `POST /save`)
- ~~Modularize the Arduino codebase~~ (done in `src/`)
- ~~Delete is not yet implemented on the Arduino~~ (done via `/delete/<id>` and `DELETE /gallery/<id>`)
- Maybe a better debounce implementation for the action button?

## Installation
1. Copy the contents of the __sd__ Folder to the root of the SD Card on the LED Matrix. (And check no hidden .DS_STORE files were created in the gallery folder)
2. Copy the `secrets.h.example` file to `secrets.h` and add your WiFi Information.
3. Use the [Arduino IDE](https://www.arduino.cc/en/software) or the [Arduino CLI](https://www.arduino.cc/pro/software-pro-cli/) to compile and flash the LEDMatrix.ino file to your Arduino.
4. Use the Serial Monitor in the Arduino IDE (Under Tools->Serial Monitor) or Arduino CLI to connect to the LED Matrix to retrieve the current IP Address.
5. Using your Webbrowser navigate to the IP Address (http only) and change the Settings as you like them.
6. If you have a somewhat smart router it might be beneficial to add a static DHCP lease so the Matrix always has the same ip.

## HTTP API

The Pixelmatrix exposes a lightweight HTTP API on port `80` (plain HTTP, no authentication). You can trigger animations directly from a browser address bar, webhooks, iOS Shortcuts, or smart-home systems such as Home Assistant.

### Endpoints

| Method(s) | Path | Description | Response |
| --- | --- | --- | --- |
| `GET` / `POST` | `/play/<id>` | Immediately switches playback to gallery animation `<id>` (positive integer). Exits live mode if active. | `200 OK` JSON: `{"activeId":<id>,"brightness":<0-255>,"live":false}` (`400` invalid ID, `404` not found) |
| `GET` / `POST` | `/brightness/<0-255>` | Sets LED brightness (`0` turns the matrix off and pauses SD reads; `255` is full brightness). | `200 OK` JSON: `{"activeId":<id>,"brightness":<0-255>,"live":<bool>}` |
| `GET` / `POST` | `/brightness?value=<0-255>` | Same as `/brightness/<0-255>`, using a query parameter. | `200 OK` JSON: `{"activeId":<id>,"brightness":<0-255>,"live":<bool>}` |
| `POST` | `/live` | Displays a transient RAM-only 16×16 frame (body: exactly `768` raw RGB bytes, row-major) without touching the SD card. Optional `?ttl=<seconds>` (max `86400`) falls back automatically to the gallery animation. | `200 OK` JSON: `{"activeId":<id>,"brightness":<0-255>,"live":true}` (`400` invalid size/TTL) |
| `GET` / `POST` / `DELETE` | `/live/stop` (or `DELETE /live`) | Exits live mode and resumes the previously active gallery animation. | `200 OK` JSON: `{"activeId":<id>,"brightness":<0-255>,"live":false}` |
| `GET` | `/status` | Returns current active animation ID (`0` if none), brightness, and whether live mode is active. | `200 OK` JSON: `{"activeId":<id>,"brightness":<0-255>,"live":<bool>}` |
| `GET` | `/list` | Lists all numeric gallery IDs stored in `/gallery/`. | `200 OK` JSON: `{"files":["1","2",...]}` |
| `GET` | `/gallery/<id>` | Downloads the raw `PMX1` binary file for `<id>`. Append `?thumb=1` to receive only the 48-byte header + frame 0 (`816` bytes) for fast previews. | `200 OK` `application/octet-stream` |
| `POST` | `/save` | Streams a raw `PMX1` binary file (`48` B to `195,888` B) to `/gallery/<id>` (ID is read from the `PMX1` header). | `200 OK` (`400` invalid payload, `500` SD write error) |
| `DELETE` (or `GET`/`POST`) | `/delete/<id>` | Deletes preset `<id>` from `/gallery/`. | `200 OK` (`400` invalid ID, `404` not found) |
| `DELETE` | `/gallery/<id>` | Deletes preset `<id>` from `/gallery/`. | `200 OK` (`400` invalid ID, `404` not found) |
| `GET` / `POST` / `DELETE` | `/config/awtrix-key` | Reads, saves (`text/plain`, max 256 printable ASCII bytes), or clears the AWTRIX Hub connection key stored on the SD card (`/awtrix.key`). Direct static downloads of `/awtrix.key` are blocked (`404`). | `200 OK` JSON: `{"key":"<key>"}` (`Cache-Control: no-store`) |

### Examples

Replace `192.168.1.41` with your Pixelmatrix's IP address:

```bash
# Play animation with ID 1 (also works directly in a browser)
curl http://192.168.1.41/play/1

# Set brightness to ~50% or turn the matrix off (0)
curl http://192.168.1.41/brightness/128
curl http://192.168.1.41/brightness/0

# Query current status and available gallery IDs
curl http://192.168.1.41/status
curl http://192.168.1.41/list

# Download or upload a PMX1 file
curl -o herz.pmx http://192.168.1.41/gallery/4
curl -X POST --data-binary @herz.pmx \
  -H "Content-Type: application/octet-stream" \
  http://192.168.1.41/save

# Push a live album cover (768 raw RGB bytes, RAM-only) and later resume gallery
python3 tools/ha_cover_push.py --matrix http://192.168.1.41 --picture cover.jpg
curl -X POST http://192.168.1.41/live/stop
```

### Home Assistant Example

```yaml
rest_command:
  pixelmatrix_play:
    url: "http://192.168.1.41/play/{{ id }}"
    method: post
  pixelmatrix_brightness:
    url: "http://192.168.1.41/brightness/{{ value }}"
    method: post
  pixelmatrix_live_stop:
    url: "http://192.168.1.41/live/stop"
    method: post
```

For displaying live **Music Assistant** album covers while music is playing (tailored to Home Assistant Green / HAOS), see [docs/home-assistant-music-assistant.md](docs/home-assistant-music-assistant.md).

## Build Web
As the Arduino is quite slow it is beneficial to minify the JavaScript.
Install the necessary Build Tools using npm.
Afterwards run `npm run build` to generate the correct files in the __sd__ Folder.

## Build Arduino
Either click the Button in the Arduino IDE or use the Arduino CLI command `arduino-cli compile`.

### Using the Arduino CLI

Using `arduino-cli` and compiling the project is unfortunately a bit more involved than running `arduino-cli compile .` in the project directory but very instructive.
Below are some pointers to overcome common issues when using `arduino-cli`. Additionally, a `Makefile` is provided to simplify the process.

**Installing Dependencies**

When managing the project through `arduino-cli`, the dependencies are not installed automatically. You have to install them manually:

```bash
$> arduino-cli lib install SdFat FastLED WiFiNINA
```

**Main sketch filename**

Compiling the project requires that the main sketch file has the same name as the project directory.

- Running `arduino-cli compile --fqbn [..] .` will fail if the main sketch file is not named the same as the repository -
that is, if the repository is called `Pixelmatrix`, the main sketch file should be called `Pixelmatrix.ino`.

**User permissions**

The flash may initially fail since the user typically does not have write permissions on the serial TTYs by default. This can be fixed by adding the user to the proper group (e.g. `dialout`, `uucp` or `tty`).

- Quick fix: `sudo chmod 666 /dev/ttyACM0` (or whatever the port is)
- Doing it properly:
  - Run `arduino-cli board list` to get the port of the Arduino, e.g. `/dev/ttyACM0`.
  - `ls -l /dev/ttyA*` to get the group of the device (`uucp` in my case).
  - `sudo usermod -aG uucp $USER` to add yourself to the group.
  - Log out and log back in to apply the changes.

**Monitoring the serial output**

Using `arduino-cli` to monitor the serial port, you are typically not fast enough to catch the sketch reporting its IP address.

- To circumvent this issue, a macro `DEBUG_SERIAL` can be defined which delays the setup of the sketch *until* a serial connection is established.
- To compile the sketch with the `DEBUG_SERIAL` macro, run `arduino-cli compile --fqbn [..] --build-property build.extra_flags="-DDEBUG_SERIAL" .`.

## Knowlege base
### [Custom IDE] Arduino.h not found
Arduino.h is from the [Arduino Core Project](https://github.com/arduino/ArduinoCore-avr/blob/master/cores/arduino/Arduino.h).
It is automatically installed with the Arduino IDE and can then be added to your `CPATH` or you can clone the repository and add that to your `CPATH` (You have to download more files than just Arduino.h).

### Testing the Web Page locally
You have to use a simple web server like `php -S`, `npx serve` or other. Whatever you have installed. (Just opening the index.html does not work due to webmodules requiring the same origin policy.)
You can also use the `api_endpoint` key in the __main.mjs__ file to point the local served web file to your Arduino. Here is an example:
```js
const settings = { api_endpoint: "http://192.168.1.41"};
```

### The Arduino is stuck/ doesn't respond/ cannot be flashed
You can reset the Arduino using the button on the back of the Arduino. Pressing it 2 times quickly in sucession will lead to the Arduino halting in the bootloader. (Press the button a third time to exit the boot loader.)
Also, here are some reasons how i've crashed my Arduino, it might help.

#### Reasons why I have crashed the Arduino
- Too many read requests to the sd library in quick sucession (every 1000ms)
- Accessing empty memory due to passing JsonArray which internally points to a JsonDoc and the JsonDoc gets dereferenced.
- Accidental endless loops ;)
- Using too much Memory

### Explanation of weird language constructs
```
  while (true)
    ;
```

Since the Arduino runs a continuous loop, when encountering unrecoverable errors this endless while loop will lead to the watchdog terminating the arduino process.
It is the only option (that i know of) to stop executing the programm.
