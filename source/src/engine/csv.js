/** Bank and card statements (CSV of any shape, OFX and QFX) to plain rows: { day, text, cents } where cents > 0 is money out. */
import { isReal, monthNumber, toDay } from './dates.js';
import { CURRENCIES, currencyIn, parseAmount } from './money.js';

export class StatementError extends Error { constructor(code) { super(code); this.code = code; } }

/** RFC 4180 with any single-character separator. */
export function splitRows(text, sep) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
function separator(text) {
  const head = text.slice(0, 20000);
  let best = [',', 0];
  for (const sep of [',', ';', '\t', '|']) {
    const counts = splitRows(head, sep).map((r) => r.length).filter((n) => n > 2);
    const usual = new Map();
    for (const n of counts) usual.set(n, (usual.get(n) ?? 0) + 1);
    const score = Math.max(0, ...usual.values());
    if (score > best[1]) best = [sep, score];
  }
  return best[0];
}

// ------------------------------------------------------------------ dates
/** A cell to its readings: [y, m, d] as month first and as day first; the same twice when only one reading exists. */
function readDate(cell) {
  const t = String(cell ?? '').trim().replace(/[T ]\d{1,2}:\d{2}.*$/, '').replace(/,/g, ' ').replace(/\s+/g, ' ');
  let p = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t) ?? /^(20\d{2})(\d{2})(\d{2})$/.exec(t);
  if (p) return one(+p[1], +p[2], +p[3]);
  p = /^(\d{1,2})[-/. ]([A-Za-z]{3,9})\.?[-/. ](\d{2}|\d{4})$/.exec(t);
  if (p) return one(year(p[3]), monthNumber(p[2]), +p[1]);
  p = /^([A-Za-z]{3,9})\.?[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/.exec(t);
  if (p) return one(year(p[3]), monthNumber(p[1]), +p[2]);
  p = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{2}|\d{4})$/.exec(t);
  if (!p) return null;
  const y = year(p[4]); const a = +p[1]; const b = +p[3];
  const mdy = isReal(y, a, b) ? toDay(y, a, b) : null;
  const dmy = isReal(y, b, a) ? toDay(y, b, a) : null;
  return mdy == null && dmy == null ? null : { mdy, dmy, dots: p[2] === '.' };
}
const year = (t) => (t.length === 2 ? 2000 + Number(t) : Number(t));
const one = (y, m, d) => (isReal(y, m, d) ? { mdy: toDay(y, m, d), dmy: toDay(y, m, d) } : null);

/** Decides between month first and day first for the whole file. */
function dateOrder(cells, latest) {
  const read = cells.map(readDate).filter(Boolean);
  if (read.some((r) => r.mdy == null)) return { order: 'dmy', sure: true };
  if (read.some((r) => r.dmy == null)) return { order: 'mdy', sure: true };
  if (read.every((r) => r.mdy === r.dmy)) return { order: 'mdy', sure: true };
  if (read.some((r) => r.dots)) return { order: 'dmy', sure: true };
  const cost = (key) => {
    const days = read.map((r) => r[key]);
    const future = days.filter((d) => d > latest + 3).length;
    let turns = 0; let dir = 0;
    for (let i = 1; i < days.length; i++) { const s = Math.sign(days[i] - days[i - 1]); if (s && dir && s !== dir) turns++; if (s) dir = s; }
    return future * 5 + turns;
  };
  const a = cost('mdy'); const b = cost('dmy');
  return { order: b < a ? 'dmy' : 'mdy', sure: a !== b };
}

