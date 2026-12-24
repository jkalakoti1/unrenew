# Unrenew

[![Tests](https://github.com/jkalakoti1/unrenew/actions/workflows/test.yml/badge.svg)](https://github.com/jkalakoti1/unrenew/actions/workflows/test.yml)

**A subscription tracker that reads your bank statement on your own device and shows the last safe day to cancel each charge.**

**[Open the live site](https://jkalakoti1.github.io/unrenew/)** and press **Try an example**.

![A receipt prints itself with every subscription charge of the next 12 months](docs/images/receipt.gif)

## The problem

Free trials turn into paid plans, and small monthly charges are easy to forget. In a
[2026 survey](https://www.self.inc/info/cost-of-unused-paid-subscriptions/), 70% of people had forgotten to cancel a free
trial. Many apps that help ask for a login to your bank first.

Unrenew needs no account and no bank login. You give it the statement file your bank already lets you download. The file is
read in the browser and never uploaded.

## What it does

| | |
|---|---|
| **Reads a statement** | Drop in a CSV, OFX or QFX file. Unrenew finds what repeats, how often, and whether the price went up. |
| **Reads a sentence** | Type `Photo editor trial ends Jan 3, then $24.99 a month` and it becomes an entry. |
| **Counts back** | Every charge gets a last safe day, two whole days earlier. |
| **Shows the year** | Each month is a strip of paper as long as what it costs. Take a subscription out and see what is left. |
| **Helps you cancel** | It opens the company's cancel page, or a web search, and writes a message that asks for written proof. |
| **Reminds you** | One calendar file puts the last safe days in your own calendar. |

![The list, with the last safe day and yearly cost of each subscription](docs/images/list.jpg)

<details>
<summary>More screenshots</summary>

**What a statement turned up**
![The review of a statement: six subscriptions found in 278 transactions](docs/images/review.jpg)

**The year, one strip a month**
![Twelve months as strips of paper, each as long as its cost](docs/images/year.jpg)

**Cancelling**
![A cancellation message ready to copy](docs/images/cancel.jpg)

**Reminders**
![A calendar page with the last safe days marked](docs/images/reminders.jpg)

**On a phone**

<img src="docs/images/phone-home.jpg" width="250" alt="The first screen on a phone"> <img src="docs/images/phone-list.jpg" width="250" alt="The list on a phone"> <img src="docs/images/phone-why.jpg" width="250" alt="The two-day rule on a phone">

</details>

The companies in the pictures are invented.

## Try it

Open **[jkalakoti1.github.io/unrenew](https://jkalakoti1.github.io/unrenew/)** and press **Try an example**.

To run it from your own computer, choose **Code**, then **Download ZIP**, unpack it and double-click `index.html`. It needs no
installation and no server, and it works offline.

## How it is built

Plain JavaScript, CSS and HTML, with no framework and nothing to load at run time. The interesting parts:

- **Finding what repeats.** Bank descriptions are messy. The engine cleans them up, groups charges by company, splits them
  by price, and looks for a steady rhythm from weekly to yearly. It follows a plan through a price rise and keeps two plans
  from one company apart.
- **Reading files from different banks.** Separators, decimal commas, date order, column names in several languages and files
  with no header row are worked out from the file itself. When the date order is unclear, the visitor can switch it.
- **Dates and money without rounding errors.** Days are whole numbers and money is whole cents, so time zones and
  floating-point sums cannot shift a result.
- **Privacy the browser enforces.** A Content Security Policy blocks the page's scripts from connecting anywhere.
- **Motion with a purpose.** The receipt is a sheet of paper bent in WebGL2, with a flat drawing as the fallback. Visitors who
  ask for less motion get none.

[How it works](docs/how-it-works.md) explains each part, and [Development](docs/development.md) covers the code layout, the
tests and how to change something.

## Tests

41 tests cover the engine: reading files, finding repeats, dates, money and the typed line. They run on Linux and Windows
with every push, which also checks that the built site matches its source.

## Limits

- It was tested with typical bank layouts and made-up data, not with real files from every bank.
- A trial that has not charged yet is on no statement, so it has to be typed in.
- A yearly plan needs two charges on the statement before it shows as a pattern, unless Unrenew knows the service.
- It does not cancel anything for you, and it does not convert currencies.
- The list lives in one browser. Clearing that browser's data deletes it, so the page offers a copy to save.

## Credits

- Built with [Claude Code](https://claude.com/claude-code), an AI coding tool.
- Parts of the styles and motion come from [taste-skill](https://github.com/Leonxlnx/taste-skill) by Leonxlnx, under the MIT licence.
- The typeface is [Host Grotesk](https://github.com/Element-Type/HostGrotesk), under the SIL Open Font License 1.1.

The full notices are in [assets/licenses.txt](assets/licenses.txt). Service names belong to their owners, who have no part in
this project.
