from pathlib import Path
import base64, re

root = Path(__file__).parent
pages = []

def tablet(name, caption='Samsung Tab portrait · 800 × 1280 app viewport'):
    return f'<figure class="tablet"><div class="tablet-shell"><span class="camera-dot"></span><img src="assets/v7-smartsip/{name}.png" alt="{name.replace("-"," ")} — SmartSip app screen"></div><figcaption>{caption}</figcaption></figure>'

def phone(name, caption='Customer mobile browser · 390 × 844', bar='smartsip.bar'):
    return f'<figure class="phone"><div class="phone-shell"><div class="safari"><span>◉</span> {bar} <span>↻</span></div><img src="assets/v7-smartsip/{name}.png" alt="{name.replace("-"," ")} — SmartSip screen"><div class="home"><i></i></div></div><figcaption>{caption}</figcaption></figure>'

def staff_phone(name, caption='Waiter iPhone · 390 × 844'):
    return phone(name, caption, 'SmartSip · staff app')

def notes(rows):
    return '<div class="notes">' + ''.join(
        f'<article><span class="num">{i+1:02}</span><div><h3>{h}</h3><p>{p}</p></div></article>'
        for i, (h, p) in enumerate(rows)
    ) + '</div>'

def page(kicker, title, lead, body, cls=''):
    n = len(pages) + 1
    is_dark = 'cover' in cls or 'closing-page' in cls
    logo_src = 'assets/smartsip-logo-dark.png' if is_dark else 'assets/smartsip-logo-light.png'
    pages.append(
        f'<section class="page {cls}"><header>'
        f'<div class="brand-lockup"><img class="smart-logo" src="{logo_src}" alt="SmartSip"><small>HOSPITALITY OS</small></div>'
        f'<img class="corp-logo" src="assets/logo.svg" alt="O Clock Software"></header>'
        f'<div class="eyebrow">{kicker}</div><h1>{title}</h1><p class="lead">{lead}</p>{body}'
        f'<footer class="footer"><span>O CLOCK SOFTWARE · SMARTSIP HOSPITALITY OS</span><span>{n:02}</span></footer></section>'
    )

def step(kicker, title, lead, img, rows, banner, staff_role='Waiter', cls='theme-purple'):
    page(kicker, title, lead, f'<div class="wide-layout"><div class="device-pair">{tablet(img)}{staff_phone(img+"-mobile", f"{staff_role} iPhone · 390 × 844")}</div><div class="right-col">{notes(rows)}<div class="banner">{banner}</div></div></div>', cls)

# PAGE 1: OPENING SCENE (Dark Navy #101B35 + Gold #FFB523)
page(
    'SMARTSIP HOSPITALITY OS',
    'Run Your Bar Smarter.<br><em>Every Order. Every Table.</em>',
    'Manage orders, billing and guest experiences in real time with one powerful platform.',
    f'<div class="cover-devices">{tablet("menu","WAITER · Tab portrait · 800 × 1280")}{staff_phone("menu-mobile","WAITER · iPhone · 390 × 844")}{phone("customer","GUEST · Mobile browser · 390 × 844")}<div class="cover-side"><div class="cover-note">Latest SmartSip app screens · 277 active menu items · Offers &amp; sample bills.<br>Waiter Tab + iPhone · Guest mobile browser.</div><div class="cover-tags"><span>Seat</span><b>→</b><span>Order</span><b>→</b><span>Review</span><b>→</b><span>Scan</span><b>→</b><span>Pay</span></div></div></div>',
    'cover'
)

# PAGE 2: TABLE MANAGEMENT (White + Lavender)
step(
    '01 / TABLE MANAGEMENT · SEAT THE GUESTS',
    'Start with the right table and seats.',
    'The waiter opens Tables, picks available seats with one tap or Auto-pick, and records the guest details.',
    'seating',
    [
        ('Choose the seats', 'Tap the seats the party will use or tap Auto-pick. Selected seats stay together under one booking.'),
        ('Identify the customer', 'Enter an optional name and the required 10-digit mobile number. Add guest count for a clearer bill split.'),
        ('Seat a larger group', 'Use Add another table to span one booking across multiple tables without splitting the tab.')
    ],
    '<b>Next:</b> Tap Start order to open the menu. The customer does not need to log in or install an app.',
    'Waiter',
    'theme-lavender'
)

