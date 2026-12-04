# Texts

Where every text of the app lives and how a language is added.

## Translations

Every text lives in **`locales/translations.toml`**, with all languages side by side:

```toml
[flash_prepayment_booked]
en = "Prepayment of {amount} recorded."
pl = "Zaksięgowano nadpłatę {amount}."
pt = "Amortização antecipada de {amount} registada."
```

- Edit a text and reload the page.
- Keep the `{placeholders}` identical in every language.
- **Adding a language:** add it under `[_languages]` (e.g. `de = "Deutsch"`) and add a `de = "..."` line to every key. Anything missing falls back to English.
- A text is asked for by its whole key between quotes, never put together from pieces (`"cat_" + id`): where a name is chosen by a value, a table of whole keys does it.
- `tonka test fortress_wallet` checks that every key has every language, that placeholders match, that every key stands whole in the code, and that every text the code names as a key is one.
