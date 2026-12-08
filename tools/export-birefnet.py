"""Exporte BiRefNet lite (MIT, ZhengPeng7/BiRefNet_lite) en ONNX à une taille fixe réduite (512 px).

Pourquoi : à 1024 px, BiRefNet lite demande ~6,7 Go en WebAssembly (limite 4 Go). À 512 px il tient
dans ~1 Go, comme ISNet à 1024 px, pour une vitesse comparable et une bien meilleure qualité.
La convolution déformable (torchvision deform_conv2d) n'existe pas dans ONNX Runtime Web : elle est
réécrite ici avec grid_sample (vérifié numériquement contre torchvision au lancement).

Usage : pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
        pip install "transformers<5" timm kornia einops onnx onnxruntime huggingface_hub
        python tools/export-birefnet.py 512 <dossier>/birefnet_lite_512.onnx
Puis : python tools/build-models.py <dossier> birefnet
"""
import sys, os, torch, torch.nn.functional as F
import torchvision.ops

SIZE = int(sys.argv[1]); OUT = sys.argv[2]


def deform_conv2d_gs(input, offset, weight, bias=None, stride=(1, 1), padding=(0, 0), dilation=(1, 1), mask=None):
    """Modulated deformable conv (stride 1, dilation 1) via bilinear grid_sample, zero padding."""
    O, _, kh, kw = [int(v) for v in weight.shape]
    B, C, H, W = [int(v) for v in input.shape]
    ph, pw = (padding, padding) if isinstance(padding, int) else padding
    K = kh * kw
    Ho, Wo = int(offset.shape[2]), int(offset.shape[3])
    ys = torch.arange(Ho, dtype=input.dtype).view(1, Ho, 1) - ph
    xs = torch.arange(Wo, dtype=input.dtype).view(1, 1, Wo) - pw
    cols = []
    for k in range(K):
        i, j = divmod(k, kw)
        dy = offset[:, 2 * k]; dx = offset[:, 2 * k + 1]
        py = ys + i + dy; px = xs + j + dx  # (B,Ho,Wo) absolute pixel coords
        gx = (px + 0.5) / W * 2 - 1; gy = (py + 0.5) / H * 2 - 1  # align_corners=False mapping
        grid = torch.stack([gx, gy], dim=-1)
        s = F.grid_sample(input, grid, mode='bilinear', padding_mode='zeros', align_corners=False)
        if mask is not None:
            s = s * mask[:, k:k + 1]
        cols.append(s)
    col = torch.stack(cols, dim=2)  # B,C,K,Ho,Wo  (weight layout is O,C,kh,kw -> C-major then K)
    col = col.reshape(B, C * K, Ho * Wo)
    out = torch.matmul(weight.reshape(O, C * K), col).reshape(B, O, Ho, Wo)
    if bias is not None:
        out = out + bias.view(1, O, 1, 1)
    return out


# ---- check equivalence with torchvision on random data ----
torch.manual_seed(0)
for k in (1, 3, 7):
    x = torch.randn(1, 8, 20, 24); w = torch.randn(5, 8, k, k); b = torch.randn(5)
    off = torch.randn(1, 2 * k * k, 20, 24) * 3; m = torch.rand(1, k * k, 20, 24) * 2
    ref = torchvision.ops.deform_conv2d(x, off, w, b, padding=k // 2, mask=m)
    got = deform_conv2d_gs(x, off, w, b, padding=k // 2, mask=m)
    print(f'deform check k={k}: max abs diff {(ref - got).abs().max().item():.2e}')

from huggingface_hub import snapshot_download
from transformers import AutoModelForImageSegmentation
src = snapshot_download('ZhengPeng7/BiRefNet_lite')
model = AutoModelForImageSegmentation.from_pretrained(src, trust_remote_code=True)
model.eval()
# patch the module-level deform_conv2d used by DeformableConv2d
mod = sys.modules[type(model).__module__]
assert hasattr(mod, 'deform_conv2d')
mod.deform_conv2d = deform_conv2d_gs


class Wrap(torch.nn.Module):
    def __init__(self, m):
        super().__init__(); self.m = m
    def forward(self, x):
        return self.m(x)[-1]  # final full-res logits


w = Wrap(model).eval()
x = torch.randn(1, 3, SIZE, SIZE)
with torch.no_grad():
    y = w(x)
print('output', tuple(y.shape))
torch.onnx.export(w, x, OUT, input_names=['input'], output_names=['output'], opset_version=17, dynamo=False,
                  do_constant_folding=True)
print('saved', OUT, os.path.getsize(OUT) / 1e6, 'MB')
