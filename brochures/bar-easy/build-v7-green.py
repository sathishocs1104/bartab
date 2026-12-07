from pathlib import Path
import base64, re

root = Path(__file__).parent
pages = []

def tablet(name, caption='Samsung Tab portrait · 800 × 1280 app viewport'):
    return f'<figure class="tablet"><div class="tablet-shell"><span class="camera-dot"></span><img src="assets/v7/{name}.png" alt="{name.replace("-"," ")} — current Unwind app screen"></div><figcaption>{caption}</figcaption></figure>'

def phone(name, caption='Customer mobile browser · 390 × 844', bar='Unwind · browser'):
    return f'<figure class="phone"><div class="phone-shell"><div class="safari"><span>◉</span> {bar} <span>↻</span></div><img src="assets/v7/{name}.png" alt="{name.replace("-"," ")} — current screen"><div class="home"><i></i></div></div><figcaption>{caption}</figcaption></figure>'

def staff_phone(name, caption='Waiter iPhone · 390 × 844'):
    return phone(name, caption, 'Unwind · staff app')

def notes(rows):
    return '<div class="notes">' + ''.join(
        f'<article><span class="num">{i+1:02}</span><div><h3>{h}</h3><p>{p}</p></div></article>'
        for i, (h, p) in enumerate(rows)
    ) + '</div>'

def page(kicker, title, lead, body, cls=''):
    n = len(pages) + 1
    pages.append(
        f'<section class="page {cls}"><header><div class="brand">Bar<span>Easy.</span><small>FOR UNWIND</small></div><img src="assets/logo.svg" alt="O Clock Software"></header>'
        f'<div class="eyebrow">{kicker}</div><h1>{title}</h1><p class="lead">{lead}</p>{body}'
        f'<footer class="footer"><span>O CLOCK SOFTWARE · UNWIND EXPERIENCE GUIDE</span><span>V7 · {n:02}</span></footer></section>'
    )

def step(kicker, title, lead, img, rows, banner, staff_role='Waiter'):
    page(kicker, title, lead, f'<div class="wide-layout"><div class="device-pair">{tablet(img)}{staff_phone(img+"-mobile", f"{staff_role} iPhone · 390 × 844")}</div><div class="right-col">{notes(rows)}<div class="banner">{banner}</div></div></div>')

page(
    'FROM THE FIRST POUR TO THE FINAL BILL',
    'Every round.<br><em>Clearly accounted for.</em>',
    'Connect your waiters, guests and managers in one browser-based bar experience.',
    f'<div class="cover-devices">{tablet("menu","WAITER · Tab portrait · 800 × 1280")}{staff_phone("menu-mobile","WAITER · iPhone · 390 × 844")}{phone("customer","CUSTOMER · Mobile browser · 390 × 844")}<div class="cover-side"><div class="cover-note">Latest app screens · 277 active menu items · Offers &amp; sample bills<br>Waiter Tab + iPhone · Customer mobile browser.</div><div class="cover-tags"><span>Seat</span><b>→</b><span>Order</span><b>→</b><span>Review</span><b>→</b><span>Scan</span><b>→</b><span>Pay</span></div></div></div>',
    'cover'
)

step(
    '01 / WAITER · SEAT THE GUESTS',
    'Start with the right table and seats.',
    'The waiter opens Tables, picks available seats with one tap or Auto-pick, and records the guest details.',
    'seating',
    [
        ('Choose the seats', 'Tap the seats the party will use or tap Auto-pick. Selected seats stay together under one booking.'),
        ('Identify the customer', 'Enter an optional name and the required 10-digit mobile number. Add guest count for a clearer bill split.'),
        ('Seat a larger group', 'Use Add another table to span one booking across multiple tables without splitting the tab.')
    ],
    '<b>Next:</b> Tap Start order to open the menu. The customer does not need to log in or install an app.'
)

