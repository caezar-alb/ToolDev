# Third-party notices

## BiRefNet Lite 512 ONNX

ForgeDev downloads and runs the BiRefNet Lite 512 ONNX model in the user's browser. The model files are hosted by the upstream project and are not committed to this repository.

- Upstream model: https://huggingface.co/studioludens/birefnet-lite-512
- Pinned model revision: `18d56c586d2b29bb33a1a38a3a8bdaeec5c08e36`
- Upstream source model: ZhengPeng7/BiRefNet_lite
- License: MIT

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


## rembg (Python background-removal library)

ToolDev integrates the upstream project [danielgatis/rembg](https://github.com/danielgatis/rembg), pinned to tag v2.0.87.

- Project license: MIT.
- Copyright: Copyright (c) 2020-present Daniel Gatis.
- Upstream license: https://github.com/danielgatis/rembg/blob/v2.0.87/LICENSE.txt

The rembg package and the model weights it can load are separately licensed. ToolDev selects birefnet-general rather than rembg's default bria-rmbg. The BiRefNet maintainers have confirmed MIT licensing for the BiRefNet code and weights; review the upstream model repository and notices when updating model weights.

Upstream model source: https://github.com/ZhengPeng7/BiRefNet  
Upstream rembg model catalogue: https://github.com/danielgatis/rembg#models

The optional ViTMatte refinement checkpoint is downloaded by rembg on demand. Its model weights retain their own upstream licensing terms; verify those terms independently before redistributing model files.
