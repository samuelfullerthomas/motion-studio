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

## Voiceover with Chatterbox

`npm run voice` reads `docs/script.md` (one numbered line per beat: `N. CAPS TITLE. Text read as written.`) and builds `vo/main/scratch_vo.wav` plus word timings. Voice settings live in `docs/pronunciations.json`:

```json
"voice": { "model": "mlx-community/chatterbox-8bit", "ref_audio": null, "exaggeration": 0.4 }
```

- `ref_audio: null` uses Chatterbox's stock voice. To clone a voice, point it at a clean WAV of that voice, 10 to 30 s of speech with no music. Only clone your own voice or one you have permission to use.
- `exaggeration` sets how expressive the read is; 0.4 is calm narration.
- Chatterbox gives the same audio for the same text, so re-running never fixes a bad take. Variety comes from the dictionary's alternative spellings and the sampling temperature, which the build cycles through across takes.

To try a single line by hand:

```sh
mlx_audio.tts.generate --model mlx-community/chatterbox-8bit --text "Hello there." --exaggeration 0.4 --output_path /tmp/try [--ref_audio voice.wav]
```

**Fixing pronunciation.** When a term comes out wrong, add a rule to `docs/pronunciations.json` instead of respelling the script (the script is also the captions):

```json
{ "text": "MCP", "say": ["Em-see-pee", "M-C-P"], "heard": "\\bm ?c ?p\\b" }
```

- `say` lists spellings to try, best first. Join letter acronyms with hyphens so they're read as one word.
- `heard` is a regex whisper's transcript must match, as many times as the term appears, for a take to pass. Use `null` for names: whisper can't judge how a name sounds, so render a few takes and pick one by ear.
- Rules apply in order, so put longer phrases before the acronyms inside them.

`npm run voice` (3 takes per beat, keeping the best) ends by listing any beat that still fails a term or dropped words. Rebuild only those with `node tools/voice.mjs --takes 3 --only 03,09`, then run `npm run captions` to retime the film.

## Credit

The engine follows 0xMovez's "How to build motion design studio with Opus 5.5" course on X: https://x.com/0xMovez/status/2104216919033192746 (more examples at https://www.prompt-motion.com/). The explainer kit (voice build with a pronunciation dictionary, word-anchored timing, captions, review player) was added on top.
