# Third-party notices

## BG0 browser remover

ToolDev uses the `@bg0/browser` 0.1.1 package from opencoredev/bg0 for browser-local inference and PNG alpha compositing. Its source is licensed under Apache-2.0. The package downloads model files on first use; the image itself stays in browser memory.

- BG0 source and license: https://github.com/opencoredev/bg0
- Local copy of the Apache-2.0 license: `licenses/BG0-APACHE-2.0.txt`
- Package: https://www.npmjs.com/package/@bg0/browser
- Upstream model: https://huggingface.co/studioludens/birefnet-lite-512
- Pinned model revision used by the package: `4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7`
- Upstream source model: ZhengPeng7/BiRefNet_lite
- License: MIT
- Transformers.js and ONNX Runtime Web are runtime dependencies and retain their own package licenses.

Copyright (c) 2024 ZhengPeng  
Copyright (c) 2026 Studio Ludens V.O.F.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