// ------------------------------------------------------------------ columns
const HEAD = {
  date: /^(transaction|trans\.?|posted|posting|post|booking|value|completed|started|effective)?[ _]*(date|day|datum|fecha|data)( posted| \(utc\))?$|^date |^buchung(stag|sdatum)?$|^wertstellung|^valuta(datum)?$|^boekdatum|^fecha |^data /i,
  text: /descr|merchant|payee|^name$|narrative|details|memo|counterparty|appears on|reference text|beneficiary|concept|verwendungszweck|buchungstext|empf.nger|beg.nstigter|auftraggeber|zahlungspflichtiger|libell|omschrijving|^naam|causale/i,
  amount: /^(transaction |billing |local |net )?amount( \(?[a-z$€£]{1,4}\)?)?$|^value$|^betrag|^umsatz|^montant|^import[eo]|^bedrag/i,
  out: /debit|withdraw|paid out|money out|^out$|spent|charges?$|^soll$|^d.bit|^cargo/i,
  in: /credit|deposit|paid in|money in|^in$|payments?$|^haben$|^cr.dit|^abono/i,
  type: /^(transaction )?type$|debit.?credit|credit.?debit|^cr.?dr$|^dr.?cr$|^direction$/i,
  currency: /currency|^ccy$|^w.+hrung$|^devise$|^divisa$|^moneda$/i,
};
function headerRow(rows) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const cells = rows[i];
    if (cells.length < 3 || !cells.some((c) => HEAD.date.test(c))) continue;
    if (cells.some((c) => readDate(c))) continue;
    const both = cells.find((c) => HEAD.type.test(c));
    if (cells.some((c) => HEAD.amount.test(c) || (c !== both && HEAD.out.test(c)))) return i;
  }
  return -1;
}
function columnsOf(head, rows) {
  const at = (re, not = () => false) => head.findIndex((c, i) => re.test(c) && !not(c, i));
  const type = at(HEAD.type);
  const filled = (i) => rows.filter((r) => readDate(r[i])).length;
  const named = head.map((c, i) => (HEAD.date.test(c) ? i : -1)).filter((i) => i >= 0);
  const most = Math.max(0, ...named.map(filled));
  const dates = named.filter((i) => filled(i) === most);
  // the day the purchase was made beats the day it was booked; both keep the same rhythm
  const date = dates.find((i) => /trans|started/i.test(head[i])) ?? dates[0];
  const texts = head.map((c, i) => (HEAD.text.test(c) && i !== type && !HEAD.date.test(c) ? i : -1)).filter((i) => i >= 0);
  const first = [/^(original )?descr/i, /merchant|payee|^name$|counterparty|empf.nger|beg.nstigter|zahlungspflichtiger|^naam/i, /./];
  texts.sort((a, b) => first.findIndex((r) => r.test(head[a])) - first.findIndex((r) => r.test(head[b])));
  return { date, texts: texts.slice(0, 2), amount: at(HEAD.amount), out: at(HEAD.out, (c, i) => i === type), in: at(HEAD.in, (c, i) => i === type), type, currency: at(HEAD.currency) };
}
/** No header (Wells Fargo sends none), or one in words not known here: the columns are told by what is in them. */
function columnsByContent(all) {
  const rows = all.filter((r) => r.some((c) => readDate(c)));
  if (!rows.length) return null;
  const width = Math.max(...rows.map((r) => r.length));
  const sample = rows.slice(0, 200);
  const share = (i, test) => sample.filter((r) => test(r[i] ?? '')).length / sample.length;
  const cols = Array.from({ length: width }, (_, i) => i);
  const date = cols.find((i) => share(i, (c) => readDate(c)) > 0.8);
  if (date == null) return null;
  const amount = cols.find((i) => i !== date && share(i, (c) => /\d/.test(c) && !readDate(c) && /[.,]\d{2}\)?-?$/.test(c) && parseAmount(c) != null) > 0.8);
  if (amount == null) return null;
  const long = (i) => sample.reduce((n, r) => n + ((r[i] ?? '').match(/[A-Za-z]/g)?.length ?? 0), 0);
  const text = cols.filter((i) => i !== date && i !== amount).sort((a, b) => long(b) - long(a))[0];
  return text == null ? null : { date, texts: [text], amount, out: -1, in: -1, type: -1, currency: cols.find((i) => i !== text && share(i, (c) => /^[A-Z]{3}$/.test(c) && CURRENCIES.includes(c)) > 0.8) ?? -1 };
}

const MONEY_IN = /payment.{0,12}(thank|received)|thank you|autopay|payroll|salary|direct dep|refund|cash ?back|interest (paid|payment)|deposit|reversal|returned|gutschrift|gehalt|lohn/i;

