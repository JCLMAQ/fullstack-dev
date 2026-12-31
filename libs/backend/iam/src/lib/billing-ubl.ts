import type { FiscalDocument } from '@db/prisma';
import { businessDate, type Party, type Snapshot } from './billing-documents';

function xml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
function decimal(n: number) {
  return Math.floor(n / 100) + '.' + String(n % 100).padStart(2, '0');
}
function party(tag: string, p: Party) {
  return `<cac:${tag}><cac:Party>
 <cbc:EndpointID schemeID="${xml(p.scheme)}">${xml(p.endpoint)}</cbc:EndpointID>
 <cac:PostalAddress><cbc:StreetName>${xml(p.street)}</cbc:StreetName><cbc:CityName>${xml(p.city)}</cbc:CityName><cbc:PostalZone>${xml(p.postal)}</cbc:PostalZone><cac:Country><cbc:IdentificationCode>${xml(p.country)}</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
 <cac:PartyTaxScheme><cbc:CompanyID>${xml(p.vat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>
 <cac:PartyLegalEntity><cbc:RegistrationName>${xml(p.name)}</cbc:RegistrationName>${p.country === 'BE' ? `<cbc:CompanyID schemeID="0208">${xml(p.endpoint)}</cbc:CompanyID>` : ''}</cac:PartyLegalEntity>
 <cac:Contact><cbc:ElectronicMail>${xml(p.email)}</cbc:ElectronicMail></cac:Contact>
 </cac:Party></cac:${tag}>`;
}

// Single-line Peppol BIS Billing export. Proration and credit adjustments
// use one line at the exact adjusted price, preserving the original terms.
export function ubl(d: FiscalDocument) {
  const {
    seller,
    buyer,
    line,
    taxMode,
    rateBps,
    basis,
    originalDate,
  }: Snapshot = JSON.parse(d.snapshot);
  const credit = !!d.originalNumber;
  const root = credit ? 'CreditNote' : 'Invoice';
  const qty = credit ? 'CreditedQuantity' : 'InvoicedQuantity';
  const adjustment = credit || line.denominator !== line.numerator;
  const amount = (tag: string, n: number) =>
    `<cbc:${tag} currencyID="EUR">${decimal(n)}</cbc:${tag}>`;
  const category = `<cbc:ID>${taxMode}</cbc:ID><cbc:Percent>${decimal(rateBps)}</cbc:Percent>`;
  const scheme = '<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>';
  const exemption =
    taxMode === 'S'
      ? ''
      : (taxMode === 'AE'
          ? '<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode>'
          : '') +
        `<cbc:TaxExemptionReason>${xml(basis)}</cbc:TaxExemptionReason>`;
  const description = `Risk-Mgt ${line.plan} · ${line.quantity} place(s) · ${line.cycle} · ${decimal(line.unitCents)} EUR · ${line.numerator}/${line.denominator}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
 <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
 <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
 <cbc:ID>${xml(d.number)}</cbc:ID><cbc:IssueDate>${businessDate(d.issuedAt)}</cbc:IssueDate>
 ${d.dueAt ? `<cbc:DueDate>${businessDate(d.dueAt)}</cbc:DueDate>` : ''}
 <cbc:${root}TypeCode>${credit ? '381' : '380'}</cbc:${root}TypeCode>
 ${d.reason ? `<cbc:Note>${xml(d.reason)}</cbc:Note>` : ''}
 <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
 <cbc:BuyerReference>${xml(buyer.reference)}</cbc:BuyerReference>
 <cac:InvoicePeriod><cbc:StartDate>${businessDate(new Date(line.starts))}</cbc:StartDate><cbc:EndDate>${businessDate(new Date(+new Date(line.ends) - 1))}</cbc:EndDate></cac:InvoicePeriod>
 ${d.originalNumber ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${xml(d.originalNumber)}</cbc:ID><cbc:IssueDate>${originalDate}</cbc:IssueDate></cac:InvoiceDocumentReference></cac:BillingReference>` : ''}
 ${party('AccountingSupplierParty', seller)}
 ${party('AccountingCustomerParty', buyer)}
 <cac:TaxTotal>${amount('TaxAmount', d.taxCents)}<cac:TaxSubtotal>${amount('TaxableAmount', d.netCents)}${amount('TaxAmount', d.taxCents)}<cac:TaxCategory>${category}${exemption}${scheme}</cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
 <cac:LegalMonetaryTotal>${amount('LineExtensionAmount', d.netCents)}${amount('TaxExclusiveAmount', d.netCents)}${amount('TaxInclusiveAmount', d.grossCents)}${amount('PayableAmount', d.grossCents)}</cac:LegalMonetaryTotal>
 <cac:${root}Line><cbc:ID>1</cbc:ID><cbc:${qty} unitCode="C62">${adjustment ? 1 : line.quantity}</cbc:${qty}>${amount('LineExtensionAmount', d.netCents)}
 <cac:Item><cbc:Name>${xml(description)}</cbc:Name><cac:ClassifiedTaxCategory>${category}${scheme}</cac:ClassifiedTaxCategory></cac:Item>
 <cac:Price>${amount('PriceAmount', adjustment ? d.netCents : line.unitCents)}</cac:Price></cac:${root}Line>
</${root}>`;
}
