import test from 'node:test';
import assert from 'node:assert/strict';
import { readStatement, StatementError } from '../src/engine/csv.js';
import { iso, parseIso, toDay } from '../src/engine/dates.js';
const latest = parseIso('2026-12-23');
const read = (t, o) => readStatement(t, { latest, ...o });
const flat = (r) => r.rows.map((x) => `${iso(x.day)} ${x.cents} ${x.text}`);

test('card export, purchases as minus', () => {
  const r = read('Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n12/03/2026,12/04/2026,NETFLIX.COM,Entertainment,Sale,-17.99,\n12/01/2026,12/01/2026,Payment Thank You-Mobile,,Payment,500.00,\n11/28/2026,11/29/2026,"TRADER JOE\'S #552, NY",Groceries,Sale,-64.20,\n');
  assert.deepEqual(flat(r), ["2026-12-03 1799 NETFLIX.COM", '2026-12-01 -50000 Payment Thank You-Mobile', "2026-11-28 6420 TRADER JOE'S #552, NY"]);
});
test('card export, purchases as plus', () => {
  const r = read('Date,Description,Amount\n12/03/2026,SPOTIFY USA,11.99\n12/05/2026,AUTOPAY PAYMENT - THANK YOU,-300.00\n12/09/2026,DELI,8.10');
  assert.deepEqual(r.rows.map((x) => x.cents), [1199, -30000, 810]);
});
test('a short file whose one payment outweighs nothing: signs still right', () => {
  const r = read('Date,Description,Amount\n12/03/2026,SPOTIFY USA,11.99\n12/05/2026,PAYMENT THANK YOU,-300.00');
  assert.deepEqual(r.rows.map((x) => x.cents), [1199, -30000]);
});
test('checking account with a summary above the header', () => {
  const r = read('Description,,Summary Amt.\nBeginning balance as of 11/01/2026,,"4,310.22"\nTotal credits,,"3,000.00"\n\nDate,Description,Amount,Running Bal.\n11/01/2026,Beginning balance as of 11/01/2026,,"4,310.22"\n11/03/2026,"HULU 877-8244858 CA","-18.99","4,291.23"\n11/15/2026,"ACME PAYROLL","3,000.00","7,291.23"\n');
  assert.deepEqual(r.rows.map((x) => x.cents), [1899, -300000]);
});
test('debit and credit columns', () => {
  const r = read('Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit\n2026-12-03,2026-12-04,1234,AUDIBLE,Books,14.95,\n2026-12-02,2026-12-02,1234,REFUND SHOE STORE,Shopping,,80.00\n');
  assert.deepEqual(r.rows.map((x) => x.cents), [1495, -8000]);
});
test('a type column decides the side', () => {
  const r = read('Account Number,Transaction Date,Transaction Amount,Transaction Type,Transaction Description,Balance\n99,12/03/26,22.99,Debit,Debit Card Purchase - ADOBE,100\n99,12/04/26,900.00,Credit,Deposit from EMPLOYER,1000');
  assert.deepEqual(r.rows.map((x) => x.cents), [2299, -90000]);
});
test('no header at all', () => {
  const r = read('"12/03/2026","-9.99","*","","RECURRING PAYMENT AUTHORIZED ON 12/02 APPLE.COM/BILL 866-712-7753 CA"\n"12/01/2026","-45.00","*","","PLANET FITNESS"\n"11/30/2026","2100.00","*","","PAYROLL"');
  assert.deepEqual(r.rows.map((x) => x.cents), [999, 4500, -210000]);
});
test('semicolons, decimal commas and day first', () => {
  const r = read('\uFEFFBuchungstag;Date;Description;Amount (EUR)\n;03.12.2026;Netflix;-13,99\n;28.11.2026;Miete;-1.250,00\n');
  assert.deepEqual(flat(r), ['2026-12-03 1399 Netflix', '2026-11-28 125000 Miete']);
  assert.equal(r.currency, 'EUR');
});
test('day first and month first are told apart by the whole file', () => {
  const uk = read('Date,Description,Amount\n05/11/2026,A,-1.00\n17/11/2026,B,-1.00\n02/12/2026,C,-1.00');
  assert.deepEqual(uk.rows.map((x) => iso(x.day)), ['2026-11-05', '2026-11-17', '2026-12-02']);
  const us = read('Date,Description,Amount\n11/05/2026,A,-1.00\n11/17/2026,B,-1.00\n12/02/2026,C,-1.00');
  assert.deepEqual(us.rows.map((x) => iso(x.day)), ['2026-11-05', '2026-11-17', '2026-12-02']);
  // every figure is 12 or less: the order that keeps the file in line wins
  const odd = read('Date,Description,Amount\n01/09/2026,A,-1.00\n05/10/2026,B,-1.00\n03/11/2026,C,-1.00\n02/12/2026,D,-1.00');
  assert.deepEqual(odd.rows.map((x) => iso(x.day)), ['2026-09-01', '2026-10-05', '2026-11-03', '2026-12-02']);
  assert.deepEqual(read('Date,Description,Amount\n03/04/2026,A,-1.00', { order: 'dmy' }).rows.map((x) => iso(x.day)), ['2026-04-03']);
});
test('dates in words, tabs, Windows line ends, quotes inside quotes', () => {
  const r = read('Posted Date\tPayee\tAmount\r\nDec 3, 2026\t"JOE ""THE"" GYM"\t-30.00\r\n05 Nov 2026\tX MART\t-3.00\r\n');
  assert.deepEqual(flat(r), ['2026-12-03 3000 JOE "THE" GYM', '2026-11-05 300 X MART']);
});
test('OFX and QFX', () => {
  const r = read('OFXHEADER:100\n<OFX><CURDEF>USD<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203120000[-5:EST]<TRNAMT>-17.99<FITID>1<NAME>NETFLIX &amp; CO</STMTTRN>\n<STMTTRN>\n<DTPOSTED>20261201\n<TRNAMT>500.00\n<NAME>PAYMENT\n<MEMO>THANKS\n</STMTTRN></OFX>');
  assert.deepEqual(flat(r), ['2026-12-03 1799 NETFLIX & CO', '2026-12-01 -50000 PAYMENT THANKS']);
});
test('what cannot be read says why', () => {
  const code = (t) => { try { read(t); return 'read'; } catch (e) { assert.ok(e instanceof StatementError, String(e)); return e.code; } };
  assert.equal(code(''), 'empty'); assert.equal(code('  \n'), 'empty'); assert.equal(code('%PDF-1.7 abc'), 'pdf');
  assert.equal(code('PK\u0003\u0004zzz'), 'excel'); assert.equal(code('hello,there,you\nhow,are,things'), 'columns');
  assert.equal(code('Date,Description,Amount\n'), 'empty'); assert.equal(code('<OFX></OFX>'), 'empty');
  assert.equal(code('Date,Description,Amount\nx,y,z\n'), 'empty');
});
test('noise never throws anything but a StatementError', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const bits = ['Date', 'Amount', 'Description', ',', ',', '\n', '\n', '"', '12/03/2026', '-9.99', ';', '\t', '(', '€', 'Netflix', '99/99/9999', '|', '\r'];
  for (let i = 0; i < 4000; i++) {
    const t = Array.from({ length: 3 + rnd() * 40 }, () => bits[Math.floor(rnd() * bits.length)]).join('');
    try { read(t); } catch (e) { assert.ok(e instanceof StatementError, `${JSON.stringify(t)} ${e.stack}`); }
  }
});

test('statements with headings in other languages, or in words nobody knows', () => {
  const latest = toDay(2026, 12, 23);
  const german = 'Buchungstag;Verwendungszweck;Betrag;Währung\n18.12.2026;SPOTIFY AB;-10,99;EUR\n18.11.2026;SPOTIFY AB;-10,99;EUR\n';
  const french = 'Date;Libellé;Montant\n18/12/2026;NETFLIX;-13,49\n18/11/2026;NETFLIX;-13,49\n';
  const unknown = 'Kuupäev;Selgitus;Summa;Valuuta\n18.12.2026;SPOTIFY AB;-10,99;EUR\n';
  for (const [text, cents, currency] of [[german, 1099, 'EUR'], [french, 1349, null], [unknown, 1099, 'EUR']]) {
    const s = readStatement(text, { latest });
    assert.equal(s.rows.length, text.trim().split('\n').length - 1);
    assert.equal(Math.abs(s.rows[0].cents), cents);
    assert.equal(s.rows.at(-1).day === toDay(2026, 12, 18) || s.rows[0].day === toDay(2026, 12, 18), true);
    assert.equal(s.currency, currency);
  }
});
