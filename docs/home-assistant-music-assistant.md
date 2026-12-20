# Music Assistant Album Covers on Home Assistant Green

This guide shows how to display the currently playing **Music Assistant** album cover on the Pixelmatrix while music is playing, and automatically return to your normal gallery animation when playback stops or pauses.

It uses the firmware's RAM-only **`/live`** endpoint (zero SD card writes, instant updates) and the included [`tools/ha_cover_push.py`](../tools/ha_cover_push.py) script, which only depends on Python's standard library and **Pillow** (both pre-installed in Home Assistant OS).

No HACS integration or extra add-on is required.

---

## 1. Flash Updated Firmware

Make sure your Pixelmatrix is running the firmware with `/live` and `/live/stop` support. You can verify it in a browser:

```
http://<matrix-ip>/status
```

The response should include `"live":false`:

```json
{"activeId":1,"brightness":255,"live":false}
```

> Tip: Assign your Pixelmatrix a static DHCP lease in your router so `<matrix-ip>` never changes.

---

## 2. Copy `ha_cover_push.py` to Your Home Assistant Green

Using the **File Editor** add-on, **Studio Code Server**, or **SSH/Samba**, copy `tools/ha_cover_push.py` to:

```
/config/scripts/ha_cover_push.py
```

(If `/config/scripts/` does not exist yet, create it.)

---

## 3. Add `shell_command` and `rest_command` to `configuration.yaml`

Open `/config/configuration.yaml` and add (replace `192.168.1.41` with your Pixelmatrix IP):

```yaml
shell_command:
  pixelmatrix_cover: >-
    python3 /config/scripts/ha_cover_push.py
    --matrix "http://192.168.1.41"
    --ha-url "http://127.0.0.1:8123"
    --picture "{{ picture }}"
    --saturation 1.25
    --contrast 1.1

rest_command:
  pixelmatrix_live_stop:
    url: "http://192.168.1.41/live/stop"
    method: post
```

> **Note:** Home Assistant's `entity_picture` proxy URLs include a temporary `?token=...` query parameter, so `http://127.0.0.1:8123` works without a long-lived access token. If you ever pass a protected URL that returns `401`, add `--ha-token "YOUR_TOKEN"` (ideally via `!secret`).

> **Optional safety fallback:** Add `--ttl 900` to automatically fall back to your normal gallery animation after 15 minutes if Home Assistant restarts while music is playing.

Restart Home Assistant (**Settings → System → Restart**) so the new `shell_command` is loaded.

---

## 4. Create the Automation

Find the `entity_id` of your Music Assistant player under **Settings → Devices & Services → Music Assistant** (e.g. `media_player.wohnzimmer`).

Create a new automation (**Settings → Automations & Scenes → Create Automation → Edit in YAML**) and paste:

```yaml
alias: "Pixelmatrix: Music Assistant Cover"
mode: restart
triggers:
  - trigger: state
    entity_id: media_player.wohnzimmer
  - trigger: state
    entity_id: media_player.wohnzimmer
    attribute: entity_picture
actions:
  - choose:
      - conditions:
          - condition: state
            entity_id: media_player.wohnzimmer
            state: "playing"
          - condition: template
            value_template: >-
              {{ state_attr('media_player.wohnzimmer', 'entity_picture') not in [none, ''] }}
        sequence:
          - action: shell_command.pixelmatrix_cover
            data:
              picture: "{{ state_attr('media_player.wohnzimmer', 'entity_picture') }}"
    default:
      - delay:
          seconds: 5
      - action: rest_command.pixelmatrix_live_stop
```

**Why `mode: restart` + `delay: 5s`?**
When skipping to the next track, Music Assistant briefly switches state (`idle`/`buffering` → `playing`). Waiting 5 seconds (and cancelling the timer immediately if playback resumes) avoids flickering back to the gallery animation between songs.

Pressing the physical button on the Pixelmatrix or calling `/play/<id>` always exits live mode immediately.

---

## 5. Quick Test & Troubleshooting

- **Test manually:** Go to **Developer Tools → Actions**, call `shell_command.pixelmatrix_cover` with `picture: https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/React-icon.svg/240px-React-icon.svg.png` (or your player's `entity_picture` from **Developer Tools → States**).
- **Check live state:** Open `http://<matrix-ip>/status` — `"live":true` means a cover is currently shown.
- **Colors look washed out or too harsh?** Tune `--saturation` (e.g. `1.0`–`1.5`) and `--contrast` (e.g. `1.0`–`1.3`) in `configuration.yaml`.
- **Script errors:** Check **Settings → System → Logs** and filter for `pixelmatrix_cover` or `shell_command`.
- **HTTPS on Home Assistant?** If your HA instance only serves HTTPS on `127.0.0.1`, change `--ha-url` to your local HTTP/HTTPS address accordingly.
- **Multiple players / room priority?** Use a `template` variable or add a `choose` block per player in order of priority.
