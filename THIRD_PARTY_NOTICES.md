# Third-party notices

## Background remover: ISNet INT8

TemperDevWorks uses Transformers.js 3.8.1, licensed under Apache-2.0, to run local inference with ONNX Runtime Web. The model weights use weight-only QDQ quantization (INT8 weights, FP32 activations) and are fetched from a pinned Hugging Face revision. User images stay in browser memory.

- Model repository: https://huggingface.co/xrds/isnet-general-onnx-int8
- Pinned model revision: `71eff2372ec9c8edbc6ca637ded591423d23b65a`
- Upstream model: `imgly/isnet-general-onnx`
- Model license: MIT, copyright (c) imgly GmbH; see `licenses/ISNET-MIT.txt`.
- Transformers.js is licensed under Apache-2.0; see `licenses/HUGGINGFACE-TRANSFORMERS-APACHE-2.0.txt`.
- ONNX Runtime Web is MIT-licensed; see https://github.com/microsoft/onnxruntime/blob/main/LICENSE.
