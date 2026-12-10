import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  Glasses,
  Laptop,
  Lock,
  MapPin,
  Upload,
  Wallet,
  Watch,
  X,
} from 'lucide-react';
import {
  CreateReportPayload,
  EnrichedMatch,
  ITEM_CATEGORIES,
  ItemCategory,
  PublicItemReport,
  ReportType,
  VisionAnalysisResult,
} from '../types/findora';
import { validateImageDataUrl, validateReportInput } from '../lib/validation';
import { apiFetch } from '../lib/api';
import { compressImageFile } from '../lib/imageUtils';

interface ReportFormViewProps {
  mode: ReportType;
  userId?: string;
  userEmail?: string | null;
  userName?: string | null;
  onModeChange: (mode: ReportType) => void;
  onSubmitted: (result: {
    item: PublicItemReport;
    detectedMatches: EnrichedMatch[];
    aiNotice?: string;
  }) => void;
  onNavigateDashboard: () => void;
  onSaveToCloud?: (
    item: PublicItemReport,
    payload: CreateReportPayload,
  ) => Promise<{ synced: boolean; imageNote?: string }>;
}

const CATEGORY_ICON_MAP: Record<ItemCategory, typeof Laptop> = {
  Electronics: Laptop,
  Bags: Briefcase,
  Wallets: Wallet,
  Watches: Watch,
  Documents: FileText,
  Accessories: Glasses,
};

const STEPS = [
  { num: 1, title: 'Item & Category' },
  { num: 2, title: 'Photo & Where/When' },
  { num: 3, title: 'Private Details' },
];

