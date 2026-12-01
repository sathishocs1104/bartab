import { createContext, useContext, useState, useCallback } from 'react';

// All UI strings live here (English / Tamil).
export const STRINGS = {
  en: {
    items: 'items', item: 'item', awaiting: 'awaiting you', table: 'Table',
    confirm: 'Confirm', dispute: 'Reject', confirmAll: 'Confirm all', requestBill: 'Request bill', viewBill: 'View bill',
    undo: 'Undo', confirming: 'Confirming…', disputing: 'Marking wrong…',
    pending: 'Check this', confirmed: 'Confirmed', disputed: 'Disputed', voidReq: 'Cancel?', voided: 'Cancelled',
    byWaiter: 'by', waitingTitle: 'Waiting for approval', waitingBody: 'The tab owner must let you in. Keep this screen open.',
    wantsJoin: 'wants to join', approve: 'Let in',
    scanTitle: 'Scan your order QR', scanBody: 'Your waiter will show a QR for your order. Scan it with your camera to see and confirm your items.',
    opening: 'Opening your tab…', badCode: 'This QR code is not valid.',
    orders: 'Orders', current: 'New', past: 'Delivered', noCurrent: 'No orders awaiting verification.', noPast: 'No delivered orders yet.', onlyOwner: 'Only the tab owner can request the bill.', waitOwner: 'Waiting for the owner to confirm',
    voidTitle: 'Waiter wants to cancel this', approveVoid: 'Yes, cancel it', keepItem: 'No, keep it',
    billTitle: 'Your bill', total: 'Total', perPerson: 'Each pays', people: 'people', payUpi: 'Pay by UPI', scanPay: 'Scan with any UPI app',
    mustConfirm: 'Confirm or reject these first', resolving: 'The manager is resolving these', billSoon: 'After paying, tap "I\'ve paid" or ask your waiter to close the tab.',
    closedTitle: 'Tab closed', closedBody: 'Thank you! Scan the QR again to start a new tab.',
    offline: 'Offline — reconnecting…', noItems: 'No items yet. Your waiter will add them here.', back: 'Back to tab',
    billNotYet: 'The bill has not been requested yet.', members: 'At the table', owner: 'Owner', you: 'You',
    seat: 'Seat', closeTab: "I've paid — close tab", closeAsk: 'Close this tab? Seats become free for the next guests.', billWaiter: 'Your waiter has been notified', billWaiterBody: 'Please wait. The waiter will come to collect the payment and close your tab.',
    codeBtn: 'Show code', codeReady: 'Review complete. Show the round code to your waiter.', close: 'Close', sponsorPays: 'One person pays the whole bill', joinTitle: 'Someone wants to join your tab', allow: 'Allow', deny: 'Deny', joinEnded: 'Join request closed', joinEndedBody: 'Your request was denied or is no longer active. Ask the owner before scanning again.', notNow: 'Not now', joinWarn: 'Allow only if you know this person. They can confirm or reject items, but cannot request the bill.',
    v_welcome: 'Welcome. Your tab is open. Nothing is billed until you confirm.',
    v_batch: '{by} added {n} items, {amount} rupees. Please check and confirm.',
    v_batchBig: '{by} added {n} items, {amount} rupees. Warning: large quantity. Please check carefully.',
    v_joined: 'Careful! {by} joined your tab. If you do not know this person, tap report a problem.',
    v_joinReq: '{by} wants to join your tab. Allow only if you know them.',
    v_void: 'The waiter asks to cancel {name}. Please check.',
    v_bill: '{by} requested the bill. Please check your bill.',
    v_closed: 'Your tab has been closed. If you did not pay, please tell the manager.',
    voiceOn: 'Voice alerts on', voiceOff: 'Voice alerts off',
    activity: 'Activity on your tab', report: 'Report a problem', reportAsk: 'Tell the manager what is wrong (optional)', reportSend: 'Send to manager', reportDone: 'The manager has been notified.', dismiss: 'Dismiss',
    a_JOIN_REQ: '{by} asked to join', a_JOINED: '{by} joined the tab', a_CONFIRMED: '{by} confirmed {n} item(s)', a_REJECTED: '{by} rejected {name}', a_VOID_ASK: 'Waiter {by} asks to cancel {name}', a_VERIFIED: 'Waiter {by} verified a batch', a_BILL: '{by} requested the bill', a_BATCH: 'Waiter {by} sent {n} item(s)',
    trustLine: 'Nothing is billed until YOU confirm. The waiter cannot change items after you confirm.', checkQty: 'Check quantity', yesChecked: 'Yes, I checked — confirm all', invite: 'Invite friends', inviteBody: 'Friends at your table scan this to request access. Allow them on your screen. Valid for 10 minutes.', reviewTitle: 'Confirm these items?', reviewNew: 'NEW', yesConfirm: 'Yes, confirm all', waitingFor: 'Waiting for', toApprove: 'to let you in', bookedFor: 'Booked for', receipt: 'Receipt', subtotal: 'Total', confirmAllHint: 'Check every item, reject any that is wrong, then confirm.', round: 'Round', roundTotal: 'Round total', verifyBeforeBill: 'Show each round’s code to your waiter for verification before requesting the bill.', confirmedTime: 'Confirmed at', otherItems: 'Other items', showWaiter: 'Show this to your waiter', reviewBeforeScan: 'Confirm or reject the items below before your waiter scans this round.', showWaiterBody: 'Review complete. Your waiter can scan this round now.', verified: 'Waiter verified', reasonNote: 'Reason', paid: 'Confirmed total', staffLogin: 'Staff login', error: 'Something went wrong',
  },
  ta: {
    items: 'பொருட்கள்', item: 'பொருள்', awaiting: 'உங்கள் உறுதிக்காக', table: 'மேசை',
    confirm: 'உறுதி', dispute: 'நிராகரி', confirmAll: 'அனைத்தையும் உறுதிசெய்', requestBill: 'பில் கேள்', viewBill: 'பில் பார்',
    undo: 'மீளமை', confirming: 'உறுதிசெய்கிறது…', disputing: 'தவறு என குறிக்கிறது…',
    pending: 'சரிபார்', confirmed: 'உறுதி', disputed: 'மறுக்கப்பட்டது', voidReq: 'ரத்து செய்யவா?', voided: 'ரத்து',
    byWaiter: 'பணியாளர்', waitingTitle: 'அனுமதிக்காக காத்திருக்கிறது', waitingBody: 'மேசை உரிமையாளர் அனுமதிக்க வேண்டும். இந்த திரையை மூட வேண்டாம்.',
    wantsJoin: 'சேர விரும்புகிறார்', approve: 'அனுமதி',
    scanTitle: 'ஆர்டர் QR-ஐ ஸ்கேன் செய்யுங்கள்', scanBody: 'பணியாளர் காட்டும் QR-ஐ கேமராவில் ஸ்கேன் செய்து உங்கள் ஆர்டரை பாருங்கள், உறுதிசெய்யுங்கள்.',
    opening: 'உங்கள் கணக்கு திறக்கிறது…', badCode: 'இந்த QR செல்லாது.',
    orders: 'ஆர்டர்கள்', current: 'புதியவை', past: 'வழங்கப்பட்டவை', noCurrent: 'சரிபார்க்க வேண்டிய ஆர்டர்கள் இல்லை.', noPast: 'வழங்கப்பட்ட ஆர்டர்கள் இன்னும் இல்லை.', onlyOwner: 'உரிமையாளர் மட்டுமே பில் கேட்கலாம்.', waitOwner: 'உரிமையாளரின் உறுதிக்காக காத்திருக்கிறது',
    voidTitle: 'பணியாளர் இதை ரத்து செய்ய கேட்கிறார்', approveVoid: 'ஆம், ரத்து செய்', keepItem: 'இல்லை, இருக்கட்டும்',
    billTitle: 'உங்கள் பில்', total: 'மொத்தம்', perPerson: 'ஒருவருக்கு', people: 'பேர்', payUpi: 'UPI மூலம் செலுத்துங்கள்', scanPay: 'ஏதேனும் UPI செயலியில் ஸ்கேன் செய்யுங்கள்',
    mustConfirm: 'முதலில் இவற்றை உறுதிசெய்யுங்கள் அல்லது மறுக்கவும்', resolving: 'மேலாளர் இதை தீர்க்கிறார்', billSoon: 'பணம் செலுத்திய பின் "செலுத்திவிட்டேன்" அழுத்துங்கள் அல்லது பணியாளரிடம் சொல்லுங்கள்.',
    closedTitle: 'கணக்கு முடிந்தது', closedBody: 'நன்றி! புதிய கணக்கிற்கு QR-ஐ மீண்டும் ஸ்கேன் செய்யுங்கள்.',
    offline: 'இணைப்பு இல்லை — மீண்டும் இணைக்கிறது…', noItems: 'இன்னும் எதுவும் இல்லை. பணியாளர் இங்கே சேர்ப்பார்.', back: 'கணக்குக்கு திரும்பு',
    billNotYet: 'பில் இன்னும் கேட்கப்படவில்லை.', members: 'மேசையில்', owner: 'உரிமையாளர்', you: 'நீங்கள்',
    seat: 'இருக்கை', closeTab: 'பணம் செலுத்திவிட்டேன் — கணக்கை மூடு', closeAsk: 'இந்த கணக்கை மூடவா? இருக்கைகள் காலியாகும்.', billWaiter: 'உங்கள் பணியாளருக்கு தெரிவிக்கப்பட்டது', billWaiterBody: 'சற்று காத்திருங்கள். பணியாளர் வந்து பணம் பெற்று கணக்கை முடிப்பார்.',
    codeBtn: 'குறியீட்டை காட்டு', codeReady: 'சரிபார்ப்பு முடிந்தது. சுற்றின் குறியீட்டை பணியாளரிடம் காட்டுங்கள்.', close: 'மூடு', sponsorPays: 'ஒருவரே முழு பில்லையும் செலுத்துவார்', joinTitle: 'ஒருவர் உங்கள் கணக்கில் சேர விரும்புகிறார்', allow: 'அனுமதி', deny: 'மறு', joinEnded: 'சேரும் கோரிக்கை முடிக்கப்பட்டது', joinEndedBody: 'உங்கள் கோரிக்கை மறுக்கப்பட்டது அல்லது முடிவடைந்தது. மீண்டும் ஸ்கேன் செய்யும் முன் உரிமையாளரிடம் கேளுங்கள்.', notNow: 'இப்போது இல்லை', joinWarn: 'தெரிந்தவர் என்றால் மட்டும் அனுமதியுங்கள். அவர் பொருட்களை உறுதி அல்லது நிராகரிக்கலாம்; பில் கேட்க முடியாது.',
    v_welcome: 'வணக்கம். உங்கள் கணக்கு திறக்கப்பட்டது. நீங்கள் உறுதிசெய்யும் வரை எதுவும் பில்லில் சேராது.',
    v_batch: '{by} {n} பொருட்களை சேர்த்தார், {amount} ரூபாய். தயவு செய்து சரிபார்த்து உறுதிசெய்யுங்கள்.',
    v_batchBig: '{by} {n} பொருட்களை சேர்த்தார், {amount} ரூபாய். எச்சரிக்கை: அதிக எண்ணிக்கை. கவனமாக பாருங்கள்.',
    v_joined: 'கவனம்! {by} உங்கள் கணக்கில் சேர்ந்தார். இவரை தெரியவில்லை என்றால் பிரச்சனையை தெரிவியுங்கள்.',
    v_joinReq: '{by} உங்கள் கணக்கில் சேர கேட்கிறார். தெரிந்தவர் என்றால் மட்டும் அனுமதியுங்கள்.',
    v_void: 'பணியாளர் {name} ரத்து செய்ய கேட்கிறார். சரிபாருங்கள்.',
    v_bill: '{by} பில் கேட்டார். உங்கள் பில்லை சரிபாருங்கள்.',
    v_closed: 'உங்கள் கணக்கு மூடப்பட்டது. நீங்கள் பணம் செலுத்தவில்லை என்றால் மேலாளரிடம் சொல்லுங்கள்.',
    voiceOn: 'குரல் எச்சரிக்கை இயக்கம்', voiceOff: 'குரல் எச்சரிக்கை நிறுத்தம்',
    activity: 'உங்கள் கணக்கில் நடந்தவை', report: 'பிரச்சனையை தெரிவி', reportAsk: 'என்ன தவறு என்று மேலாளரிடம் சொல்லுங்கள் (விருப்பம்)', reportSend: 'மேலாளருக்கு அனுப்பு', reportDone: 'மேலாளருக்கு தெரிவிக்கப்பட்டது.', dismiss: 'மூடு',
    a_JOIN_REQ: '{by} சேர கேட்கிறார்', a_JOINED: '{by} கணக்கில் சேர்ந்தார்', a_CONFIRMED: '{by} {n} பொருள் உறுதிசெய்தார்', a_REJECTED: '{by} {name} நிராகரித்தார்', a_VOID_ASK: 'பணியாளர் {by} {name} ரத்து செய்ய கேட்கிறார்', a_VERIFIED: 'பணியாளர் {by} சரிபார்த்தார்', a_BILL: '{by} பில் கேட்டார்', a_BATCH: 'பணியாளர் {by} {n} பொருள் அனுப்பினார்',
    trustLine: 'நீங்கள் உறுதிசெய்யும் வரை எதுவும் பில்லில் சேராது. உறுதிசெய்த பின் பணியாளர் மாற்ற முடியாது.', checkQty: 'எண்ணிக்கையை பாருங்கள்', yesChecked: 'ஆம், பார்த்துவிட்டேன் — அனைத்தையும் உறுதிசெய்', invite: 'நண்பர்களை அழை', inviteBody: 'உங்கள் மேசையில் உள்ளவர்கள் இதை ஸ்கேன் செய்து சேரக் கோரலாம். உங்கள் திரையில் அனுமதியுங்கள். 10 நிமிடம் செல்லும்.', reviewTitle: 'இந்த பொருட்களை உறுதிசெய்யவா?', reviewNew: 'புதிது', yesConfirm: 'ஆம், அனைத்தையும் உறுதிசெய்', waitingFor: 'காத்திருக்கிறது:', toApprove: 'உங்களை அனுமதிக்க', bookedFor: 'முன்பதிவு', receipt: 'ரசீது', subtotal: 'மொத்தம்', confirmAllHint: 'ஒவ்வொரு பொருளையும் பார்த்து, தவறானதை நிராகரித்து, உறுதிசெய்யுங்கள்.', round: 'சுற்று', roundTotal: 'சுற்று மொத்தம்', verifyBeforeBill: 'பில் கேட்கும் முன் ஒவ்வொரு சுற்றின் குறியீட்டையும் பணியாளரிடம் காட்டி சரிபார்க்கவும்.', confirmedTime: 'உறுதிசெய்த நேரம்', otherItems: 'மற்ற பொருட்கள்', showWaiter: 'இதை பணியாளரிடம் காட்டுங்கள்', reviewBeforeScan: 'பணியாளர் இந்த சுற்றை ஸ்கேன் செய்யும் முன் கீழுள்ள பொருட்களை உறுதிசெய்யவும் அல்லது நிராகரிக்கவும்.', showWaiterBody: 'சரிபார்ப்பு முடிந்தது. பணியாளர் இப்போது இந்த சுற்றை ஸ்கேன் செய்யலாம்.', verified: 'பணியாளர் சரிபார்த்தார்', reasonNote: 'காரணம்', paid: 'உறுதியான மொத்தம்', staffLogin: 'பணியாளர் உள்நுழைவு', error: 'ஏதோ தவறு நடந்தது',
  },
};

const Ctx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('bt_lang') || 'en');
  const setLang = useCallback((l) => { localStorage.setItem('bt_lang', l); setLangState(l); }, []);
  const t = useCallback((k, vars) => {
    let str = STRINGS[lang][k] ?? STRINGS.en[k] ?? k;
    if (vars) for (const [name, v] of Object.entries(vars)) str = str.replaceAll(`{${name}}`, v);
    return str;
  }, [lang]);
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx);
