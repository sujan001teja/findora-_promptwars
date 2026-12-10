import test from 'node:test';
import assert from 'node:assert/strict';
import {
  maskContactInfo,
  sanitizePublicItem,
  validateImageDataUrl,
  validateReportInput,
} from '../src/lib/validation';
import {
  computeDateSimilarityScore,
  computeLocationSimilarityScore,
  computeWeightedMatchScore,
  rankPotentialMatches,
} from '../src/lib/matchingEngine';
import { FullItemRecord } from '../src/types/findora';
import { canConfirmHumanReturn, getNextRecoveryStatusAfterVerification } from '../server/agents/recoveryAgent';

const TEST_LOST_SATCHEL: FullItemRecord = {
  id: 'test-lost-01',
  ownerId: 'user-maya',
  reportType: 'lost',
  itemName: 'Cognac Leather Messenger Satchel',
  category: 'Bags',
  description:
    'Full-grain cognac brown leather messenger satchel with brushed brass front buckle and detachable shoulder strap. Left near Gate B14 espresso bar.',
  visibleCharacteristics: 'Cognac brown leather, brass buckle closure, stitched front pocket.',
  location: 'San Francisco International Airport, Terminal 2 Gate B14',
  eventDate: '2026-12-06',
  aiVision: {
    color: 'Cognac brown',
    shape: 'Rectangular satchel',
    brandOrType: 'Leather messenger bag',
    material: 'Full-grain leather and brass',
    visibleFeatures: ['Single central brass buckle', 'Front patch pocket'],
    summary: 'Cognac brown full-grain leather messenger satchel with brass buckle.',
    source: 'gemini_ai',
  },
  aiVisionSummary: 'Cognac brown leather messenger satchel with central brass buckle.',
  status: 'open',
  isDemo: false,
  contactMasked: 'ma***@example.com',
  createdAt: '2026-12-06T18:20:00Z',
  updatedAt: '2026-12-06T18:20:00Z',
  privateDetails: {
    ownerId: 'user-maya',
    reporterName: 'Maya Lin',
    contactInfo: 'maya.lin@example.com',
    hiddenDetails: 'Luggage tag with initials M.L. and a blue aluminum pen inside.',
  },
};

const TEST_FOUND_SATCHEL: FullItemRecord = {
  id: 'test-found-01',
  ownerId: 'finder-sfo',
  reportType: 'found',
  itemName: 'Brown Leather Satchel Bag with Brass Clasp',
  category: 'Bags',
  description:
    'Found a medium-sized brown leather messenger bag resting beneath a seating bench near Terminal 2 coffee counter at SFO.',
  visibleCharacteristics: 'Brown pebbled leather, brass center buckle, patina on top handle.',
  location: 'SFO Terminal 2, Concierge & Gate B12 Area',
  eventDate: '2026-12-06',
  aiVision: {
    color: 'Cognac brown',
    shape: 'Structured messenger bag',
    brandOrType: 'Leather satchel with brass hardware',
    material: 'Leather and brushed brass',
    visibleFeatures: ['Central brass buckle', 'Top carry handle'],
    summary: 'Structured brown leather satchel with brass buckle.',
    source: 'gemini_ai',
  },
  aiVisionSummary: 'Brown leather messenger satchel with brass buckle.',
  status: 'open',
  isDemo: false,
  contactMasked: 'sf***@example.com',
  createdAt: '2026-12-06T20:05:00Z',
  updatedAt: '2026-12-06T20:05:00Z',
  privateDetails: {
    ownerId: 'finder-sfo',
    reporterName: 'SFO Concierge',
    contactInfo: 'sfo.concierge@example.com',
    hiddenDetails: 'Inner tag marked M.L. and blue pen inside sleeve.',
  },
};