# PAGE 3: WAITER ORDERING — MENU (White + Purple)
page(
    '02 / WAITER ORDERING · BAR & FOOD MENU',
    'Pick the item. Pick the serving.',
    'One unified order across Bar (179 items · 17 categories), Food (100 items · 10 categories), Soft Drinks &amp; Tobacco.',
    f'<div class="wide-layout"><div class="device-pair">{tablet("menu","Bar menu · Tab portrait · 800 × 1280")}{staff_phone("food-mobile","Food menu · Waiter iPhone · 390 × 844")}</div><div class="right-col">{notes([("Browse Bar &amp; Food together","Switch between Bar (15 Local &amp; 2 Imported categories) and 10 Food categories without leaving the guest’s draft."),("Check serving size &amp; price","Each serving has its own price — Antiquity 30 ml (₹249) and 750 ml (₹4,980) are separate choices."),("Build the draft fast","Use + / − to adjust quantities and add waiter notes. Only available stocked items can be added.")])}<div class="banner"><b>SmartSip Menu (277 active items):</b> Bar &amp; Food prices are snapshotted when added so old orders stay consistent.</div></div></div>',
    'theme-purple'
)

# PAGE 4: WAITER ORDERING — DRAFT (White + Purple)
step(
    '03 / WAITER ORDERING · REVIEW THE DRAFT',
    'Check the order before sending.',
    'Review the selected servings and quantities with the guest before sending the round.',
    'order',
    [
        ('Read back the items', 'Confirm the name, serving size and quantity. Correct the draft before you send it.'),
        ('Understand the subtotal', 'The draft amount is the item subtotal. Applicable offers, GST, VAT and any discount are shown on the final bill.'),
        ('Send for customer review', 'Tap Confirm with Customer. The first order displays the QR that opens the guest’s tab.')
    ],
    '<b>One shared example:</b> Antiquity ₹249 + Jameson ₹349 + Green Salad ₹289 + Peri Peri Fruits ₹329 = <b>₹1,216 subtotal.</b>',
    'Waiter',
    'theme-purple'
)

# PAGE 5: GUEST QR ORDERING — FIRST SCAN (Light Blue + White)
step(
    '04 / GUEST QR ORDERING · OPEN THE TAB',
    'Show the first-order QR.',
    'The customer uses their phone camera to open the order in the browser — zero app download required.',
    'first-qr',
    [
        ('Waiter shows the QR', 'Keep the tablet steady and the QR visible. Check the guest name before sharing it.'),
        ('Customer scans once', 'The first customer opens the link and becomes the tab host. No app download or account is needed.'),
        ('Later rounds arrive live', 'After the first scan, subsequent rounds appear on the same customer tab for review.')
    ],
    '<b>Two different scans:</b> This QR opens the customer tab. Later, the waiter scans the customer’s round-verification QR.',
    'Waiter',
    'theme-blue'
)

# PAGE 6: GUEST QR ORDERING — REVIEW & CONFIRM (Light Blue + White)
page(
    '05 / GUEST QR ORDERING · REVIEW & CONFIRM',
    'Make every item easy to check.',
    'The customer checks what was ordered before it becomes part of the confirmed bill.',
    f'<div class="phone-layout"><div class="two-phones">{phone("customer","A · Review the live order")}{phone("review","B · Check the confirmation summary")}</div>{notes([("Check the order","Read each item, quantity and price. Confirm correct items or reject an incorrect item."),("Subtotal means items only","The confirmation summary says Subtotal and explains that discount, GST and VAT are handled in the final bill."),("Confirm with confidence","Confirm all opens the review sheet. The customer checks the list and taps Yes, confirm all.")])}</div><div class="banner"><b>Clear amounts:</b> The header shows the confirmed item subtotal and item count. Pending items remain separate.</div>',
    'theme-blue'
)

