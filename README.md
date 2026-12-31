# Live Translator

This worked except for some small bugs, but every time Claude fixed a bug, it'd make the whole app worse. I'm giving up on this project.

A phone screen that two people share to talk across languages. Each side has its own language, color and controls.

## Why

I made this because Google Translate is inadequate for two people talking face to face. This app is built for only that:

- Both people can follow everything. Each has a side of the screen, with buttons and messages in their own language.
- "Start" listens for both languages, so nobody has to press anything before they speak.
- Mistakes can be found and fixed: "Check" shows what a translation really says, "Edit" corrects what was heard, and "Switch side" moves a message to the person who said it.
- Messages are translated on the device, with no account, and the conversations stay there.

## Running it

```sh
npm install
npm run models # downloads 640 MB of translation and speech models, once
npm run dev
```

`npm run build` type-checks and builds to `dist/`, which any static host can serve. For a site that isn't at the root of its domain, add the path: `npm run build -- --base=/path/`.

Every push to `main` publishes the site on GitHub Pages, using [this workflow](.github/workflows/pages.yml).

## On an iPhone

Open the site in Safari. To get an icon, use Share, then "Add to Home Screen".

- The first "Start" or "Speak" downloads speech recognition, which is 226 MB, so use Wi-Fi. It is kept for next time.
- The app on the Home Screen has its own storage. It doesn't share conversations or downloads with Safari, so download languages in the one you use.
- iPhones may ask for the microphone again each time the app is opened.
- While "Start" is on, the screen stays on too, since a locked iPhone turns the microphone off.

## Without a connection

Everything works offline once it has been downloaded:

1. Open the app with a connection, which keeps the app itself.
2. Tap a language at the top, then the download button next to each language you need. A check mark shows that one is ready.

- The first language is a download of 270 to 295 MB, as it comes with speech recognition for all nine. Each one after that is 47 to 68 MB.
- Any two downloaded languages work together. English only needs speech recognition, so it is ready as soon as any other is.
- "Start", "Speak" and messages download what they need too, so languages that have been used in both directions are also kept.
- On an iPhone, use the app on the Home Screen for this. Safari itself deletes a site's data after 7 days of use without a visit to that site.
- A download that is interrupted goes on from where it stopped.
- In Chrome and Edge, downloaded languages are translated by the app's own translator, and without a connection, speech is recognized by the app too. In Firefox, only typing works.

How it works: `src/offline/serviceWorker.ts` keeps the app's files, and `vite.config.ts` tells it which ones there are. With a connection, the latest version of the page opens. If that takes more than 2 seconds, the kept one opens instead. `npm run dev` has no service worker, so try this with `npm run build` and `npm run preview`.

## Translation

Messages are translated on the device, so there is no account, key or server. There are two translators:

- **The browser's**, through the [Translator API](https://developer.chrome.com/docs/ai/translator-api), where there is one: Chrome 138 or later on computers, Chrome 161 or later on supported Android devices, and recent versions of Edge. Browsers want a click for each new pair of languages. When one click needs two pairs, the messages in the second show a "Translate" button.
- **The app's own** everywhere else, including Safari on iPhones, and for languages that were downloaded ahead of time. It is the engine and the models that Firefox uses, running in the page.

The first message in a new pair of languages downloads them, unless they are already here. The page has to come from HTTPS or `localhost`.

**Translations can be wrong**, and even lose a "twice" or a "not". "Check" under a message translates its translation back into the speaker's language, which shows most such mistakes. It can't show all of them, so don't rely on the app where a mistake could hurt someone.

About the app's own translator:

- Each model translates one way, to or from English, and is a download of 23 to 34 MB. A conversation with English needs two of them and one without needs four, since it goes through English.
- Models are kept in the browser's cache. Safari deletes a site's data after 7 days of use without a visit to that site, and then they are downloaded again.
- `src/translation/models.json` lists the models with their checksums. `npm run models` downloads them from Mozilla into `public/models/`, which isn't committed.
- Firefox limits the engine to a list of likely words for each sentence, which is faster. The app doesn't, as that list caused mistakes such as "two-silly" for "two nights".
- `vendor/bergamot/` holds the engine, unchanged from Firefox (version 0.6.0, under the [MPL 2.0](vendor/bergamot/LICENSE)).

