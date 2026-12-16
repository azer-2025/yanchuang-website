import qrcode from 'qrcode-generator'
export function QR({ value }: { value: string }) {
  const qr = qrcode(0, 'M')
  qr.addData(value)
  qr.make()
  return <img src={qr.createDataURL(6, 24)} style={{ maxWidth: '100%' }} alt="二维码" />
}