# PAGE 7: GUEST QR ORDERING — VERIFY THE ROUND (Light Blue + White)
page(
    '06 / WAITER + GUEST · VERIFY THE ROUND',
    'Customer shows. Waiter scans.',
    'Once every item in a round is confirmed or rejected, verification completes in seconds.',
    f'<div class="scan-layout"><div class="scan-devices">{tablet("scanner","WAITER · Samsung Tab portrait · 800 × 1280")}{phone("customer-code","GUEST · Round-specific QR and code")}</div>{notes([("Camera opens directly","The waiter’s scanner opens for a newly ready round, with table, seats and customer name."),("Match the round","Scan the QR on the customer’s phone. Each round has its own verification code."),("Keep moving","After verification, continue the order. If the camera is unavailable, enter the 6-digit code.")])}</div>',
    'theme-blue'
)

# PAGE 8: GROUPS & REPEAT ORDERS (Light Blue + White)
page(
    '07 / GROUPS & REPEAT ORDERS',
    'Keep friends on the same tab.',
    'The host controls who joins. Every new round follows the same review and verification flow.',
    f'<div class="friends-layout">{phone("friends","HOST · Invite friends from the existing tab")}<div><div class="journey"><div><small>FRIENDS</small><h2>Scan → Request → Approve</h2><p>The host shows an invite QR. Friends scan to request access; the host approves them on the phone. The invite expires after 10 minutes.</p></div><div><small>NEXT ROUND</small><h2>Order → Review → Verify</h2><p>The waiter adds the next round and sends it. Items appear on the customer’s existing tab. The customer reviews them, then shows the new round code.</p></div><div><small>READY TO FINISH</small><h2>Verify all rounds → Request bill</h2><p>The customer host or waiter requests the bill. New items can no longer be added after bill generation.</p></div></div><div class="banner"><b>Shared tab, clear responsibility:</b> Approved friends can review items. The host manages joining and requests the bill.</div></div></div>',
    'theme-blue'
)

# PAGE 9: BILLING — CUSTOMER BILL (White + Emerald Green)
page(
    '08 / BILLING · THE FINAL BILL',
    'Subtotal and final total are different.',
    'The customer sees a clear final amount, including configured GST, VAT, and any discount.',
    f'<div class="phone-layout"><div class="two-phones">{phone("bill","A · Final total includes applicable GST / VAT")}{phone("bill-detail","B · Scroll down for the bill breakdown")}</div><div class="bill-explain"><span class="pill">THE SAME FOUR-ITEM ORDER</span><h2>₹1,216 → ₹1,343</h2><table><tr><td>Item subtotal</td><td>₹1,216.00</td></tr><tr><td>Discount · 5%</td><td>− ₹60.80</td></tr><tr><td>CGST · 9% on food after discount</td><td>₹52.84</td></tr><tr><td>SGST · 9% on food after discount</td><td>₹52.84</td></tr><tr><td>VAT · 14.5% on bar after discount</td><td>₹82.37</td></tr><tr><td>Round off</td><td>− ₹0.25</td></tr><tr class="sum"><td>Final amount</td><td>₹1,343</td></tr></table><p class="small">Example rates from billing settings. Charges depend on the item type and the settings saved for this bill.</p><div class="banner">The waiter collects payment. The customer does not close the tab from this screen.</div></div></div>',
    'theme-green'
)

