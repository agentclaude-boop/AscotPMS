import type { CompanyProfile } from '../index';

/** Reihenfolge und Gruppierung der Firmendaten im Formular. */
export const COMPANY_GROUPS: { key: string; fields: (keyof CompanyProfile)[] }[] = [
  { key: 'company', fields: ['hotelName', 'legalName', 'managingDirectors'] },
  { key: 'address', fields: ['street', 'zip', 'city', 'country'] },
  { key: 'contact', fields: ['phone', 'email', 'website'] },
  { key: 'tax', fields: ['taxNumber', 'vatId', 'registerCourt', 'registerNumber'] },
  { key: 'bank', fields: ['bankName', 'iban', 'bic'] },
];

export const COMPANY_FIELDS: (keyof CompanyProfile)[] = COMPANY_GROUPS.flatMap((g) => g.fields);