/** @returns {{ rows: {day:number,text:string,cents:number}[], currency: string|null, sureOfDates: boolean, order: string }} */
export function readCsv(text, { latest, order: forced, home } = {}) {
  const sep = separator(text);
  const all = splitRows(text, sep);
  if (all.length < 2) throw new StatementError('empty');
  const h = headerRow(all);
  const named = h >= 0 ? columnsOf(all[h], all.slice(h + 1, h + 60)) : null;
  const whole = (c) => c && c.date != null && c.date >= 0 && c.texts.length && (c.amount >= 0 || c.out >= 0);
  const cols = whole(named) ? named : columnsByContent(all);
  if (!cols || cols.date == null || cols.date < 0 || (cols.amount < 0 && cols.out < 0)) throw new StatementError('columns');
  if (!cols.texts.length) throw new StatementError('columns');
  const body = all.slice(h + 1).filter((r) => readDate(r[cols.date]));
  if (!body.length) throw new StatementError('empty');
  const { order, sure } = forced ? { order: forced, sure: true } : dateOrder(body.map((r) => r[cols.date]), latest ?? Infinity);
  const moneyCells = body.flatMap((r) => [r[cols.amount], r[cols.out]]).filter(Boolean);
  const comma = moneyCells.some((c) => /,\d{2}\D*$/.test(c)) && !moneyCells.some((c) => /\.\d{2}\D*$/.test(c));
  const currency = (cols.currency >= 0 ? currencyIn(body.find((r) => r[cols.currency])?.[cols.currency], home) : null)
    ?? currencyIn(moneyCells.find((c) => currencyIn(c)), home) ?? (h >= 0 ? currencyIn(all[h].join(' '), home) : null);
  const amount = (c) => parseAmount(c, { currency: currency ?? 'USD', comma });
  const rows = [];
  for (const r of body) {
    const day = readDate(r[cols.date])[order];
    const words = [...new Set(cols.texts.map((i) => r[i]).filter(Boolean))].join(' ').replace(/\s+/g, ' ');
    if (day == null || !words) continue;
    let cents; let signed = false;
    if (cols.out >= 0 && cols.amount < 0) {
      const out = amount(r[cols.out]); const back = cols.in >= 0 ? amount(r[cols.in]) : null;
      cents = out ? Math.abs(out) : back ? -Math.abs(back) : null;
    } else {
      cents = amount(r[cols.amount]);
      const kind = cols.type >= 0 ? r[cols.type] : '';
      if (cents != null && /^(debit|dr|d|out)$/i.test(kind)) { cents = Math.abs(cents); signed = true; }
      else if (cents != null && /^(credit|cr|c|in)$/i.test(kind)) { cents = -Math.abs(cents); signed = true; }
      else if (cents != null) cents = -cents; // a minus is money out, until the vote below says otherwise
    }
    if (cents) rows.push({ day, text: words, cents, signed });
  }
  if (!rows.length) throw new StatementError('empty');
  if (cols.amount >= 0) {
    // some cards write purchases as plus, some as minus: payments and refunds stand on the other side
    let vote = 0;
    for (const r of rows) if (!r.signed) vote += Math.sign(r.cents) * (MONEY_IN.test(r.text) ? -3 : 1);
    if (vote < 0) for (const r of rows) if (!r.signed) r.cents = -r.cents;
  }
  return { rows: rows.map(({ day, text: t, cents }) => ({ day, text: t, cents })), currency, sureOfDates: sure, order };
}

/** OFX 1 (no closing tags) and OFX 2 or QFX (XML). */
export function readOfx(text) {
  const tag = (block, name) => new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block)?.[1].trim() ?? '';
  const plain = (t) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
  const currency = currencyIn(tag(text, 'CURDEF'));
  const rows = [];
  for (const block of text.split(/<STMTTRN>/i).slice(1)) {
    const d = /^(\d{4})(\d{2})(\d{2})/.exec(tag(block, 'DTPOSTED'));
    const cents = parseAmount(tag(block, 'TRNAMT'), { currency: currency ?? 'USD' });
    const words = plain([tag(block, 'NAME'), tag(block, 'MEMO')].filter((t, i, a) => t && a.indexOf(t) === i).join(' '));
    if (d && isReal(+d[1], +d[2], +d[3]) && cents && words) rows.push({ day: toDay(+d[1], +d[2], +d[3]), text: words, cents: -cents });
  }
  if (!rows.length) throw new StatementError('empty');
  return { rows, currency, sureOfDates: true, order: 'mdy' };
}
export function readStatement(text, options) {
  const t = text.replace(/^\uFEFF/, '');
  if (!t.trim()) throw new StatementError('empty');
  if (/^%PDF/.test(t)) throw new StatementError('pdf');
  if (/^PK\u0003\u0004/.test(t) || /^\u00d0\u00cf/.test(t)) throw new StatementError('excel');
  if (/<STMTTRN>/i.test(t)) return readOfx(t);
  if (/<OFX>/i.test(t)) throw new StatementError('empty');
  if (t.includes('\u0000')) throw new StatementError('columns');
  return readCsv(t, options);
}