# PAGE 10: BILLING — COLLECT & CLOSE (White + Emerald Green)
step(
    '09 / BILLING · COLLECT & CLOSE',
    'Take payment against the final bill.',
    'The waiter sees the same bill amount, records Cash, UPI or Card, and prints thermal receipts.',
    'payment',
    [
        ('Review the charges', 'Check subtotal, discount, GST, VAT and round-off before collecting payment.'),
        ('Apply a valid discount', 'Pick 5%, 10%, 15% or enter 1–100%. The server recalculates the bill cleanly.'),
        ('Record the payment', 'Choose Cash, UPI or Card after confirming receipt of payment. Close the tab and print the bill.')
    ],
    '<b>UPI &amp; Thermal Print ready:</b> Confirm UPI receipt in the bank app before closing. Closing releases the seats immediately.',
    'Waiter',
    'theme-green'
)

# PAGE 11: ANALYTICS & OFFERS — SALES, HAPPY HOURS & CONTROL (White + Purple)
page(
    '10 / ANALYTICS & OFFERS · SALES, HAPPY HOURS & CONTROL',
    'Live insights. Automated offers.',
    'Track collections, open tabs, and audit logs in real time while scheduling % or BOGO Happy Hour offers.',
    f'<div class="wide-layout"><div class="device-pair">{tablet("dashboard","Owner dashboard · Tab portrait · 800 × 1280")}{staff_phone("offers-mobile","Scheduled offers · Manager iPhone · 390 × 844")}</div><div class="right-col">{notes([("Live collections &amp; sales","Filter by period or waiter to review collected sales, paid bills, and average bill size."),("Automated % &amp; BOGO offers","Schedule Happy Hours by category or item in IST with zero manual waiter math."),("Complete audit &amp; control","Track open tabs, stock status, session history, and export tax-ready Excel reports.")])}<div class="banner"><b>Complete control:</b> Seat → Select → Send → Customer review → Waiter scan → Bill → Payment → Manager review.</div></div></div>',
    'theme-purple'
)

# PAGE 12: CLOSING SCENE (Dark Navy #101B35 + Gold #FFB523)
page(
    'BOOK A LIVE DEMO',
    'Smarter Service.<br><em>Better Business.</em>',
    'One Platform for Your Entire Bar &amp; Restaurant.',
    '<div class="closing-wrap">'
    '<img class="closing-smart-logo" src="assets/smartsip-logo-dark.png" alt="SmartSip">'
    '<div class="closing-cta">Book a Free Demo</div>'
    '<div class="closing-pills"><span>Zero Guest App</span><span>QR Round Verification</span><span>Automated Offers</span><span>GST &amp; VAT Ready</span></div>'
    '<div class="closing-contact"><img src="assets/logo.svg" alt="O Clock Software"><span>O Clock Software · Cloud Bar &amp; Dining OS · Launch in 24 Hours</span></div>'
    '</div>',
    'closing-page'
)