page(
    '02 / WAITER · BAR & FOOD MENU',
    'Pick the item. Pick the serving.',
    'One unified order across Bar (179 items · 17 categories), Food (100 items · 10 categories), Soft Drinks &amp; Tobacco.',
    f'<div class="wide-layout"><div class="device-pair">{tablet("menu","Bar menu · Tab portrait · 800 × 1280")}{staff_phone("food-mobile","Food menu · Waiter iPhone · 390 × 844")}</div><div class="right-col">{notes([("Browse Bar &amp; Food together","Switch between Bar (15 Local &amp; 2 Imported categories) and 10 Food categories without leaving the guest’s draft."),("Check serving size &amp; price","Each serving has its own price — Antiquity 30 ml (₹249) and 750 ml (₹4,980) are separate choices."),("Build the draft fast","Use + / − to adjust quantities and add waiter notes. Only available stocked items can be added.")])}<div class="banner"><b>Latest Unwind Menu (277 active items):</b> Bar &amp; Food prices are snapshotted when added so old orders stay consistent.</div></div></div>'
)

step(
    '03 / WAITER · REVIEW THE DRAFT',
    'Check the order before sending.',
    'Review the selected servings and quantities with the guest. This is still the draft.',
    'order',
    [
        ('Read back the items', 'Confirm the name, serving size and quantity. Correct the draft before you send it.'),
        ('Understand the subtotal', 'The draft amount is the item subtotal. Applicable offers, GST, VAT and any discount are shown on the final bill.'),
        ('Send for customer review', 'Tap Confirm with Customer. The first order displays the QR that opens the guest’s tab.')
    ],
    '<b>One shared example:</b> Antiquity ₹249 + Jameson ₹349 + Green Salad ₹289 + Peri Peri Fruits ₹329 = <b>₹1,216 subtotal.</b>'
)

step(
    '04 / FIRST SCAN · CUSTOMER OPENS THE TAB',
    'Show the first-order QR.',
    'The customer uses their phone camera to open the order in the browser.',
    'first-qr',
    [
        ('Waiter shows the QR', 'Keep the tablet steady and the QR visible. Check the guest name before sharing it.'),
        ('Customer scans once', 'The first customer opens the link and becomes the tab host. No app download or customer account is needed.'),
        ('Later rounds arrive live', 'After the first scan, subsequent rounds appear on the same customer tab for review.')
    ],
    '<b>Two different scans:</b> This QR opens the customer tab. Later, the waiter scans the customer’s round-verification QR.'
)

page(
    '05 / CUSTOMER · REVIEW & CONFIRM',
    'Make every item easy to check.',
    'The customer checks what was ordered before it becomes part of the confirmed bill.',
    f'<div class="phone-layout"><div class="two-phones">{phone("customer","A · Review the live order")}{phone("review","B · Check the confirmation summary")}</div>{notes([("Check the order","Read each item, quantity and price. Confirm correct items or reject an incorrect item."),("Subtotal means items only","The confirmation summary says Subtotal and explains that discount, GST and VAT are handled in the final bill."),("Confirm with confidence","Confirm all opens the review sheet. The customer checks the list and taps Yes, confirm all.")])}</div><div class="banner"><b>Clear amounts:</b> The header shows the confirmed item subtotal and item count. Pending items remain separate.</div>'
)

page(
    '06 / WAITER + CUSTOMER · VERIFY THE ROUND',
    'Customer shows. Waiter scans.',
    'Once every item in a round is confirmed or rejected, verification can begin.',
    f'<div class="scan-layout"><div class="scan-devices">{tablet("scanner","WAITER · Samsung Tab portrait · 800 × 1280")}{phone("customer-code","CUSTOMER · Round-specific QR and code")}</div>{notes([("Camera opens directly","The waiter’s scanner opens for a newly ready round, with table, seats and customer name."),("Match the round","Scan the QR on the customer’s phone. Each round has its own verification code."),("Keep moving","After verification, continue the order. If the camera is unavailable, enter the 6-digit code.")])}</div>'
)

