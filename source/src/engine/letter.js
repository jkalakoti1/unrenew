/** A cancellation message that names what the company needs and asks for the confirmation worth keeping. */
export function letter({ name, date, account = '', sender = '', price, trial, charge }) {
  return `Subject: Cancel my ${name} ${trial ? 'free trial' : 'subscription'}

Hello,

Please cancel my ${name} ${trial ? 'free trial' : 'subscription'}${account ? ` (account: ${account})` : ''} and turn off automatic renewal. My request is dated ${date}, before the next charge of ${price} on ${charge}. Please do not charge me again.

Please confirm in writing that it is cancelled, and the date it ends.

Thank you${sender ? `,\n${sender}` : ''}`;
}