css = '''@font-face{font-family:Inter;src:url(assets/inter.woff2)}
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap');
:root{--purple:#6536E8;--navy:#101B35;--amber:#FFB523;--lavender:#F7F5FF;--white:#FFFFFF;--green:#16A34A;--blue:#0284C7;--body:#475569;--font:'Plus Jakarta Sans','Manrope',Inter,Arial,sans-serif}
*{box-sizing:border-box}
body{margin:0;background:#101B35;color:var(--navy);font-family:var(--font)}
@page{size:A4 landscape;margin:0}
.page{width:1122.52px;height:793.7px;padding:28px 38px 38px;background:#FFFFFF;position:relative;overflow:hidden;break-after:page}
.page:last-child{break-after:auto}

/* Themes matching Video Brochure */
.theme-lavender{background:linear-gradient(135deg,#FFFFFF 0%,#F7F5FF 100%)}
.theme-purple{background:linear-gradient(135deg,#F7F5FF 0%,#FFFFFF 55%,#F7F5FF 100%)}
.theme-blue{background:linear-gradient(135deg,#EFF6FF 0%,#FFFFFF 55%,#E0F2FE 100%)}
.theme-green{background:linear-gradient(135deg,#FFFFFF 0%,#F0FDF4 100%)}

.theme-lavender .eyebrow,.theme-purple .eyebrow{color:var(--purple)}
.theme-lavender .num,.theme-purple .num{background:var(--purple);color:#fff}
.theme-lavender .notes article,.theme-purple .notes article{border-color:#DDD6FE}
.theme-lavender .banner,.theme-purple .banner{background:#101B35;border-left:4px solid var(--purple);color:#F8FAFC}
.theme-lavender .banner b,.theme-purple .banner b{color:#C4B5FD}

.theme-blue .eyebrow,.theme-blue .journey small{color:var(--blue)}
.theme-blue .num{background:var(--blue);color:#fff}
.theme-blue .notes article,.theme-blue .journey>div{border-color:#BAE6FD}
.theme-blue .journey>div{border-left:3px solid var(--blue)}
.theme-blue .banner{background:#101B35;border-left:4px solid var(--blue);color:#F8FAFC}
.theme-blue .banner b{color:#7DD3FC}

.theme-green .eyebrow{color:var(--green)}
.theme-green .num{background:var(--green);color:#fff}
.theme-green .notes article{border-color:#BBF7D0}
.theme-green .pill{background:#DCFCE7;color:#166534;border-color:#86EFAC}
.theme-green .bill-explain{border-color:#BBF7D0;border-top:3px solid var(--green)}
.theme-green .banner{background:#101B35;border-left:4px solid var(--green);color:#F8FAFC}
.theme-green .banner b{color:#86EFAC}

header{display:flex;justify-content:space-between;align-items:center;height:38px;border-bottom:1px solid rgba(16,27,53,.10);padding-bottom:12px;margin-bottom:18px}
.brand-lockup{display:flex;align-items:center;gap:12px}
.smart-logo{height:28px;width:auto;display:block}
.brand-lockup small{font-size:9px;font-weight:700;letter-spacing:2.4px;color:#64748B;padding-left:12px;border-left:1px solid rgba(16,27,53,.15)}
.corp-logo{width:185px;height:29px;object-fit:contain}
.eyebrow{font-size:10px;font-weight:800;letter-spacing:2.2px;color:var(--purple);margin-bottom:7px}
h1{font-size:32px;line-height:1.15;letter-spacing:-1.2px;margin:0;font-weight:800;color:var(--navy)}
h2{font-size:22px;letter-spacing:-.7px;line-height:1.25;margin:8px 0;color:var(--navy);font-weight:800}
h3{font-size:15px;line-height:1.35;margin:0 0 4px;font-weight:800;color:var(--navy)}
.lead{font-size:14px;line-height:1.55;color:var(--body);margin:8px 0 16px;max-width:940px}
p{margin:0}figure{margin:0}img{display:block;max-width:100%}

/* Realistic clean device mockups */
.tablet{width:285px;flex:none}
.tablet-shell{background:#141B2D;padding:14px 10px;border-radius:22px;position:relative;box-shadow:0 16px 34px rgba(16,27,53,.18);border:1px solid rgba(16,27,53,.18)}
.tablet-shell img{width:100%;border-radius:10px}
.camera-dot{position:absolute;width:4px;height:4px;border-radius:50%;background:#64748B;left:50%;top:5px;transform:translateX(-50%)}
figcaption{font-size:9px;line-height:1.4;color:#64748B;text-align:center;margin-top:7px;font-weight:600}
.phone{width:205px;flex:none}
.phone-shell{background:#141B2D;border:1px solid rgba(16,27,53,.18);border-radius:30px;padding:7px;box-shadow:0 14px 30px rgba(16,27,53,.18);overflow:hidden}
.phone-shell img{width:100%;border-radius:0}
.safari{height:22px;display:flex;justify-content:space-around;align-items:center;background:#F1F5F9;border-radius:22px 22px 0 0;font-size:8px;color:#475569;font-weight:700}
.home{height:14px;background:#F1F5F9;border-radius:0 0 24px 24px;display:grid;place-items:center}
.home i{height:3px;width:60px;background:#94A3B8;border-radius:5px}

.wide-layout{display:grid;grid-template-columns:458px 1fr;gap:30px;align-items:center;margin-top:8px}
.device-pair{display:flex;gap:18px;align-items:flex-end}
.device-pair .tablet{width:265px}.device-pair .phone{width:175px}
.right-col{display:flex;flex-direction:column;gap:16px}
.notes{display:flex;flex-direction:column;gap:13px;padding-top:2px}
.notes article{display:flex;gap:12px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:13px 16px;box-shadow:0 4px 14px rgba(16,27,53,.04)}
.num{font-size:11px;font-weight:800;width:28px;height:28px;border-radius:8px;display:grid;place-items:center;flex:none}
.notes h3{font-size:15px}.notes p{font-size:12.5px;line-height:1.55;color:var(--body)}
.banner{padding:13px 18px;font-size:12.5px;line-height:1.6;border-radius:0 10px 10px 0;box-shadow:0 6px 18px rgba(16,27,53,.12)}
footer{position:absolute;left:38px;right:38px;bottom:18px;border-top:1px solid rgba(16,27,53,.10);padding-top:10px;display:flex;justify-content:space-between;font-size:8px;letter-spacing:1.4px;color:#64748B;font-weight:700}

.phone-layout{display:grid;grid-template-columns:490px 1fr;gap:38px;margin-top:10px}
.two-phones{display:flex;gap:28px;justify-content:center}
.phone-layout .notes{padding-top:12px;gap:18px}
.phone-layout .notes h3{font-size:16.5px}.phone-layout .notes p{font-size:13px}
.phone-layout+.banner{margin-top:14px}
.scan-layout{display:grid;grid-template-columns:520px 1fr;gap:34px;align-items:center;margin-top:10px}
.scan-devices{display:flex;gap:26px;align-items:center}
.scan-devices .tablet{width:280px}.scan-devices .phone{width:200px}
.friends-layout{display:grid;grid-template-columns:265px 1fr;gap:30px;margin-top:10px}
.friends-layout .phone{margin-left:20px}
.journey{display:grid;gap:12px}
.journey>div{background:#FFFFFF;border:1px solid #BAE6FD;border-radius:0 10px 10px 0;padding:12px 15px}
.journey small{font-size:9px;letter-spacing:1.8px;font-weight:800}
.journey p{font-size:12.5px;line-height:1.55;color:var(--body)}
.friends-layout .banner{margin-top:14px}
.pill{display:inline-block;padding:5px 10px;font-size:9px;font-weight:800;letter-spacing:1px;border-radius:6px;border:1px solid}
.bill-explain{padding:16px 20px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;box-shadow:0 6px 20px rgba(16,27,53,.05)}
.bill-explain table{width:100%;border-collapse:collapse;margin:10px 0;font-size:12px}
.bill-explain td{padding:7px 0;border-bottom:1px solid #E2E8F0;color:var(--body)}
.bill-explain td:last-child{text-align:right;font-weight:700;white-space:nowrap;color:var(--navy)}
.bill-explain .sum td{font-size:19px;color:var(--navy);border:0;padding-top:10px;font-weight:800}
.small{font-size:10px;line-height:1.55;color:#64748B}

/* Dark Navy + Gold Opening Cover */
.cover{background-color:#101B35;background-image:linear-gradient(110deg,rgba(16,27,53,.90) 0%,rgba(16,27,53,.72) 55%,rgba(16,27,53,.58) 100%),url(assets/v7/bg-cover.jpg);background-size:cover;background-position:center;color:#FFFFFF}
.cover header,.closing-page header{border-color:rgba(255,255,255,.16)}
.cover .corp-logo,.closing-page .corp-logo{filter:brightness(0) invert(1)}
.cover .brand-lockup small,.closing-page .brand-lockup small{color:#CBD5E1;border-left-color:rgba(255,255,255,.24)}
.cover .eyebrow,.closing-page .eyebrow{color:var(--amber)}
.cover h1,.closing-page h1{font-size:38px;letter-spacing:-1.4px;color:#FFFFFF}
.cover h1 em,.closing-page h1 em{font-style:normal;color:var(--amber)}
.cover .lead,.closing-page .lead{color:#CBD5E1;width:740px;font-size:14.5px}
.cover-devices{display:grid;grid-template-columns:245px 170px 170px 1fr;gap:22px;align-items:end;margin-top:14px}
.cover-devices .phone{width:170px}.cover-devices .tablet{width:245px}
.cover figcaption{color:#FDE68A;font-size:8.5px}
.cover-side{display:flex;flex-direction:column;gap:16px;align-self:center}
.cover-tags{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:10.5px}
.cover-tags span{border:1px solid rgba(255,181,35,.55);background:rgba(16,27,53,.75);border-radius:30px;padding:6px 12px;color:#FEF3C7;font-weight:700}
.cover-tags b{color:var(--amber)}
.cover-note{font-size:11.5px;line-height:1.65;color:#E2E8F0;border-left:3px solid var(--amber);padding:11px 14px;background:rgba(16,27,53,.65);border-radius:0 10px 10px 0}
.cover footer,.closing-page footer{color:#CBD5E1;border-color:rgba(255,255,255,.16)}

/* Dark Navy + Gold Closing Page */
.closing-page{background:radial-gradient(ellipse 110% 90% at 50% 45%,#172549 0%,#101B35 65%,#0A1124 100%);color:#FFFFFF;text-align:center}
.closing-page .eyebrow{margin-top:26px}
.closing-page h1{font-size:46px;margin-top:6px}
.closing-page .lead{margin:12px auto 0;font-size:17px}
.closing-wrap{display:flex;flex-direction:column;align-items:center;gap:24px;margin-top:30px}
.closing-smart-logo{height:64px;width:auto}
.closing-cta{padding:14px 36px;border-radius:999px;background:var(--amber);color:var(--navy);font-size:16px;font-weight:800}
.closing-pills{display:flex;gap:12px}
.closing-pills span{padding:8px 18px;border-radius:999px;border:1px solid rgba(255,181,35,.45);background:rgba(16,27,53,.7);font-size:11px;font-weight:700;color:#FEF3C7}
.closing-contact{margin-top:14px;padding-top:18px;border-top:1px solid rgba(255,255,255,.16);display:flex;align-items:center;gap:18px;font-size:13px;font-weight:600;color:#E2E8F0}
.closing-contact img{height:28px;width:auto;filter:brightness(0) invert(1)}

@media screen{.page{margin:20px auto;box-shadow:0 10px 36px rgba(0,0,0,.45)}}
@media print{body{background:white}.page{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}}'''

html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SmartSip Hospitality OS — Client Brochure</title><style>' + css + '</style></head><body>' + ''.join(pages) + '</body></html>'
(root / 'brochure-v7-smartsip.html').write_text(html)

def embed(m):
    rel = m.group(1)
    p = root / rel
    if not p.exists():
        return m.group(0)
    mime = {'.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'}.get(p.suffix, 'application/octet-stream')
    return 'src="data:' + mime + ';base64,' + base64.b64encode(p.read_bytes()).decode() + '"'

standalone = re.sub(r'src="(assets/[^"]+)"', embed, html)
standalone = standalone.replace('url(assets/v7/bg-cover.jpg)', 'url(data:image/jpeg;base64,' + base64.b64encode((root / 'assets' / 'v7' / 'bg-cover.jpg').read_bytes()).decode() + ')')
standalone = standalone.replace('url(assets/inter.woff2)', 'url(data:font/woff2;base64,' + base64.b64encode((root / 'assets' / 'inter.woff2').read_bytes()).decode() + ')')
(root / 'SmartSip-Brochure-v7-Standalone.html').write_text(standalone)
print(f'Built {len(pages)} pages')