const TEST_FOUND_HEADPHONES: FullItemRecord = {
  id: 'test-found-02',
  ownerId: 'finder-amtrak',
  reportType: 'found',
  itemName: 'Black Over-Ear Noise Cancelling Headphones & Case',
  category: 'Electronics',
  description:
    'Found black Sony wireless headphones in an unzipped dark gray fabric case left on a charging bench near King Street Station.',
  visibleCharacteristics: 'Black matte earcups, woven charcoal zip case.',
  location: 'Seattle King Street Station',
  eventDate: '2026-12-07',
  aiVision: {
    color: 'Matte black',
    shape: 'Over-ear headphones and shell case',
    brandOrType: 'Sony wireless headphones',
    material: 'Polymer and woven textile',
    visibleFeatures: ['Black earcups', 'Charcoal woven case'],
    summary: 'Black over-ear wireless headphones with gray woven carrying case.',
    source: 'gemini_ai',
  },
  aiVisionSummary: 'Black Sony wireless headphones and gray woven case.',
  status: 'open',
  isDemo: false,
  contactMasked: 'ki***@example.com',
  createdAt: '2026-12-07T16:15:00Z',
  updatedAt: '2026-12-07T16:15:00Z',
  privateDetails: {
    ownerId: 'finder-amtrak',
    reporterName: 'Transit Security Desk',
    contactInfo: 'kingstreet.desk@example.com',
    hiddenDetails: 'Orange silicone cable tie inside case.',
  },
};

const TEST_ITEMS: FullItemRecord[] = [
  TEST_LOST_SATCHEL,
  TEST_FOUND_SATCHEL,
  TEST_FOUND_HEADPHONES,
  {
    ...TEST_FOUND_HEADPHONES,
    id: 'test-lost-02',
    reportType: 'lost',
    itemName: 'Sony WH-1000XM5 Matte Black Headphones',
    location: 'Seattle King Street Station, Platform 3',
  },
];