page(
    '07 / GROUPS & REPEAT ORDERS',
    'Keep friends on the same tab.',
    'The host controls who joins. Every new round follows the same review and verification flow.',
    f'<div class="friends-layout">{phone("friends","HOST · Invite friends from the existing tab")}<div><div class="journey"><div><small>FRIENDS</small><h2>Scan → Request → Approve</h2><p>The host shows an invite QR. Friends scan to request access; the host approves them on the phone. The invite expires after 10 minutes.</p></div><div><small>NEXT ROUND</small><h2>Order → Review → Verify</h2><p>The waiter adds the next round and sends it. Items appear on the customer’s existing tab. The customer reviews them, then shows the new round code.</p></div><div><small>READY TO FINISH</small><h2>Verify all rounds → Request bill</h2><p>The customer host or waiter requests the bill. New items can no longer be added after bill generation.</p></div></div><div class="banner"><b>Shared tab, clear responsibility:</b> Approved friends can review items. The host manages joining and requests the bill.</div></div></div>'
)

page(
    '08 / CUSTOMER · THE FINAL BILL',
    'Subtotal and final total are different.',
    'The customer sees a clear final amount, including the configured charges and any discount.',
    f'<div class="phone-layout"><div class="two-phones">{phone("bill","A · Final total includes applicable GST / VAT")}{phone("bill-detail","B · Scroll down for the bill breakdown")}</div><div class="bill-explain"><span class="pill">THE SAME FOUR-ITEM ORDER</span><h2>₹1,216 → ₹1,343</h2><table><tr><td>Item subtotal</td><td>₹1,216.00</td></tr><tr><td>Discount · 5%</td><td>− ₹60.80</td></tr><tr><td>CGST · 9% on food after discount</td><td>₹52.84</td></tr><tr><td>SGST · 9% on food after discount</td><td>₹52.84</td></tr><tr><td>VAT · 14.5% on bar after discount</td><td>₹82.37</td></tr><tr><td>Round off</td><td>− ₹0.25</td></tr><tr class="sum"><td>Final amount</td><td>₹1,343</td></tr></table><p class="small">Example rates from billing settings. Charges depend on the item type and the settings saved for this bill.</p><div class="banner">The waiter collects payment. The customer does not close the tab from this screen.</div></div></div>'
)

step(
    '09 / WAITER · COLLECT & CLOSE',
    'Take payment against the final bill.',
    'The waiter sees the same bill amount and records the payment method.',
    'payment',
    [
        ('Review the charges', 'Check subtotal, discount, GST, VAT and round-off before collecting payment.'),
        ('Apply a valid discount', 'Pick 5%, 10%, 15% or enter 1–100%. The server recalculates the bill. Use Remove discount to clear it.'),
        ('Record the payment', 'Choose Cash, UPI or Card after confirming receipt of payment. Close the tab and offer a printed bill.')
    ],
    '<b>UPI is not auto-confirmed:</b> If using the displayed QR, check the payment in the bank app before recording it. Closing releases the seats.'
)

step(
    '10 / MANAGER · OFFERS & HAPPY HOURS',
    'Schedule automatic discounts & BOGO.',
    'Managers create percentage or Buy 1 Get 1 offers by category or item, scheduled in India time.',
    'offers',
    [
        ('Percentage or BOGO', 'Run 20% off Cocktails for Happy Hours or Buy 1 Get 1 free on Shooters — applied automatically when ordered.'),
        ('Target categories or items', 'Apply an offer to entire menu categories or pick specific items and serving sizes.'),
        ('Schedule by date & hours', 'Set start/end dates, active weekdays and time windows. Pause or reuse ended offers anytime.')
    ],
    '<b>Zero manual math for waiters:</b> Active offers apply automatically during their scheduled window and show clearly on the bill.',
    'Manager'
)

