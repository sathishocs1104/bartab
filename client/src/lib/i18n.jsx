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
    onlyOwner: 'Only the tab owner confirms items and asks for the bill.', waitOwner: 'Waiting for the owner to confirm',
    voidTitle: 'Waiter wants to cancel this', approveVoid: 'Yes, cancel it', keepItem: 'No, keep it',
    billTitle: 'Your bill', total: 'Total', perPerson: 'Each pays', people: 'people', payUpi: 'Pay by UPI', scanPay: 'Scan with any UPI app',
    mustConfirm: 'Confirm or dispute these first', resolving: 'The manager is resolving these', billSoon: 'After paying, tap "I\'ve paid" or ask your waiter to close the tab.',
    closedTitle: 'Tab closed', closedBody: 'Thank you! Scan the QR again to start a new tab.',
    offline: 'Offline — reconnecting…', noItems: 'No items yet. Your waiter will add them here.', back: 'Back to tab',
    billNotYet: 'The bill has not been requested yet.', members: 'At the table', owner: 'Owner', you: 'You',
    seat: 'Seat', closeTab: "I've paid — close tab", closeAsk: 'Close this tab? Seats become free for the next guests.', trustLine: 'Nothing is billed until YOU confirm. The waiter cannot change items after you confirm.', checkQty: 'Check quantity', yesChecked: 'Yes, I checked — confirm all', invite: 'Invite friends', inviteBody: 'Friends at your table scan this to join your tab right away. Valid for 10 minutes.', reviewTitle: 'Confirm these items?', reviewNew: 'NEW', yesConfirm: 'Yes, confirm all', waitingFor: 'Waiting for', toApprove: 'to let you in', bookedFor: 'Booked for', receipt: 'Receipt', subtotal: 'Total', confirmAllHint: 'Check every item, reject any that is wrong, then confirm.', round: 'Round', showWaiter: 'Show this to your waiter', showWaiterBody: 'All items confirmed. The waiter scans this to verify your order.', verified: 'Waiter verified', reasonNote: 'Reason', paid: 'Confirmed total', staffLogin: 'Staff login', error: 'Something went wrong',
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
    onlyOwner: 'உரிமையாளர் மட்டுமே பொருட்களை உறுதிசெய்து பில் கேட்கலாம்.', waitOwner: 'உரிமையாளரின் உறுதிக்காக காத்திருக்கிறது',
    voidTitle: 'பணியாளர் இதை ரத்து செய்ய கேட்கிறார்', approveVoid: 'ஆம், ரத்து செய்', keepItem: 'இல்லை, இருக்கட்டும்',
    billTitle: 'உங்கள் பில்', total: 'மொத்தம்', perPerson: 'ஒருவருக்கு', people: 'பேர்', payUpi: 'UPI மூலம் செலுத்துங்கள்', scanPay: 'ஏதேனும் UPI செயலியில் ஸ்கேன் செய்யுங்கள்',
    mustConfirm: 'முதலில் இவற்றை உறுதிசெய்யுங்கள் அல்லது மறுக்கவும்', resolving: 'மேலாளர் இதை தீர்க்கிறார்', billSoon: 'பணம் செலுத்திய பின் "செலுத்திவிட்டேன்" அழுத்துங்கள் அல்லது பணியாளரிடம் சொல்லுங்கள்.',
    closedTitle: 'கணக்கு முடிந்தது', closedBody: 'நன்றி! புதிய கணக்கிற்கு QR-ஐ மீண்டும் ஸ்கேன் செய்யுங்கள்.',
    offline: 'இணைப்பு இல்லை — மீண்டும் இணைக்கிறது…', noItems: 'இன்னும் எதுவும் இல்லை. பணியாளர் இங்கே சேர்ப்பார்.', back: 'கணக்குக்கு திரும்பு',
    billNotYet: 'பில் இன்னும் கேட்கப்படவில்லை.', members: 'மேசையில்', owner: 'உரிமையாளர்', you: 'நீங்கள்',
    seat: 'இருக்கை', closeTab: 'பணம் செலுத்திவிட்டேன் — கணக்கை மூடு', closeAsk: 'இந்த கணக்கை மூடவா? இருக்கைகள் காலியாகும்.', trustLine: 'நீங்கள் உறுதிசெய்யும் வரை எதுவும் பில்லில் சேராது. உறுதிசெய்த பின் பணியாளர் மாற்ற முடியாது.', checkQty: 'எண்ணிக்கையை பாருங்கள்', yesChecked: 'ஆம், பார்த்துவிட்டேன் — அனைத்தையும் உறுதிசெய்', invite: 'நண்பர்களை அழை', inviteBody: 'உங்கள் மேசையில் உள்ளவர்கள் இதை ஸ்கேன் செய்தால் உடனே சேரலாம். 10 நிமிடம் செல்லும்.', reviewTitle: 'இந்த பொருட்களை உறுதிசெய்யவா?', reviewNew: 'புதிது', yesConfirm: 'ஆம், அனைத்தையும் உறுதிசெய்', waitingFor: 'காத்திருக்கிறது:', toApprove: 'உங்களை அனுமதிக்க', bookedFor: 'முன்பதிவு', receipt: 'ரசீது', subtotal: 'மொத்தம்', confirmAllHint: 'ஒவ்வொரு பொருளையும் பார்த்து, தவறானதை நிராகரித்து, உறுதிசெய்யுங்கள்.', round: 'சுற்று', showWaiter: 'இதை பணியாளரிடம் காட்டுங்கள்', showWaiterBody: 'அனைத்தும் உறுதி. பணியாளர் இதை ஸ்கேன் செய்து சரிபார்ப்பார்.', verified: 'பணியாளர் சரிபார்த்தார்', reasonNote: 'காரணம்', paid: 'உறுதியான மொத்தம்', staffLogin: 'பணியாளர் உள்நுழைவு', error: 'ஏதோ தவறு நடந்தது',
  },
};

const Ctx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('bt_lang') || 'en');
  const setLang = useCallback((l) => { localStorage.setItem('bt_lang', l); setLangState(l); }, []);
  const t = useCallback((k) => STRINGS[lang][k] ?? STRINGS.en[k] ?? k, [lang]);
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx);
