# How it works

A statement goes through four steps, all in the browser:

```mermaid
flowchart LR
  A[Statement file] --> B[Read<br>csv.js]
  B --> C[Find repeats<br>recurring.js]
  C --> D[Compare with the list<br>match.js]
  D --> E[Review<br>importer.js]
  E --> F[(Browser storage)]
  G[Typed line<br>quickadd.js] --> F
  F --> H[List, year, cancel page, reminders]
```

Nothing joins the list until the visitor has seen it in the review and pressed the button.

## 1. Reading a file

[`csv.js`](../source/src/engine/csv.js) turns a file into rows of `{ day, text, cents }`.

| Question | How it is answered |
|---|---|
| Comma, semicolon, tab or bar? | Each is tried, and the one that gives the most rows of equal length wins. |
| Which column is which? | By its heading, in English and several other European languages. With no known heading, by what the column holds. |
| Is `03/04` in March or April? | One date with a day over 12 settles the whole file. Otherwise the order that keeps the file in sequence, with no future dates, wins. If both fit, the visitor can switch. |
| Is `1.234` a thousand or a decimal? | The other amounts in the file show which mark the bank uses. |
| Is a purchase plus or minus? | Banks differ, so the majority decides, with payments and refunds counted the other way. |
| Which dollar is `$`? | The visitor's own, if they use one. Otherwise US dollars. |

OFX and QFX files name their fields, so they skip the guessing. A PDF, an Excel file or an empty file gets a message that says
what to download instead.

## 2. Finding what repeats

[`recurring.js`](../source/src/engine/recurring.js) works in this order:

1. **Clean the description.** `PP*SPOTIFY 402-935-7733 CA` loses its payment prefix, phone number and state. Known services are
   recognised by name from [`services.js`](../source/src/data/services.js).
2. **Leave out what is not a bill:** transfers, cash, card payments, interest and pay.
3. **Group by company, then by price.** A new price that takes over where an old one stops joins it, which is how a price rise
   is found.
4. **Look for a rhythm.** The gaps between charges must fit one of seven: every week, 2 weeks, 4 weeks, month, 3 months,
   6 months or year. One skipped charge in four gaps is allowed, and monthly charges must stay near one day of the month.
5. **Sort the results.** Subscriptions are ticked. Rent, power and bills that vary are shown but not ticked. Plans that have
   stopped are listed apart.

A few evenly spaced visits to the same shop are treated as chance.

## 3. Comparing with the list

[`match.js`](../source/src/engine/match.js) pairs what was found with what is already on the list: the same price first, then
the nearest price within 35%. Each entry is used once. Without that rule, two Apple plans at $2.99 and $3.99 would overwrite each
other.

The review also points out a charge that came after a subscription was marked as cancelled.

## The two-day rule

[`schedule.js`](../source/src/engine/schedule.js) sets the last safe day two whole days before a charge.

Apple asks for a cancellation [at least 24 hours](https://support.apple.com/en-us/118428) before a trial ends. A date does not
tell the hour, so a charge on 3 January could come at one minute past midnight. Cancelling late on 2 January would then be too
late. Any time on 1 January always leaves the full 24 hours.

## Dates and money

- **A day is a whole number,** counted from 1 January 1970. A time zone or a clock change cannot move it.
- **Money is a whole number of cents.** Currencies without cents, like the yen, are handled too.
- **A plan charged on the 31st** falls on the last day of a short month and then goes back to the 31st.

## Privacy

The page carries this rule, which the browser enforces:

```
default-src 'none'; connect-src 'none'; form-action 'none'; …
```

The page's scripts cannot send data anywhere, even by mistake. Two things leave the page, and only when the visitor clicks: a link to
a company's cancel page or to another source, and a web search that names the service.

The list is kept in the browser's `localStorage`. The statement itself is never stored.

## The receipt

[`receipt.js`](../source/src/app/receipt.js) draws the print on a 2D canvas. WebGL2 then bends that picture like a curling
sheet and adds the shadow. Without WebGL2, the same drawing lies flat.

Pink means "about to charge you" across the whole site and is used for nothing else.