test('validateReportInput rejects empty required fields and invalid formats', () => {
  const result = validateReportInput({
    reportType: 'lost',
    itemName: 'A',
    category: 'InvalidCat' as never,
    description: 'Hi',
    location: '',
    eventDate: 'not-a-date',
    reporterName: 'X',
    contactInfo: 'bad',
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.itemName);
  assert.ok(result.errors.category);
  assert.ok(result.errors.description);
  assert.ok(result.errors.location);
  assert.ok(result.errors.eventDate);
  assert.ok(result.errors.reporterName);
  assert.ok(result.errors.contactInfo);
});

test('validateReportInput accepts valid complete lost item payload', () => {
  const result = validateReportInput({
    reportType: 'lost',
    itemName: 'Sony WH-1000XM5 Headphones',
    category: 'Electronics',
    description: 'Matte black wireless noise-cancelling headphones inside gray woven case.',
    visibleCharacteristics: 'Charcoal woven case, USB-C cable inside.',
    hiddenDetails: 'Orange silicone tie on auxiliary cable.',
    location: 'Seattle King Street Station',
    eventDate: '2026-12-07',
    reporterName: 'David Alvarez',
    contactInfo: 'david@example.com',
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
});

test('validateImageDataUrl enforces MIME type allowlist and size bounds', () => {
  assert.equal(
    validateImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='),
    'Unsupported image format. Please upload a JPEG, PNG, or WebP file.',
  );
  assert.equal(validateImageDataUrl('data:image/jpeg;base64,/9j/4AAQ'), null);
});

test('sanitizePublicItem strips private contactInfo and hiddenDetails while masking contact', () => {
  const publicView = sanitizePublicItem(TEST_LOST_SATCHEL);
  assert.equal('privateDetails' in publicView, false);
  assert.equal(publicView.contactMasked, 'ma***@example.com');
  assert.equal(maskContactInfo('+1 415 555 0199'), '***-***-0199');
});

test('weighted matching engine scores matching lost/found pair higher than mismatched pair', () => {
  const lostSatchel = sanitizePublicItem(TEST_LOST_SATCHEL);
  const foundSatchel = sanitizePublicItem(TEST_FOUND_SATCHEL);
  const foundHeadphones = sanitizePublicItem(TEST_FOUND_HEADPHONES);

  const goodMatch = computeWeightedMatchScore(lostSatchel, foundSatchel);
  const badMatch = computeWeightedMatchScore(lostSatchel, foundHeadphones);

  assert.ok(goodMatch.confidenceScore >= 70);
  assert.ok(badMatch.confidenceScore < 35);
  assert.ok(goodMatch.confidenceScore > badMatch.confidenceScore + 35);
  assert.equal(
    Math.round(
      (goodMatch.scoreBreakdown.weightsUsed.visual +
        goodMatch.scoreBreakdown.weightsUsed.description +
        goodMatch.scoreBreakdown.weightsUsed.location +
        goodMatch.scoreBreakdown.weightsUsed.date) *
        100,
    ),
    100,
  );
});

test('location and date similarity helpers behave monotonically', () => {
  assert.equal(computeLocationSimilarityScore('SFO Terminal 2', 'SFO Terminal 2'), 100);
  assert.ok(computeLocationSimilarityScore('SFO Terminal 2', 'SFO Terminal 2 Gate B14') >= 80);
  assert.equal(computeDateSimilarityScore('2026-12-06', '2026-12-06'), 100);
  assert.ok(computeDateSimilarityScore('2026-12-06', '2026-12-20') < 60);
});

test('rankPotentialMatches ranks strong pairs at top', () => {
  const publicItems = TEST_ITEMS.map(sanitizePublicItem);
  const ranked = rankPotentialMatches(publicItems, 50);
  assert.ok(ranked.length >= 2);
  assert.ok(ranked[0].confidenceScore >= ranked[1].confidenceScore);
});

test('recovery agent enforces verification before human confirmation', () => {
  assert.equal(getNextRecoveryStatusAfterVerification('passed'), 'verification_completed');
  assert.equal(getNextRecoveryStatusAfterVerification('manual_review'), 'owner_verification_pending');

  const blocked = canConfirmHumanReturn({
    id: 'm1',
    lostItemId: 'l1',
    foundItemId: 'f1',
    lostOwnerId: 'u1',
    foundOwnerId: 'u2',
    confidenceScore: 90,
    explanation: 'Test match',
    analysisSource: 'weighted_heuristic_demo',
    disclaimer: 'Test',
    verificationQuestions: [],
    verificationStatus: 'pending',
    recoveryStatus: 'match_detected',
    humanConfirmed: false,
    isDemo: true,
    createdAt: '2026-12-08T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
    scoreBreakdown: {
      visualScore: 90,
      descriptionScore: 90,
      locationScore: 90,
      dateScore: 90,
      weightsUsed: { visual: 0.4, description: 0.3, location: 0.2, date: 0.1 },
    },
  });
  assert.equal(blocked.allowed, false);
});

test('cross-category items with strong name/description/location alignment still score strongly', () => {
  const lostCard = sanitizePublicItem({
    ...TEST_LOST_SATCHEL,
    id: 'lost-card-1',
    reportType: 'lost',
    itemName: 'University Student ID Card',
    category: 'Electronics',
    description: 'Blue university student ID card for Jordan Lee lost near Science Hall.',
    visibleCharacteristics: 'Blue lanyard badge, university seal.',
    location: 'University Science Hall',
    eventDate: '2026-12-09',
  });
  const foundCard = sanitizePublicItem({
    ...TEST_FOUND_SATCHEL,
    id: 'found-card-1',
    reportType: 'found',
    itemName: 'University Student ID Card',
    category: 'Documents',
    description: 'Found blue university student ID card near Science Hall main desk.',
    visibleCharacteristics: 'Blue badge on lanyard.',
    location: 'University Science Hall',
    eventDate: '2026-12-09',
  });

  const score = computeWeightedMatchScore(lostCard, foundCard);
  assert.ok(score.confidenceScore >= 60, `Expected >= 60, got ${score.confidenceScore}`);
});

test('recovery agent blocks manual_review from bypassing to human confirmation', () => {
  const blockedManual = canConfirmHumanReturn({
    id: 'm2',
    lostItemId: 'l1',
    foundItemId: 'f1',
    lostOwnerId: 'u1',
    foundOwnerId: 'u2',
    confidenceScore: 80,
    explanation: 'Test match',
    analysisSource: 'weighted_heuristic_demo',
    disclaimer: 'Test',
    verificationQuestions: [],
    verificationStatus: 'manual_review',
    recoveryStatus: 'owner_verification_pending',
    humanConfirmed: false,
    isDemo: false,
    createdAt: '2026-12-08T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
    scoreBreakdown: {
      visualScore: 80,
      descriptionScore: 80,
      locationScore: 80,
      dateScore: 80,
      weightsUsed: { visual: 0.4, description: 0.3, location: 0.2, date: 0.1 },
    },
  });
  assert.equal(blockedManual.allowed, false);
});

test('cross-category camera pair with espresso/coffee bar location alias clears 52% threshold', () => {
  const lostCam = sanitizePublicItem({
    ...TEST_LOST_SATCHEL,
    id: 'lost-cam-1',
    reportType: 'lost',
    itemName: 'Silver Mirrorless Camera',
    category: 'Electronics',
    description: 'Compact silver Fujifilm mirrorless camera with black wrist strap.',
    visibleCharacteristics: 'Silver top plate, 35mm lens attached.',
    location: 'SFO Terminal 2 Coffee Bar',
    eventDate: '2026-12-09',
    aiVision: {
      color: 'Silver',
      shape: 'Compact mirrorless camera',
      brandOrType: 'Fujifilm mirrorless camera',
      material: 'Metal and black leatherette',
      visibleFeatures: ['Silver top plate', 'Black wrist strap'],
      summary: 'Compact silver Fujifilm mirrorless camera with 35mm lens.',
      source: 'gemini_ai',
    },
    aiVisionSummary: 'Compact silver Fujifilm mirrorless camera with 35mm lens.',
  });
  const foundCam = sanitizePublicItem({
    ...TEST_FOUND_SATCHEL,
    id: 'found-cam-1',
    reportType: 'found',
    itemName: 'Silver Mirrorless Camera with 35mm Lens',
    category: 'Accessories',
    description: 'Found compact silver Fujifilm camera with black strap near espresso bar.',
    visibleCharacteristics: 'Silver body, wrist strap.',
    location: 'SFO Terminal 2 Espresso Counter',
    eventDate: '2026-12-09',
    aiVision: {
      color: 'Silver',
      shape: 'Mirrorless camera',
      brandOrType: 'Fujifilm camera with 35mm lens',
      material: 'Metal and black grip',
      visibleFeatures: ['Silver body', '35mm lens', 'Wrist strap'],
      summary: 'Silver Fujifilm mirrorless camera with black wrist strap.',
      source: 'gemini_ai',
    },
    aiVisionSummary: 'Silver Fujifilm mirrorless camera with black wrist strap.',
  });

  const score = computeWeightedMatchScore(lostCam, foundCam);
  assert.ok(score.confidenceScore >= 52, `Expected >= 52, got ${score.confidenceScore}`);
});

test('store redacts recoveryCoordination for manual_review and non-participant actors', async () => {
  const { findoraStore } = await import('../server/store');
  findoraStore.clearWorkspace();
  findoraStore.addItem(TEST_LOST_SATCHEL);
  findoraStore.addItem(TEST_FOUND_SATCHEL);
  findoraStore.addMatch({
    id: 'match-sec-1',
    lostItemId: TEST_LOST_SATCHEL.id,
    foundItemId: TEST_FOUND_SATCHEL.id,
    lostOwnerId: TEST_LOST_SATCHEL.ownerId,
    foundOwnerId: TEST_FOUND_SATCHEL.ownerId,
    confidenceScore: 88,
    scoreBreakdown: {
      visualScore: 88,
      descriptionScore: 88,
      locationScore: 88,
      dateScore: 88,
      weightsUsed: { visual: 0.4, description: 0.3, location: 0.2, date: 0.1 },
    },
    explanation: 'Security test match',
    analysisSource: 'weighted_heuristic_demo',
    disclaimer: 'Test',
    verificationQuestions: [],
    verificationStatus: 'manual_review',
    recoveryStatus: 'owner_verification_pending',
    humanConfirmed: false,
    isDemo: false,
    createdAt: '2026-12-09T00:00:00Z',
    updatedAt: '2026-12-09T00:00:00Z',
  });

  const manualForOwner = findoraStore.getEnrichedMatchesForActor(TEST_LOST_SATCHEL.ownerId, false);
  assert.equal(manualForOwner[0].recoveryCoordination, undefined);

  findoraStore.updateMatch('match-sec-1', (m) => ({ ...m, verificationStatus: 'passed' }));
  const passedForUnrelated = findoraStore.getEnrichedMatchesForActor('unrelated-guest', false);
  assert.equal(passedForUnrelated[0].recoveryCoordination, undefined);

  const passedForOwner = findoraStore.getEnrichedMatchesForActor(TEST_LOST_SATCHEL.ownerId, false);
  assert.equal(passedForOwner[0].recoveryCoordination?.finderContact, TEST_FOUND_SATCHEL.privateDetails.contactInfo);

  findoraStore.clearWorkspace();
});