step(
    '11 / MANAGER · SALES & CONTROL',
    'See the service, not just the sale.',
    'Managers can review collections and live work, then open the relevant records.',
    'dashboard',
    [
        ('Understand collections', 'Filter the reporting period and waiter. Review collected sales, paid bills and average bill.'),
        ('Keep service moving', 'Track open tabs, pending work and unavailable items. Manage waiters, tables, offers and menu stock.'),
        ('Review the record', 'Open session history, print bills and inspect audit entries. Saved bill prices remain unchanged.')
    ],
    '<b>A complete demonstration:</b> Seat → Select → Send → Customer review → Waiter scan → Bill → Payment → Manager review.',
    'Manager'
)

css = '''@font-face{font-family:Inter;src:url(assets/inter.woff2)}@font-face{font-family:Sora;src:url(assets/sora.woff2)}*{box-sizing:border-box}body{margin:0;background:#0d2116;color:#0f2419;font-family:Inter,Arial,sans-serif} @page{size:A4 landscape;margin:0}.page{width:1122.52px;height:793.7px;padding:28px 38px 38px;background-color:#eef9f1;background-image:radial-gradient(circle at 92% 8%,rgba(74,222,128,.22) 0%,transparent 40%),radial-gradient(circle at 8% 92%,rgba(16,185,129,.12) 0%,transparent 44%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cpath d='M0 60 L60 0 L120 60 L60 120 Z' fill='none' stroke='%2316a34a' stroke-width='0.5' stroke-opacity='0.12'/%3E%3C/svg%3E");position:relative;overflow:hidden;break-after:page}.page:last-child{break-after:auto}header{display:flex;justify-content:space-between;align-items:center;height:35px;border-bottom:1px solid #c6e8d1;padding-bottom:12px;margin-bottom:20px}header img{width:200px;height:31px;object-fit:contain}.brand{font-family:Sora;font-size:21px;font-weight:800;letter-spacing:-1px;color:#0b2e1b}.brand span{color:#16a34a}.brand small{font:9px Inter;letter-spacing:2px;margin-left:15px;color:#3d6b50}.eyebrow{font-size:10px;font-weight:800;letter-spacing:2.2px;color:#15803d;margin-bottom:8px}h1{font-family:Sora;font-size:32px;line-height:1.18;letter-spacing:-1.4px;margin:0;font-weight:750;color:#0b2e1b}h2{font-family:Sora;font-size:23px;letter-spacing:-.8px;line-height:1.25;margin:10px 0;color:#0b2e1b}h3{font-size:15px;line-height:1.4;margin:0 0 5px;font-weight:800;color:#0e3821}.lead{font-size:14px;line-height:1.6;color:#2f5940;margin:9px 0 18px;max-width:970px}p{margin:0}figure{margin:0}img{display:block;max-width:100%}.tablet{width:285px;flex:none}.tablet-shell{background:linear-gradient(145deg,#162b1f,#0a1710);padding:16px 10px;border-radius:22px;position:relative;box-shadow:0 16px 34px rgba(10,36,20,.20),0 0 0 1px rgba(52,211,153,.35);border:1px solid #2b543c}.tablet-shell img{width:100%;border-radius:10px}.camera-dot{position:absolute;width:4px;height:4px;border-radius:50%;background:#4e7c61;left:50%;top:6px;transform:translateX(-50%)}figcaption{font-size:9px;line-height:1.5;color:#3d6b50;text-align:center;margin-top:8px}.phone{width:205px;flex:none}.phone-shell{background:linear-gradient(145deg,#162b1f,#0a1710);border:1px solid #356348;border-radius:31px;padding:7px;box-shadow:0 14px 30px rgba(10,36,20,.18),0 0 0 1px rgba(52,211,153,.32);overflow:hidden}.phone-shell img{width:100%;border-radius:0}.safari{height:24px;display:flex;justify-content:space-around;align-items:center;background:#e8f6ec;border-radius:23px 23px 0 0;font-size:8px;color:#2d5a3f}.home{height:15px;background:#e8f6ec;border-radius:0 0 25px 25px;display:grid;place-items:center}.home i{height:3px;width:65px;background:#2d5a3f;border-radius:5px}.wide-layout{display:grid;grid-template-columns:458px 1fr;gap:30px;align-items:center;margin-top:10px}.device-pair{display:flex;gap:18px;align-items:flex-end}.device-pair .tablet{width:265px}.device-pair .phone{width:175px}.right-col{display:flex;flex-direction:column;gap:16px}.notes{display:flex;flex-direction:column;gap:14px;padding-top:2px}.notes article{display:flex;gap:12px;background:rgba(255,255,255,.94);border:1px solid #cde9d6;border-radius:12px;padding:13px 16px;box-shadow:0 4px 14px rgba(16,80,40,.06)}.num{font-size:11px;font-weight:800;width:28px;height:28px;background:linear-gradient(135deg,#22c55e,#15803d);color:#ffffff;border-radius:8px;display:grid;place-items:center;flex:none;box-shadow:0 2px 6px rgba(21,128,61,.25)}.notes h3{font-size:15px}.notes p{font-size:12.5px;line-height:1.6;color:#2f5940}.banner{background:linear-gradient(95deg,#dcfce7 0%,#bbf7d0 100%);border-left:4px solid #16a34a;padding:13px 18px;font-size:12.5px;line-height:1.65;margin-top:0;border-radius:0 10px 10px 0;color:#0b3b22;box-shadow:0 4px 14px rgba(16,80,40,.08)}.banner b{color:#15803d}footer{position:absolute;left:38px;right:38px;bottom:18px;border-top:1px solid #c6e8d1;padding-top:10px;display:flex;justify-content:space-between;font-size:8px;letter-spacing:1.2px;color:#3d6b50}.phone-layout{display:grid;grid-template-columns:490px 1fr;gap:38px;margin-top:13px}.two-phones{display:flex;gap:28px;justify-content:center}.phone-layout .notes{padding-top:14px;gap:20px}.phone-layout .notes h3{font-size:17px}.phone-layout .notes p{font-size:13px}.phone-layout+.banner{margin-top:14px}.scan-layout{display:grid;grid-template-columns:520px 1fr;gap:34px;align-items:center;margin-top:10px}.scan-devices{display:flex;gap:26px;align-items:center}.scan-devices .tablet{width:280px}.scan-devices .phone{width:200px}.three-notes{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:16px}.three-notes>div{background:rgba(255,255,255,.94);border:1px solid #cde9d6;border-radius:10px;padding:12px 14px;box-shadow:0 4px 12px rgba(16,80,40,.05)}.three-notes b{font-size:13px;color:#0b2e1b}.three-notes p{font-size:11px;line-height:1.6;color:#2f5940;margin-top:6px}.friends-layout{display:grid;grid-template-columns:265px 1fr;gap:30px;margin-top:12px}.friends-layout .phone{margin-left:20px}.journey{display:grid;gap:12px}.journey>div{background:rgba(255,255,255,.92);border:1px solid #cde9d6;border-left:3px solid #16a34a;border-radius:0 10px 10px 0;padding:12px 15px}.journey small{font-size:9px;letter-spacing:1.8px;font-weight:800;color:#15803d}.journey p{font-size:13px;line-height:1.6;color:#2f5940}.friends-layout .banner{margin-top:14px}.pill{display:inline-block;background:#dcfce7;color:#166534;border:1px solid #86efac;padding:6px 10px;font-size:9px;font-weight:800;letter-spacing:1px;border-radius:6px}.bill-explain{padding:16px 20px;background:rgba(255,255,255,.95);border:1px solid #cde9d6;border-top:3px solid #16a34a;border-radius:12px;box-shadow:0 6px 20px rgba(16,80,40,.07)}.bill-explain table{width:100%;border-collapse:collapse;margin:12px 0;font-size:12px}.bill-explain td{padding:7px 0;border-bottom:1px solid #d8efe0}.bill-explain td:last-child{text-align:right;font-weight:700;white-space:nowrap}.bill-explain .sum td{font-size:19px;color:#0b2e1b;border:0;padding-top:12px;font-weight:800}.small{font-size:10px;line-height:1.6;color:#3d6b50}.cover{background-color:#dcfce7;background-image:radial-gradient(circle at 86% 18%,rgba(16,185,129,.22) 0%,transparent 36%),radial-gradient(circle at 14% 82%,rgba(52,211,153,.24) 0%,transparent 42%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1122 794'%3E%3Cdefs%3E%3ClinearGradient id='g1' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23ecfdf5' stop-opacity='0.92'/%3E%3Cstop offset='55%25' stop-color='%23d1fae5' stop-opacity='0.82'/%3E%3Cstop offset='100%25' stop-color='%23a7f3d0' stop-opacity='0.78'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='1122' height='794' fill='url(%23g1)'/%3E%3Cpath d='M720 0 C820 210 950 280 1122 250 L1122 0 Z' fill='%2310b981' fill-opacity='0.12'/%3E%3Cpath d='M0 540 C260 470 430 620 680 794 L0 794 Z' fill='%2322c55e' fill-opacity='0.10'/%3E%3Ccircle cx='960' cy='160' r='190' fill='none' stroke='%2316a34a' stroke-width='1.2' stroke-opacity='0.18'/%3E%3Ccircle cx='960' cy='160' r='130' fill='none' stroke='%2316a34a' stroke-width='1' stroke-opacity='0.14'/%3E%3C/svg%3E"),url(assets/v7/bg-cover.jpg);background-size:cover;background-position:center;color:#064e3b}.cover header{border-color:rgba(22,163,74,.28)}.cover .brand{color:#064e3b}.cover .brand span,.cover .eyebrow{color:#15803d}.cover .brand small{color:#166534}.cover h1{font-size:38px;letter-spacing:-1.7px;color:#064e3b}.cover h1 em{font-style:normal;color:#16a34a}.cover .lead{color:#14532d;width:740px;font-size:14px}.cover-devices{display:grid;grid-template-columns:245px 170px 170px 1fr;gap:22px;align-items:end;margin-top:16px}.cover-devices .phone{width:170px}.cover-devices .tablet{width:245px}.cover figcaption{color:#166534;font-size:8.5px;font-weight:600}.cover-side{display:flex;flex-direction:column;gap:18px;align-self:center}.cover-tags{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:10.5px}.cover-tags span{border:1px solid #4ade80;background:rgba(255,255,255,.85);border-radius:30px;padding:6px 12px;color:#065f46;font-weight:700}.cover-tags b{color:#16a34a}.cover-note{font-size:11.5px;line-height:1.7;color:#064e3b;border-left:3px solid #16a34a;padding:11px 14px;background:rgba(255,255,255,.82);border-radius:0 10px 10px 0}.cover footer{color:#166534;border-color:rgba(22,163,74,.28)}@media screen{.page{margin:20px auto;box-shadow:0 10px 36px rgba(0,0,0,.35)}}@media print{body{background:white}.page{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}}'''

html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Bar Easy for Unwind — Light Green Brochure V7</title><style>' + css + '</style></head><body>' + ''.join(pages) + '</body></html>'
(root / 'brochure-v7-green.html').write_text(html)

def embed(m):
    rel = m.group(1)
    p = root / rel
    if not p.exists():
        return m.group(0)
    mime = {'.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'}.get(p.suffix, 'application/octet-stream')
    return 'src="data:' + mime + ';base64,' + base64.b64encode(p.read_bytes()).decode() + '"'

standalone = re.sub(r'src="(assets/[^"]+)"', embed, html)
standalone = standalone.replace('url(assets/v7/bg-cover.jpg)', 'url(data:image/jpeg;base64,' + base64.b64encode((root / 'assets' / 'v7' / 'bg-cover.jpg').read_bytes()).decode() + ')')
for font in ['inter', 'sora']:
    standalone = standalone.replace('url(assets/' + font + '.woff2)', 'url(data:font/woff2;base64,' + base64.b64encode((root / 'assets' / f'{font}.woff2').read_bytes()).decode() + ')')
(root / 'Bar-Easy-Brochure-v7-Green-Standalone.html').write_text(standalone)
print(f'Built {len(pages)} light-green pages')
