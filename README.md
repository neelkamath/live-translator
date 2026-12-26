# Live Translator

A phone screen that two people share to talk across languages. Each side has its own language, color and controls.

```sh
npm install
npm run models # downloads 420 MB of translation models, once
npm run dev
```

`npm run build` type-checks and builds to `dist/`, which any static host can serve. For a site that isn't at the root of its domain, add the path: `npm run build -- --base=/path/`.

Every push to `main` publishes the site on GitHub Pages, using [this workflow](.github/workflows/pages.yml).

## On an iPhone

Open the site in Safari. To get an icon, use Share, then "Add to Home Screen", and **turn off "Open as Web App"**. The icon then opens Safari. Apps opened from the home screen without Safari [can't use speech recognition](https://bugs.webkit.org/show_bug.cgi?id=225298), so the microphone wouldn't work.

## Translation

Messages are translated on the device, so there is no account, key or server. There are two translators:

- **The browser's**, through the [Translator API](https://developer.chrome.com/docs/ai/translator-api), where there is one: Chrome 138 or later on computers, Chrome 161 or later on supported Android devices, and recent versions of Edge. Browsers want a click for each new pair of languages. When one click needs two pairs, the messages in the second show a "Translate" button.
- **The app's own** everywhere else, including Safari on iPhones. It is the engine and the models that Firefox uses, running in the page.

The first message in a new pair of languages downloads them, which needs a connection. The page has to come from HTTPS or `localhost`.

**Translations can be wrong**, and even lose a "twice" or a "not". "Check" under a message translates its translation back into the speaker's language, which shows most such mistakes. It can't show all of them, so don't rely on the app where a mistake could hurt someone.

About the app's own translator:

- Each model translates one way, to or from English, and is a download of 23 to 34 MB. A conversation with English needs two of them and one without needs four, since it goes through English.
- Models are kept in the browser's cache. Safari deletes a site's data after 7 days of use without a visit to that site, and then they are downloaded again.
- `src/translation/models.json` lists the models with their checksums. `npm run models` downloads them from Mozilla into `public/models/`, which isn't committed.
- Firefox limits the engine to a list of likely words for each sentence, which is faster. The app doesn't, as that list caused mistakes such as "two-silly" for "two nights".
- `vendor/bergamot/` holds the engine, unchanged from Firefox (version 0.6.0, under the [MPL 2.0](vendor/bergamot/LICENSE)).

## Speech

The microphone uses the browser's [speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). **Chrome sends the audio to an online service to recognize it**, so unlike translation, this is not private to the device and needs a connection. Safari recognizes speech on the device for the languages it can, and otherwise uses Apple's service.

- "Speak" listens for that side's language and stops after the first thing said.
- "Start" listens for both languages at once and works out who is speaking from the recognizer that is sure of a word first. It is sometimes wrong. "Switch side" then moves the message and shows what was heard in the other language.
- Browsers on phones can only listen for one language at a time, so there "Start" goes back and forth between the two people.
- A pause of 1.5 seconds ends a message, so with "Start", people need to leave a short gap between speakers. "Start" gives up after 30 seconds of silence and "Speak" after 10.
- The text has no punctuation. Some languages, such as Spanish, often tell a question from a statement only by its question mark, so spoken questions can be translated as statements. "Edit" lets people add one.

## History

Conversations are saved in the browser's [local storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage), with their translations. They are never sent anywhere, and the app reopens where people left off.

- They belong to one browser and one address, so a different browser, port or domain starts empty.
- They aren't encrypted, and neither are backups. Anyone using the same browser profile can read them.
- The bin next to a conversation in the history deletes it for good, after asking. Clearing the site's data in the browser deletes them all.
- Safari deletes them after 7 days of use without a visit to the site. "Back up" in the history saves them all in one file, and "Restore" brings them back, on any device. Restoring only adds conversations that are missing.
- If storage is blocked or full, the app still works but new messages are lost on reload, without a warning.

## Layout

- `src/translation/`: translates messages, with the browser's translator or the app's own
- `src/speech/`: listens to the microphone and works out which language is spoken
- `src/conversation/`: state, as a reducer, the saved history, and the hook that connects them to the microphone
- `src/components/`: the screen's parts, each with a CSS module
- `src/i18n/`: interface text in nine languages, plus date, number and language-name formatting
- `src/fitToKeyboard.ts`: makes room for the keyboard on iPhones
- `src/global.css`: colors, base styles and each side's theme