export function ReportFormView({
  mode,
  userId,
  userEmail,
  userName,
  onModeChange,
  onSubmitted,
  onNavigateDashboard,
  onSaveToCloud,
}: ReportFormViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Electronics');
  const [description, setDescription] = useState('');
  const [visibleCharacteristics, setVisibleCharacteristics] = useState('');
  const [hiddenDetails, setHiddenDetails] = useState('');
  const [location, setLocation] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reporterName, setReporterName] = useState(userName || '');
  const [contactInfo, setContactInfo] = useState(userEmail || '');
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageFileName, setImageFileName] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAnalyzingVision, setIsAnalyzingVision] = useState(false);
  const [visionPreview, setVisionPreview] = useState<VisionAnalysisResult | null>(null);
  const [submissionSuccess, setSubmissionSuccess] = useState<{
    item: PublicItemReport;
    detectedMatches: EnrichedMatch[];
    aiNotice?: string;
    cloudMessage?: string;
  } | null>(null);

  const isLost = mode === 'lost';

  async function processImageFile(file: File | undefined) {
    if (!file) return;
    try {
      const result = await compressImageFile(file);
      const imgErr = validateImageDataUrl(result);
      if (imgErr) {
        setErrors((prev) => ({ ...prev, imageDataUrl: imgErr }));
        return;
      }
      setErrors((prev) => {
        const next = { ...prev };
        delete next.imageDataUrl;
        return next;
      });
      setImageDataUrl(result);
      setImageFileName(file.name);
      setVisionPreview(null);
    } catch {
      setErrors((prev) => ({
        ...prev,
        imageDataUrl: 'Unable to read this image file. Please choose another JPEG, PNG, or WebP photo.',
      }));
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    processImageFile(e.target.files?.[0]);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    processImageFile(e.dataTransfer.files?.[0]);
  }

  async function handleRunVisionPreview() {
    if (!itemName.trim() || itemName.trim().length < 2) {
      setErrors((prev) => ({
        ...prev,
        itemName: 'Enter an item name in Step 1 before running AI Vision analysis.',
      }));
      setStep(1);
      return;
    }

    setIsAnalyzingVision(true);
    setSubmitError(null);
    try {
      const res = await apiFetch('/api/ai/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemName,
          category,
          description: description || itemName,
          visibleCharacteristics,
          imageDataUrl: imageDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Vision analysis failed.');
      }
      setVisionPreview(data.vision);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to run Vision Agent.');
    } finally {
      setIsAnalyzingVision(false);
    }
  }

  function buildPayload(): CreateReportPayload {
    return {
      reportType: mode,
      itemName,
      category,
      description,
      visibleCharacteristics,
      hiddenDetails,
      location,
      eventDate,
      reporterName,
      contactInfo,
      imageDataUrl: imageDataUrl || undefined,
      ownerId: userId,
    };
  }

  function handleNextStep() {
    const validation = validateReportInput(buildPayload());
    setSubmitError(null);

    if (step === 1) {
      const step1Fields = ['itemName', 'category', 'description', 'visibleCharacteristics'];
      const step1Errors: Record<string, string> = {};
      for (const k of step1Fields) {
        if (validation.errors[k]) step1Errors[k] = validation.errors[k];
      }
      if (Object.keys(step1Errors).length > 0) {
        setErrors(step1Errors);
        setSubmitError('Please complete the required item details before continuing.');
        return;
      }
      setErrors({});
      setStep(2);
      return;
    }

    if (step === 2) {
      const step2Fields = ['eventDate', 'location', 'imageDataUrl'];
      const step2Errors: Record<string, string> = {};
      for (const k of step2Fields) {
        if (validation.errors[k]) step2Errors[k] = validation.errors[k];
      }
      if (Object.keys(step2Errors).length > 0) {
        setErrors(step2Errors);
        setSubmitError('Please complete the date and location details before continuing.');
        return;
      }
      setErrors({});
      setStep(3);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmissionSuccess(null);

    const payload = buildPayload();
    const validation = validateReportInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      setSubmitError('Please fix the highlighted fields before submitting.');
      if (
        validation.errors.itemName ||
        validation.errors.category ||
        validation.errors.description ||
        validation.errors.visibleCharacteristics
      ) {
        setStep(1);
      } else if (
        validation.errors.location ||
        validation.errors.eventDate ||
        validation.errors.imageDataUrl
      ) {
        setStep(2);
      }
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const res = await apiFetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.details) setErrors(data.details);
        throw new Error(data.error || 'Failed to submit report.');
      }

      let cloudMessage = '';
      if (onSaveToCloud) {
        try {
          const cloudRes = await onSaveToCloud(data.item, payload);
          if (cloudRes.synced) {
            cloudMessage = cloudRes.imageNote
              ? `Saved to Firestore (${cloudRes.imageNote}).`
              : 'Saved securely to Firebase Firestore with isolated PII subcollections.';
          }
        } catch (cloudErr) {
          cloudMessage =
            cloudErr instanceof Error
              ? `Report saved to FINDORA workspace, but Firestore cloud sync returned: ${cloudErr.message}`
              : 'Report saved to FINDORA workspace; Firestore cloud sync skipped.';
        }
      }

      setSubmissionSuccess({
        item: data.item,
        detectedMatches: data.detectedMatches || [],
        aiNotice: data.aiNotice,
        cloudMessage: cloudMessage || undefined,
      });

      onSubmitted({
        item: data.item,
        detectedMatches: data.detectedMatches || [],
        aiNotice: data.aiNotice,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submissionSuccess) {
    return (
      <section className="max-w-3xl mx-auto px-6 py-12 animate-fade-up">
        <div className="bg-white border border-[#E5DFD2] rounded-xl p-8 sm:p-10 space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#DCE9DF] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-[#173D32]" />
            </div>
            <div>
              <h1 className="font-serif-display text-3xl font-semibold text-[#1E2421]">
                {isLost ? 'Lost Item Report Logged' : 'Found Item Report Logged'}
              </h1>
              <p className="text-sm text-[#555E59] mt-1">
                Report ID <span className="font-mono text-[#1E2421]">{submissionSuccess.item.id}</span> · Contact details are masked publicly as{' '}
                <span className="font-mono text-[#1E2421]">{submissionSuccess.item.contactMasked}</span>.
              </p>
            </div>
          </div>

          {submissionSuccess.cloudMessage && (
            <div className="bg-[#ECF3EE] border border-[#C3DAC9] rounded-lg p-3.5 text-xs text-[#173D32]">
              {submissionSuccess.cloudMessage}
            </div>
          )}

          {submissionSuccess.aiNotice && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900">
              {submissionSuccess.aiNotice}
            </div>
          )}

          {submissionSuccess.item.aiVision && (
            <div className="border border-[#E5DFD2] rounded-lg p-5 bg-[#FAF9F6]">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[#173D32] flex items-center gap-1.5">
                  <Eye className="w-4 h-4" />
                  Vision Agent Extraction
                </span>
                <span className="text-xs text-[#555E59]">
                  {submissionSuccess.item.aiVision.source === 'gemini_ai'
                    ? 'Gemini Vision'
                    : 'Baseline Analysis'}
                </span>
              </div>
              <p className="text-sm text-[#1E2421] mb-3">
                {submissionSuccess.item.aiVision.summary}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#555E59]">
                <span>Color: {submissionSuccess.item.aiVision.color}</span>
                <span>·</span>
                <span>Material: {submissionSuccess.item.aiVision.material}</span>
                <span>·</span>
                <span>Type: {submissionSuccess.item.aiVision.brandOrType}</span>
              </div>
            </div>
          )}

          <div className="border border-[#E5DFD2] rounded-lg p-5">
            <h2 className="text-sm font-semibold text-[#1E2421] mb-1">
              Matching Agent Sweep Result
            </h2>
            {submissionSuccess.detectedMatches.length > 0 ? (
              <p className="text-sm text-[#173D32]">
                Detected {submissionSuccess.detectedMatches.length} potential match(es) — highest weighted confidence:{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {submissionSuccess.detectedMatches[0].confidenceScore}%
                </span>
                . Proceed to the Matching Dashboard to review explanations and private verification.
              </p>
            ) : (
              <p className="text-sm text-[#555E59]">
                No opposite-side match exceeded the initial 52% threshold yet. Your report is active and will automatically match incoming reports.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
            >
              View in Matching Dashboard
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmissionSuccess(null);
                setStep(1);
                setItemName('');
                setDescription('');
                setVisibleCharacteristics('');
                setHiddenDetails('');
                setLocation('');
                setImageDataUrl('');
                setImageFileName('');
                setVisionPreview(null);
              }}
              className="px-4 py-2.5 text-sm font-medium text-[#1E2421] border border-[#E5DFD2] hover:bg-[#FAF9F6] rounded-lg transition-colors cursor-pointer"
            >
              Submit Another Report
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-4xl mx-auto px-6 py-10 animate-fade-up">
      {/* Header & Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-medium text-[#173D32] mb-1.5">
            FINDORA Intake · Privacy-Protected Guided Submission
          </p>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1E2421]">
            {isLost ? 'Report a Lost Item' : 'Report a Found Item'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-[#F3EFE6] border border-[#E5DFD2] rounded-lg">
            <button
              type="button"
              onClick={() => onModeChange('lost')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                isLost ? 'bg-white text-[#173D32] shadow-sm' : 'text-[#555E59] hover:text-[#1E2421]'
              }`}
            >
              Lost Item
            </button>
            <button
              type="button"
              onClick={() => onModeChange('found')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                !isLost ? 'bg-white text-[#173D32] shadow-sm' : 'text-[#555E59] hover:text-[#1E2421]'
              }`}
            >
              Found Item
            </button>
          </div>
        </div>
      </div>

      {/* 3-Step Progress Indicator */}
      <div className="mb-6 bg-white border border-[#E5DFD2] rounded-xl p-4">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {STEPS.map((s) => {
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num as 1 | 2 | 3)}
                className={`min-w-0 text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#173D32] border-[#173D32] text-white'
                    : completed
                      ? 'bg-[#ECF3EE] border-[#C3DAC9] text-[#173D32]'
                      : 'bg-[#FAF9F6] border-[#E5DFD2] text-[#555E59] hover:text-[#1E2421]'
                }`}
              >
                <span className="font-mono text-[11px] block">Step 0{s.num}</span>
                <span className="text-xs font-semibold line-clamp-1">{s.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 text-sm"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="bg-white border border-[#E5DFD2] rounded-xl p-6 sm:p-8 space-y-6">
        {/* Step 1: Item & Category */}
        {step === 1 && (
          <div className="space-y-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#1E2421] pb-2 border-b border-[#E5DFD2]">
              01. Describe the Item
            </h2>

            <div>
              <label htmlFor="itemName" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                Item Name <span className="text-red-600">*</span>
              </label>
              <input
                id="itemName"
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={isLost ? 'e.g., Cognac Leather Messenger Satchel' : 'e.g., Black Over-Ear Headphones'}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
              />
              {errors.itemName && (
                <p className="text-xs text-red-600 mt-1">{errors.itemName}</p>
              )}
            </div>

            {/* Category Selector Cards with Icons */}
            <div>
              <label htmlFor="category" className="block text-sm font-medium text-[#1E2421] mb-2">
                Category <span className="text-red-600">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-2">
                {ITEM_CATEGORIES.map((cat) => {
                  const Icon = CATEGORY_ICON_MAP[cat];
                  const selected = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`flex items-center gap-2.5 px-3.5 py-3 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#ECF3EE] border-[#173D32] text-[#173D32]'
                          : 'bg-[#FAF9F6] border-[#E5DFD2] text-[#1E2421] hover:bg-[#F3EFE6]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
              <select
                id="category"
                aria-label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="sr-only"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {errors.category && (
                <p className="text-xs text-red-600 mt-1">{errors.category}</p>
              )}
            </div>

            <div>
              <label htmlFor="description" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                Detailed Description <span className="text-red-600">*</span>
              </label>
              <textarea
                id="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe brand, color, condition, case/accessories, and context."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
              />
              {errors.description && (
                <p className="text-xs text-red-600 mt-1">{errors.description}</p>
              )}
            </div>

            <div>
              <label htmlFor="visibleCharacteristics" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                {isLost ? 'Visible Public Characteristics' : 'Visible Characteristics'}
              </label>
              <input
                id="visibleCharacteristics"
                type="text"
                value={visibleCharacteristics}
                onChange={(e) => setVisibleCharacteristics(e.target.value)}
                placeholder="Exterior marks, strap color, buckle style, visible logos..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
              />
              {errors.visibleCharacteristics && (
                <p className="text-xs text-red-600 mt-1">{errors.visibleCharacteristics}</p>
              )}
            </div>

            <div className="pt-4 border-t border-[#E5DFD2] flex justify-end">
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
              >
                Continue to Photo &amp; Location
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Drag & Drop Photo + Where & When */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-[#E5DFD2] pb-2">
              <h2 className="font-serif-display text-2xl font-semibold text-[#1E2421]">
                02. Photo, Date &amp; Location
              </h2>
              <span className="text-xs text-[#555E59]">JPEG, PNG, or WebP · Max 4 MB</span>
            </div>

            {/* Large Drag-and-Drop Image Upload Area */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                isDragging
                  ? 'border-[#173D32] bg-[#ECF3EE]'
                  : 'border-[#E5DFD2] bg-[#FAF9F6] hover:border-[#173D32]/50'
              }`}
            >
              {imageDataUrl ? (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-5 text-left">
                  <img
                    src={imageDataUrl}
                    alt="Uploaded item preview"
                    className="w-28 h-24 object-cover rounded-lg border border-[#E5DFD2]"
                  />
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-[#1E2421]">
                      {imageFileName || 'Attached photograph'}
                    </p>
                    <p className="text-xs text-[#555E59]">
                      Ready for Gemini Vision attribute extraction.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <label
                        htmlFor="itemImageUpload"
                        className="text-xs font-semibold text-[#173D32] hover:underline cursor-pointer"
                      >
                        Replace photo
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setImageDataUrl('');
                          setImageFileName('');
                        }}
                        className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-white border border-[#E5DFD2] flex items-center justify-center mx-auto text-[#173D32]">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1E2421]">
                      Drag and drop a clear item photo here
                    </p>
                    <p className="text-xs text-[#555E59] mt-1">
                      Or browse from your device. Photos dramatically improve visual matching.
                    </p>
                  </div>
                  <label
                    htmlFor="itemImageUpload"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#173D32] bg-white hover:bg-[#ECF3EE] border border-[#E5DFD2] rounded-lg cursor-pointer transition-colors"
                  >
                    Choose Image File
                  </label>
                </div>
              )}

              <input
                id="itemImageUpload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </div>

            {errors.imageDataUrl && (
              <p className="text-xs text-red-600">{errors.imageDataUrl}</p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRunVisionPreview}
                disabled={isAnalyzingVision}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#173D32] bg-[#DCE9DF] hover:bg-[#C3DAC9] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                {isAnalyzingVision ? 'Analyzing with Vision Agent...' : 'Preview Vision Extraction'}
              </button>
            </div>

            {visionPreview && (
              <div className="p-4 border border-[#C3DAC9] bg-[#ECF3EE] rounded-lg text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#173D32]">Vision Agent Preview</span>
                  <span className="text-[#555E59]">
                    {visionPreview.source === 'gemini_ai' ? 'Gemini Vision' : 'Baseline Analysis'}
                  </span>
                </div>
                <p className="text-[#1E2421]">{visionPreview.summary}</p>
                {visionPreview.notice && (
                  <p className="text-amber-800">{visionPreview.notice}</p>
                )}
                <div className="flex flex-wrap gap-3 text-[#555E59] pt-1">
                  <span>Color: {visionPreview.color}</span>
                  <span>·</span>
                  <span>Shape: {visionPreview.shape}</span>
                  <span>·</span>
                  <span>Material: {visionPreview.material}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="eventDate" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                  <Calendar className="w-3.5 h-3.5 inline mr-1.5 text-[#173D32]" />
                  {isLost ? 'Last-Seen Date' : 'Found Date'} <span className="text-red-600">*</span>
                </label>
                <input
                  id="eventDate"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
                />
                {errors.eventDate && (
                  <p className="text-xs text-red-600 mt-1">{errors.eventDate}</p>
                )}
              </div>

              <div>
                <label htmlFor="location" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                  <MapPin className="w-3.5 h-3.5 inline mr-1.5 text-[#173D32]" />
                  {isLost ? 'Last-Seen Location' : 'Found Location'} <span className="text-red-600">*</span>
                </label>
                <input
                  id="location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., SFO Terminal 2, Gate B14 or King Street Station"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
                />
                {errors.location && (
                  <p className="text-xs text-red-600 mt-1">{errors.location}</p>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5DFD2] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#1E2421] border border-[#E5DFD2] hover:bg-[#FAF9F6] rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
              >
                Continue to Private Verification
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Private Verification & Contact */}
        {step === 3 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-[#E5DFD2] pb-2">
              <h2 className="font-serif-display text-2xl font-semibold text-[#1E2421] flex items-center gap-2">
                <Lock className="w-5 h-5 text-[#173D32]" />
                03. Private Verification &amp; Contact
              </h2>
              <span className="text-xs text-[#555E59]">Never shown publicly</span>
            </div>

            <div className="bg-[#ECF3EE] border border-[#C3DAC9] rounded-lg p-4 text-xs text-[#173D32] leading-relaxed">
              Privacy Guarantee: Your name, contact info, and private identifying clues are isolated from public listings and only used by the Verification Agent during ownership checks.
            </div>

            <div>
              <label htmlFor="hiddenDetails" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                {isLost
                  ? 'Optional Private Identifying Characteristics'
                  : 'Protected Identifying Details (Do Not Reveal Publicly)'}
              </label>
              <textarea
                id="hiddenDetails"
                rows={3}
                value={hiddenDetails}
                onChange={(e) => setHiddenDetails(e.target.value)}
                placeholder={
                  isLost
                    ? 'Engravings, lock screen wallpaper, items inside pocket, serial suffix...'
                    : 'Secret markings, contents inside bag/wallet, or engravings only the owner would know...'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
              />
              {errors.hiddenDetails && (
                <p className="text-xs text-red-600 mt-1">{errors.hiddenDetails}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="reporterName" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                  {isLost ? 'Owner Name' : 'Finder Name'} <span className="text-red-600">*</span>
                </label>
                <input
                  id="reporterName"
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Full name or concierge desk"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
                />
                {errors.reporterName && (
                  <p className="text-xs text-red-600 mt-1">{errors.reporterName}</p>
                )}
              </div>

              <div>
                <label htmlFor="contactInfo" className="block text-sm font-medium text-[#1E2421] mb-1.5">
                  Contact Email or Phone <span className="text-red-600">*</span>
                </label>
                <input
                  id="contactInfo"
                  type="text"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="name@example.com or +1 555-0140"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
                />
                {errors.contactInfo && (
                  <p className="text-xs text-red-600 mt-1">{errors.contactInfo}</p>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5DFD2] flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#1E2421] border border-[#E5DFD2] hover:bg-[#FAF9F6] rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {isSubmitting
                  ? 'Analyzing & Submitting...'
                  : isLost
                    ? 'Submit Lost Item Report'
                    : 'Submit Found Item Report'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