## Speech

- "Speak" listens for that side's language and stops after the first thing said.
- "Start" listens for both languages at once and works out who is speaking. It is sometimes wrong. "Switch side" then moves the message.
- A short pause ends a message, so with "Start", people need to leave a gap between speakers. "Start" gives up after 30 seconds of silence and "Speak" after 10.

As with translation, there are two ways to recognize speech:

- **The app's own** in Safari, in every browser on an iPhone or iPad, and in Chrome and Edge without a connection. It runs in the page, so what people say stays on the device.
- **The browser's** [speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) everywhere else, such as Chrome. **Chrome sends the audio to an online service to recognize it**, so unlike translation, this is not private to the device and needs a connection. Firefox has none, so only typing works there.

Safari has speech recognition too, but the app can't rely on it. Since iOS 27, [it can stop hearing anything for a while](https://bugs.webkit.org/show_bug.cgi?id=321436) after a site cuts it short, and listening for two languages means doing that every few seconds.

About the app's own speech recognition:

- It is OpenAI's [Whisper](https://github.com/openai/whisper) in its "small" size, with [Silero VAD](https://github.com/snakers4/silero-vad) to notice when someone speaks, both running on [ONNX Runtime](https://onnxruntime.ai).
- It adds punctuation, so questions are translated as questions.
- With "Start", it writes down what it heard in both languages and goes by the one that fits better. Whisper also guesses the language, but that guess follows the speaker's accent: it takes Spanish with an English accent for English. The stronger the accent, the more often the side is still wrong.
- It makes the most mistakes in Japanese, Chinese and Arabic, and the fewest in English, Spanish and German.
- Text appears once someone pauses, not while they speak. A short sentence takes 2 to 3 seconds on a recent Mac. The longer someone speaks without a pause, the longer it takes, so after 10 seconds a breath is enough to end a message.
- It takes up to 1 GB of memory, along with the translator. An old iPhone may not have that, and then Safari reloads the page.
- `src/speech/models.json` lists its files with their checksums, and `npm run models` downloads them along with the translation models.

About the browser's:

- In Chrome on computers, "Start" goes by the recognizer that is sure of a word first. "Switch side" also shows what was heard in the other language.
- Chrome on Android can only listen for one language at a time, so there "Start" goes back and forth between the two people.
- The text has no punctuation. Some languages, such as Spanish, often tell a question from a statement only by its question mark, so spoken questions can be translated as statements. "Edit" lets people add one.

## History

Conversations are saved in the browser's [local storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage), with their translations. They are never sent anywhere, and the app reopens where people left off. "Menu" at the top starts a new conversation, or goes back to an earlier one.

- They belong to one browser and one address, so a different browser, port or domain starts empty.
- They aren't encrypted. Anyone using the same browser profile can read them.
- The bin next to a conversation in the menu deletes it for good, after asking. Clearing the site's data in the browser deletes them all.
- Safari deletes them after 7 days of use without a visit to the site.
- If storage is blocked or full, the app still works but new messages are lost on reload, without a warning.

## Layout

- `src/translation/`: translates messages, with the browser's translator or the app's own
- `src/speech/`: listens to the microphone and works out which language is spoken, with the browser's speech recognition or the app's own
- `src/offline/`: lets the app open without a connection, and downloads languages ahead of time
- `src/modelStore.ts`: downloads the models and keeps them in the browser's cache
- `src/conversation/`: state, as a reducer, the saved history, and the hook that connects them to the microphone
- `src/components/`: the screen's parts, each with a CSS module
- `src/i18n/`: interface text in nine languages, plus date, number and language-name formatting
- `src/fitToKeyboard.ts`: makes room for the keyboard on iPhones
- `src/global.css`: colors, base styles and each side's theme
