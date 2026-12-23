# zaikan-deepseek-harness

Image generation, editing, and interactive canvas plugin for **DeepSeek Harness**, powered by [zaikan.design](https://zaikan.design).

- **Download packaged plugin (includes compiled interactive canvas)**: [zaikan-deepseek-harness.zip](https://zaikan.design/integrations/zaikan-deepseek-harness.zip)
- **Create an API key**: [zaikan.design/agent](https://zaikan.design/agent)
- **Chinese guide**: [README.zh-CN.md](./README.zh-CN.md)

## Features

- Generate images directly in chat (quotes credits and asks for confirmation before running paid tasks)
- Edit existing images using natural language, markup annotations, or numbered pins
- Open an interactive canvas for background removal, brush erasing, aspect ratio changes, upscaling, deblurring, and text/watermark cleanup
- Check wallet balance (`balance`) and list recent assets (`assets`) directly in chat without opening a browser
- Browse available models with reference-image limits and transparent PNG support
- Shared account, credits, and asset library with the web Studio
- Supports free `im_test_...` test keys for integration checks

## Install

1. Download and unzip [zaikan-deepseek-harness.zip](https://zaikan.design/integrations/zaikan-deepseek-harness.zip).
2. In DeepSeek Harness, open **Plugins → Add plugin** and select the extracted `dsh-zaikan-image` folder (keep the folder on disk after installing).
3. Create an API key at [zaikan.design/agent](https://zaikan.design/agent):
   - Enable **`gen`** for image generation, markup, and annotations.
   - Enable **`clean`** if you also use background removal, erase, upscale, or cleanup tools.
4. Save the key under **Plugins → zaikan image** (or set the `ZAIKAN_API_KEY` environment variable before launch). Never paste your key into chat prompts.

### CLI install

From the parent directory of `dsh-zaikan-image`:

```sh
dsh plugin --profile web add ./dsh-zaikan-image
```

## Pricing & billing

- Pay as you go, no monthly subscription. Purchased credits never expire.
- USD: `$1 = 400 credits` (from `$5` one-time via Creem) · CNY: `¥1 = 100 credits`.
- Failed or timed-out tasks automatically refund credits.
- Start with an `im_test_...` key to verify the plugin flow without spending credits (returns simulated SVG).

## Notes

- Local reference images must live inside your session workspace (PNG, JPEG, or WebP, ≤10 MB each).
- Preview images inside chat are returned as tool results. For original resolution, open the original file or download from [zaikan.design/assets](https://zaikan.design/assets).
- Watermark removal is strictly for assets you own or are authorized to edit.

## License

MIT License — see [LICENSE](./LICENSE).
