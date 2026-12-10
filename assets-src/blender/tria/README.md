# Tría

Tría is the Ramas mascot: three clay nodes joined in a cycle, a tiny graph with a face. The two lower nodes are her feet and the upper one carries the face. She was modelled and animated for Ramas in Blender 5.3.

| File | Contents |
| --- | --- |
| `tria-gestures.blend` | Twelve scenes, one per gesture, each a two-second loop (frames 1–48 at 24 fps, frame 49 equals frame 1). |
| `tria-turntable.blend` | The character study: Tría turning a full circle in four seconds, and the two other shapes considered (Nexo and Órbita). |
| `render.py` | Renders scenes unchanged, smaller and every second frame, to transparent PNG frames. |
| `encode.py` | Encodes each pose as an animated WebP at 12 fps and a still for people who ask for reduced motion. |
| `logo.py`, `icons.py` | Render her front view without the floor shadow and turn it into the logo and app icons. |

| Scene in `tria-gestures.blend` | Pose in the app | Gesture |
| --- | --- | --- |
| 01 Caminar | `walk` | Steps from foot to foot, swinging her arms |
| 02 Fuerza | `strength` | Curls a dumbbell |
| 03 Equilibrio | `balance` | Opens her arms and lifts a foot |
| 04 Plato | `plate` | Tilts a plate to show the food |
| 05 Un poco menos | `limit` | Brings thumb and index finger together: a little less |
| 06 Cuidado | `care` | Cradles a heart |
| 07 Presión arterial | `pressure` | Holds up a blood pressure monitor and its cuff |
| 08 Calendario | `calendar` | Shows a calendar with a marked day |
| 09 Estetoscopio | `doctor` | Offers the chest piece of a stethoscope |
| 10 Escucha | `listen` | Nods, holding a speech bubble |
| 11 Lupa | `magnifier` | Tilts a magnifier |
| 12 Aviso familiar | `wave` | Raises a palm, attentive |

Each care card names its pose in `src/family/care-catalog.js`; `src/ui/brand.js` serves the loop, or the still when the browser asks for reduced motion. The turntable (`01 Tría / ciclo frontal`) is the `graph` pose.

```sh
blender -b assets-src/blender/tria/tria-gestures.blend -P assets-src/blender/tria/render.py -- var/tria 2 64 "01 Tría - Caminar=walk" "02 Tría - Fuerza=strength" ...
blender -b assets-src/blender/tria/tria-turntable.blend -P assets-src/blender/tria/render.py -- var/tria 2 64 "01 Tría / ciclo frontal=graph"
python assets-src/blender/tria/encode.py var/tria public/brand 300 75 60
blender -b assets-src/blender/tria/tria-turntable.blend -P assets-src/blender/tria/logo.py -- var/tria/logo.png
python assets-src/blender/tria/icons.py var/tria/logo.png public
```
