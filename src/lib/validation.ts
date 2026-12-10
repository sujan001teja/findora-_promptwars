import {
  CreateReportPayload,
  FullItemRecord,
  ITEM_CATEGORIES,
  ItemCategory,
  PublicItemReport,
} from '../types/findora';

export const VALIDATION_LIMITS = {
  itemNameMin: 2,
  itemNameMax: 120,
  descriptionMin: 5,
  descriptionMax: 1500,
  visibleCharacteristicsMax: 800,
  hiddenDetailsMax: 1000,
  locationMin: 2,
  locationMax: 160,
  reporterNameMin: 2,
  reporterNameMax: 100,
  contactInfoMin: 3,
  contactInfoMax: 160,
  maxImageBytes: 4 * 1024 * 1024, // 4MB
} as const;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidItemCategory(category: unknown): category is ItemCategory {
  return typeof category === 'string' && (ITEM_CATEGORIES as string[]).includes(category);
}

export function validateImageDataUrl(imageDataUrl?: string): string | null {
  if (!imageDataUrl) return null;
  if (typeof imageDataUrl !== 'string') {
    return 'Invalid image payload format.';
  }
  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return 'Uploaded file must be a valid JPEG, PNG, or WebP image.';
  }
  const mimeType = match[1].toLowerCase();
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return 'Unsupported image format. Please upload a JPEG, PNG, or WebP file.';
  }
  const base64Data = match[2];
  const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
  if (estimatedBytes > VALIDATION_LIMITS.maxImageBytes) {
    return 'Image size exceeds the 4 MB upload limit.';
  }
  return null;
}

export function validateReportInput(input: Partial<CreateReportPayload>): ValidationResult {
  const errors: Record<string, string> = {};

  if (input.reportType !== 'lost' && input.reportType !== 'found') {
    errors.reportType = 'Report type must be either lost or found.';
  }

  const itemName = typeof input.itemName === 'string' ? input.itemName.trim() : '';
  if (itemName.length < VALIDATION_LIMITS.itemNameMin || itemName.length > VALIDATION_LIMITS.itemNameMax) {
    errors.itemName = `Item name must be between ${VALIDATION_LIMITS.itemNameMin} and ${VALIDATION_LIMITS.itemNameMax} characters.`;
  }

  if (!isValidItemCategory(input.category)) {
    errors.category = 'Please select a valid item category.';
  }

  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length < VALIDATION_LIMITS.descriptionMin || description.length > VALIDATION_LIMITS.descriptionMax) {
    errors.description = `Description must be between ${VALIDATION_LIMITS.descriptionMin} and ${VALIDATION_LIMITS.descriptionMax} characters.`;
  }

  const visibleCharacteristics =
    typeof input.visibleCharacteristics === 'string' ? input.visibleCharacteristics.trim() : '';
  if (visibleCharacteristics.length > VALIDATION_LIMITS.visibleCharacteristicsMax) {
    errors.visibleCharacteristics = `Visible characteristics cannot exceed ${VALIDATION_LIMITS.visibleCharacteristicsMax} characters.`;
  }

  const hiddenDetails = typeof input.hiddenDetails === 'string' ? input.hiddenDetails.trim() : '';
  if (hiddenDetails.length > VALIDATION_LIMITS.hiddenDetailsMax) {
    errors.hiddenDetails = `Private verification details cannot exceed ${VALIDATION_LIMITS.hiddenDetailsMax} characters.`;
  }

  const location = typeof input.location === 'string' ? input.location.trim() : '';
  if (location.length < VALIDATION_LIMITS.locationMin || location.length > VALIDATION_LIMITS.locationMax) {
    errors.location = `Location must be between ${VALIDATION_LIMITS.locationMin} and ${VALIDATION_LIMITS.locationMax} characters.`;
  }

  const eventDate = typeof input.eventDate === 'string' ? input.eventDate.trim() : '';
  if (!DATE_PATTERN.test(eventDate) || Number.isNaN(Date.parse(eventDate))) {
    errors.eventDate = 'Please provide a valid date in YYYY-MM-DD format.';
  }

  const reporterName = typeof input.reporterName === 'string' ? input.reporterName.trim() : '';
  if (reporterName.length < VALIDATION_LIMITS.reporterNameMin || reporterName.length > VALIDATION_LIMITS.reporterNameMax) {
    errors.reporterName = `Name must be between ${VALIDATION_LIMITS.reporterNameMin} and ${VALIDATION_LIMITS.reporterNameMax} characters.`;
  }

  const contactInfo = typeof input.contactInfo === 'string' ? input.contactInfo.trim() : '';
  if (contactInfo.length < VALIDATION_LIMITS.contactInfoMin || contactInfo.length > VALIDATION_LIMITS.contactInfoMax) {
    errors.contactInfo = 'Please provide a valid email address or phone number.';
  } else {
    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactInfo);
    const looksLikePhone = /^[+\d][\d\s().-]{5,25}$/.test(contactInfo);
    if (!looksLikeEmail && !looksLikePhone) {
      errors.contactInfo = 'Contact information must be a valid email address or phone number.';
    }
  }

  if (input.imageDataUrl) {
    const imageErr = validateImageDataUrl(input.imageDataUrl);
    if (imageErr) {
      errors.imageDataUrl = imageErr;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function maskContactInfo(contactInfo: string): string {
  const trimmed = contactInfo.trim();
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    if (!local || !domain) return 'Protected contact';
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }
  const digits = trimmed.replace(/\s+/g, '');
  if (digits.length >= 4) {
    return `***-***-${digits.slice(-4)}`;
  }
  return 'Protected contact';
}

export function sanitizePublicItem(record: FullItemRecord): PublicItemReport {
  const { privateDetails: _privateDetails, ...publicFields } = record;
  return {
    ...publicFields,
    contactMasked: maskContactInfo(record.privateDetails.contactInfo),
  };
}
