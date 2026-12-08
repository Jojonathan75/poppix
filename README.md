# Poppix

**Free background remover and image compressor that runs entirely in your browser.**
Your photos are never uploaded: the AI model downloads once, gets cached, and runs on your device.

👉 **[poppix.app](https://poppix.app)**

- 100% free, no account, no watermark
- Works in 15 languages
- Static site with no backend: there is no server that could see your images

## Features

**Background removal**
- Automatic cutout of people, products, pets and objects
- Brush refinement: eraser, restore brush and edge smoothing
- New backgrounds: transparent, solid color, gradient, your own image or a blur of the original, with an optional drop shadow
- Enhance: auto enhance, brightness, contrast, saturation, warmth, sharpness
- Export as transparent PNG, JPG or WebP, optionally cropped to the subject

**Compression**
- Images: JPEG (MozJPEG), PNG (OxiPNG, UPNG.js), WebP and AVIF
- PDF: Ghostscript compiled to WebAssembly (about 15 MB, downloaded only on the PDF page)

## How it works

| Part | What it uses |
|---|---|
| Inference engine | [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (WebAssembly), in a Web Worker |
| Model on desktop | BiRefNet lite, exported at 512 px (about 80 MB) |
| Model on phones and low-memory devices | ISNet, 8-bit quantized (about 30 MB) |
| Image codecs | [jSquash](https://github.com/jamsinclair/jSquash) (Squoosh codecs), UPNG.js |
| PDF | Ghostscript (WASM) |
| Hosting | Cloudflare Pages, static files only |

Models are split into 4 MB chunks and cached by the browser, so the first cutout is slow and the next ones are much faster.

Inference runs on a single CPU thread. Multi-threaded WASM needs cross-origin isolation (COOP/COEP headers), which breaks the ads that keep the site free. The worker switches to several threads automatically if the page is ever cross-origin isolated.

**Known limits:** very fine hair, glass and busy backgrounds can still fail. The best server-side tools do better on those cases.

## Privacy

Images are processed in memory, in your browser, and are never sent anywhere. You can check it in your browser's Network tab. The site shows Google AdSense ads with a consent banner (see [privacy policy](https://poppix.app/privacy.html)); the ads do not have access to your images.

## Run it locally

You need Node.js.

```
node tools/serve.mjs
```

Then open http://localhost:8080. Opening `index.html` directly does not work, because the AI engine needs a real HTTP server.

## Project layout

- `site/`: the whole deployed website (Cloudflare Pages output directory, no build step on deploy)
  - `assets/app.js`: the editor (brushes, backgrounds, enhance, export)
  - `assets/worker.js`: the cutout engine (**generated** from `src/worker.js`, do not edit by hand)
  - `assets/compress/`: compression UI (`ui.js`, `tools.css`) and workers (generated)
  - `models/`: AI models, compressed and split into 4 MB chunks
  - `ort/`: ONNX Runtime WebAssembly files
  - `vendor/`: codec and Ghostscript WebAssembly files
  - `_headers`, `_redirects`: Cloudflare Pages settings; `.htaccess` for Apache hosting
- `src/`: sources
  - `worker.js`: cutout engine
  - `template.html`: page template
  - `i18n/<lang>.json`: UI translations; `i18n/tools/`: compression page texts
  - `landings/<lang>.json`: SEO landing page texts
  - `pages/`: about, legal, privacy and guide pages
  - `tools/`, `compress/`: compression pages and workers
- `tools/`: build scripts and local server

## Build

```
npm install
npm run build              # cutout engine + all language pages, sitemap and robots.txt
npm run build-compress     # compression workers + WASM files into site/vendor/
```

Rebuilding the models (only when changing model versions):

```
pip install onnx onnxruntime numpy
python tools/export-birefnet.py 512 <dir>/birefnet_lite_512.onnx   # needs PyTorch and about 4 GB of RAM
python tools/build-models.py <dir with the .onnx files>           # see the script header
```

## Languages

English is at the root (`site/index.html`). The other languages live in `site/<code>/`: es, fr, de, pt, it, nl, ar (right-to-left), hi, zh, ja, ko, ru, tr, id. On a first visit to the root, visitors are redirected to their browser language, and their choice in the menu is remembered.

To add a language: copy `src/i18n/en.json` to `src/i18n/<code>.json`, translate it, add the code to `ORDER` at the top of `tools/build-i18n.mjs`, then run `node tools/build-i18n.mjs`.

Translations are machine-assisted. If you are a native speaker and something reads wrong, please [open an issue](https://github.com/Jojonathan75/poppix/issues).

## Deployment

Cloudflare Pages is connected to this repository: every push to `main` updates the site. Settings: framework preset "None", empty build command, output directory `site`.

## License

The site's code is licensed under the **GNU AGPL v3** (see [LICENSE](LICENSE)). It bundles Ghostscript, which is AGPL, so the code must stay public.

Third-party components:
- ONNX Runtime Web: MIT
- BiRefNet: MIT
- ISNet: Apache-2.0
- jSquash: Apache-2.0
- Ghostscript: AGPL-3.0

Full list on the [licenses page](https://poppix.app/licenses.html).
