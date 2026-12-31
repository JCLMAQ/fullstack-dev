import * as nodemailer from 'nodemailer';

// No lookup of the usual SMTP credentials or fallback to an external relay.
export function preproductionSmtp() {
  if (process.env['RISK_MGT_STAGE'] !== 'preproduction') return undefined;
  const port = Number(process.env['PREPROD_SMTP_PORT']);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error('PREPROD_SMTP_PORT invalide');
  return nodemailer.createTransport({
    host: '127.0.0.1',
    port,
    secure: false,
    ignoreTLS: true,
    connectionTimeout: 5000,
    socketTimeout: 10000,
  });
}
