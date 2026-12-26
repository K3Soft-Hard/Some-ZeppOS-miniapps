# ZeppOS-Miniapps

Free, ultra-lightweight Zepp OS mini programs built with **@zeppos/zeus-cli** — optimized for low-RAM early **Amazfit Bip 6** hardware (32 MB PSRAM, `390 × 450` AMOLED, `deviceSource: 9765120, 9765121, 10158337`).

## Apps

| App | Folder | Description | Status |
| --- | --- | --- | --- |
| **TinyCraft 3D** | [`tinycraft-3d/`](./tinycraft-3d) | Ultra-low-RAM first-person 3D voxel sandbox (1.1 KB world, zero texture images, on-demand rendering, mine/place/jump) | Ready to preview |

## Build & Sideload (Developer Mode)

1. Install Node.js (LTS) and Zeus CLI:
   ```bash
   npm i -g @zeppos/zeus-cli
   ```
   *(On npm 12+, if install scripts are blocked, use `npm i -g @zeppos/zeus-cli --allow-scripts=esbuild,sharp,core-js`.)*

2. Log in to your Zepp Open Platform account:
   ```bash
   zeus login
   ```

3. Build or preview an app on your watch:
   ```bash
   cd tinycraft-3d
   zeus build     # compiles dist/*.zab
   zeus preview   # prints a QR code to scan in Zepp App
   ```

4. In the Zepp App on your phone:
   **Profile → Amazfit Bip 6 → Developer Mode → Scan** and scan the QR code.
