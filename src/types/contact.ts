import type { ATSDocument } from './ats';

/** 'staff' = our own team (Fix list §1.5 / §5.3); never logged as a candidate. */
export type ContactCategory = 'candidate' | 'client' | 'supplier' | 'staff';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  email?: string;

  category: ContactCategory;
  company?: string;
  jobTitle?: string;
  location?: string;

  isFavourite: boolean;

  atsId?: string;
  atsStatus?: string;
  atsStatusDetail?: string;
  openJobs?: number;
  lastContact?: string;
  documents?: ATSDocument[];
  /** "Do Not Contact / Opted Out" from the mobile directory, or undefined. */
  warning?: string;
  /** Link to the record in the ATS (JobAdder), when known. */
  atsUrl?: string;
}

export const contactCategoryLabel: Record<ContactCategory, string> = {
  candidate: 'Candidate',
  client: 'Client contact',
  supplier: 'Supplier',
  staff: 'Staff',
};
