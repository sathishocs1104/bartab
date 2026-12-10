import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Sheet } from './ui.jsx';

export default function BarQrSheet({ bar, origin, onClose }) {
  const [destination, setDestination] = useState('bar');
  const canvas = useRef(null);
  const url = destination === 'staff' ? `${origin}/staff/login` : origin;
  const download = () => {
    if (!canvas.current) return;
    const link = document.createElement('a');
    link.href = canvas.current.toDataURL('image/png');
    link.download = `${bar.hostname}-${destination}-qr.png`;
    link.click();
  };
  return (
    <Sheet open onClose={onClose} title={`${bar.name} · QR Code`}
      footer={<button type="button" className="btn-primary" onClick={download}>Download QR Code</button>}>
      <div className="space-y-4 pb-3 text-center">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="QR destination">
          {[['bar', 'Bar URL'], ['staff', 'Staff Login']].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={destination === value}
              className={destination === value ? 'btn-primary !text-sm' : 'btn-ghost !text-sm'}
              onClick={() => setDestination(value)}>{label}</button>
          ))}
        </div>
        <p className="text-sm text-content/70">Scan with your phone camera to open {bar.name}{destination === 'staff' ? ' staff login' : ''}.</p>
        {!bar.enabled && <p className="text-sm text-amber-glow">This bar is disabled. Enable it before using this link.</p>}
        <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-2xl bg-white">
          <QRCodeCanvas ref={canvas} value={url} size={1024} level="M" marginSize={4}
            bgColor="#FFFFFF" fgColor="#000000" title={`${bar.name} ${destination === 'staff' ? 'staff login' : 'bar URL'} QR code`}
            style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
        <a href={url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm font-semibold text-accent underline underline-offset-4">{url}</a>
      </div>
    </Sheet>
  );
}
