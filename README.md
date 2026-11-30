# motion-studio

Motion videos rendered from code. Each film is a pure function of time (`window.seek(t)` paints frame t on a canvas), Playwright renders the frames, and `ffmpeg` muxes them with a synthesized score. Claude Code does the authoring through the `motion-reel` skill; `CLAUDE.md` holds the rules it works by.

There are two modes:

- **Reel:** a short product or launch video (about 20 s, 9:16), built from real product screenshots.
- **Narrated explainer:** a voiced story of a minute or more, with a voiceover, captions timed to the spoken words, and a review player you can comment on. The kit is in `explainer/`.

## Setup

```sh
npm i
npx playwright install chromium
brew install ffmpeg
```

Explainers also need:

```sh
brew install whisper-cpp
# model: ~/.local/share/whisper/ggml-large-v3-turbo-q5_0.bin (or set $WHISPER_MODEL)
pip install mlx-audio   # Chatterbox TTS on Apple silicon: mlx-community/chatterbox-8bit
```

## Start a project

Every film gets its own folder; the engine stays untouched.

```sh
rsync -a --exclude node_modules --exclude out --exclude docs --exclude assets --exclude refs --exclude explainer ~/personal-code/motion-studio/ ~/motion-<slug>/
ln -s ~/personal-code/motion-studio/node_modules ~/motion-<slug>/node_modules
mkdir -p ~/motion-<slug>/{assets,refs,docs}

# narrated explainer only: lay the kit over it
rsync -a ~/personal-code/motion-studio/explainer/ ~/motion-<slug>/
mkdir -p ~/motion-<slug>/{vo,out}
```

Then, in Claude Code, from that folder: `/motion-reel <url> [duration] [format]`, or describe the explainer you want.

## Commands

| Command | What it does |
| --- | --- |
| `npm run stills` | Contact sheet of frames in `out/contact.png`, for checking without rendering |
| `npm run draft` | 30 fps render with sound, for timing |
| `npm run build` | Final 60 fps with motion blur in `out/final.mp4` (slow: a 4.5 min film took 79 min) |
| `npm run review` | Poster, phone-size preview and loop check |

Explainer projects add:

| Command | What it does |
| --- | --- |
| `npm run voice` | Builds the voiceover from `docs/script.md`: several takes per beat, checked by whisper against `docs/pronunciations.json` |
| `npm run captions` | Word timings and captions from the voiceover |
| `npm run stage <dir>` | Stages the review player for publishing as an Artifact |
| `npm run share` | `out/share.mp4` under 30 MB (`build` runs it too) |

## Credit

The engine follows 0xMovez's "How to build motion design studio with Opus 5.5" course on X: https://x.com/0xMovez/status/2104216919033192746 (more examples at https://www.prompt-motion.com/). The explainer kit (voice build with a pronunciation dictionary, word-anchored timing, captions, review player) was added for "Why the Relevance Agent looks like that", November 2026.
