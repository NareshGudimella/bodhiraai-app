# Translations (English, Hindi, Telugu)

The app speaks the language chosen in Settings → Language (saved on the device and on the account via `POST /me/locale`).

## Using it

```tsx
import { useT } from '../../i18n';

const { t, locale } = useT('student');           // namespace: common | auth | student | teacher | parent | admin
t('Submit')
t('Live', { ctx: 'class status badge' })         // context-specific translation
t('Due {date}', { date: d.toLocaleDateString(locale) })
n === 1 ? t('{n} lesson', { n }) : t('{n} lessons', { n })
```

Outside components (hooks' `Alert`s, helpers): `translate('student', 'Couldn’t submit')`.

- The English text is the key. Write it exactly as it should appear in English.
- Put the whole sentence in one key with `{placeholders}`; never glue translated fragments together (word order differs in Hindi and Telugu, e.g. verbs come last).
- One `t()` call per plural form; never pass a computed key or a template literal.
- Dates, times and numbers: format with `locale` (`en-IN`, `hi-IN`, `te-IN`).
- Don't translate: user content from the API (names, subject and lesson titles, messages), API error messages, the brand "BODHIRA AI", codes and IDs.

## Context (`ctx`)

Add `ctx` whenever the same English could need a different translation, or the meaning isn't obvious from the text alone. The catalog key becomes `"<text>|<ctx>"`, and the `ctx` text is what a translator reads, so make it a short description of where and how the text is used:

| English | ctx | Why |
|---|---|---|
| `Live` | `class status badge` | status adjective, not the verb "to live" |
| `Present` | `attendance mark` | उपस्थित / హాజరు, not "gift" or "now" |
| `Grade` | `school year, e.g. Grade 10` | कक्षा / తరగతి |
| `Grade` | `verb: mark a submission` | अंक दें / గ్రేడ్ ఇవ్వండి |
| `Paper` | `exam paper` | |
| `Class` | `a section of students, e.g. 10-A` | |

Lookup order: `<text>|<ctx>` in the screen's namespace, then in `common`, then plain `<text>` in both, then the English text.

## Catalogs

`locales/<lang>/<namespace>.json`, keyed by the English text (with `|ctx` when used). Shared UI words (Cancel, Save, Retry, tab labels, empty and error states) go in `common`; screen text goes in the role's namespace.

Translation style:

- **Hindi:** standard Hindi in Devanagari, polite आप form. **Telugu:** standard Telugu, polite మీరు form. Both should sound natural to a school student and their parents: simple and friendly, not literary or bureaucratic.
- Keep English words that Indian schools commonly use as loanwords, written in the script: Quiz → क्विज़ / క్విజ్, Assignment → असाइनमेंट / అసైన్‌మెంట్, Live class → लाइव क्लास / లైవ్ క్లాస్, XP, AI, PDF, OTP.
- Glossary, taken from the web app (`bodhiraai.com/lang/*.json`), so both apps use the same words: Subjects विषय / విషయాలు; Chapter अध्याय / అధ్యాయం; Lesson पाठ / పాఠం; Dashboard डैशबोर्ड / డాష్‌బోర్డ్; Settings सेटिंग्स / సెట్టింగ్‌లు; Logout लॉग आउट / లాగ్ అవుట్; Attendance उपस्थिति / హాజరు; Teacher शिक्षक / ఉపాధ్యాయుడు; Parent अभिभावक / తల్లిదండ్రులు; Student छात्र / విద్యార్థి.
- Keep `{placeholders}`, emoji and punctuation such as `·` exactly as they are.
- Keep button labels short; they share the width with English.

## Checking

`npm run i18n:check` lists keys used in `src/` that are missing from a Hindi or Telugu catalog, and any computed keys. Add `-- <namespace>` to check one namespace.
