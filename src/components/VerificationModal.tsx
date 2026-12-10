import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CurrentActor,
  EnrichedMatch,
  RecoveryStatus,
  VerificationAnswerInput,
} from '../types/findora';
import { apiFetch } from '../lib/api';
import { ItemMedia } from './ItemMedia';

interface VerificationModalProps {
  match: EnrichedMatch | null;
  currentActor?: CurrentActor | null;
  onClose: () => void;
  onUpdated: (updatedMatch: EnrichedMatch) => void;
}

const RECOVERY_STAGES: { key: RecoveryStatus; label: string }[] = [
  { key: 'match_detected', label: 'Match detected' },
  { key: 'owner_verification_pending', label: 'Owner verification pending' },
  { key: 'verification_completed', label: 'Verification completed' },
  { key: 'recovery_arranged', label: 'Recovery arranged' },
  { key: 'successfully_returned', label: 'Successfully returned' },
];

export function VerificationModal({
  match,
  currentActor,
  onClose,
  onUpdated,
}: VerificationModalProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [confirmerName, setConfirmerName] = useState('');
  const [custodianNote, setCustodianNote] = useState('');
  const [humanAck, setHumanAck] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!match) return;
    setAnswers({});
    setConfirmerName('');
    setCustodianNote('');
    setHumanAck(false);
    setErrorMsg(null);
  }, [match?.id]);

  if (!match) return null;

  const currentStageIndex = RECOVERY_STAGES.findIndex(
    (s) => s.key === match.recoveryStatus,
  );

  const canCustodianApprove = Boolean(
    currentActor?.isAdmin || (currentActor?.uid && currentActor.uid === match.foundOwnerId),
  );

  async function handleStartVerification() {
    if (!match) return;
    setLoadingAction('start');
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/matches/${match.id}/verify/start`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to start verification.');
      onUpdated(data.match);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification request failed.');
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleSubmitAnswers(e: React.FormEvent) {
    e.preventDefault();
    if (!match) return;
    const payloadAnswers: VerificationAnswerInput[] = match.verificationQuestions.map(
      (q) => ({
        questionId: q.id,
        answer: (answers[q.id] || '').trim(),
      }),
    );

    if (payloadAnswers.every((a) => a.answer.length < 2)) {
      setErrorMsg('Please enter answers to the private verification questions.');
      return;
    }

    setLoadingAction('submit');
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/matches/${match.id}/verify/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: payloadAnswers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to evaluate answers.');
      onUpdated(data.match);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Answer evaluation failed.');
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleManualApprove() {
    if (!match) return;
    setLoadingAction('approve');
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/matches/${match.id}/manual-approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewNote: custodianNote.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to approve manual review.');
      onUpdated(data.match);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Manual review approval failed.');
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleArrangeRecovery() {
    if (!match) return;
    setLoadingAction('arrange');
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/matches/${match.id}/arrange`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to arrange recovery.');
      onUpdated(data.match);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to arrange recovery.');
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleConfirmHumanReturn() {
    if (!match) return;
    if (!humanAck) {
      setErrorMsg('Check the human confirmation box before marking this item returned.');
      return;
    }
    if (confirmerName.trim().length < 2) {
      setErrorMsg('Enter the name of the owner or reviewer confirming handover.');
      return;
    }

    setLoadingAction('confirm');
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/matches/${match.id}/confirm-recovery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmerName: confirmerName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to confirm return.');
      onUpdated(data.match);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Handover confirmation failed.');
    } finally {
      setLoadingAction(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0E2720]/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verification-dialog-title"
    >
      <div className="bg-white border border-[#E5DFD2] rounded-xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-[#E5DFD2] px-6 py-4 flex items-center justify-between gap-4 z-10">
          <div>
            <p className="text-xs font-medium text-[#173D32]">
              Ownership Verification &amp; Recovery · {match.id}
            </p>
            <h2
              id="verification-dialog-title"
              className="font-serif-display text-2xl font-semibold text-[#1E2421]"
            >
              {match.lostItem?.itemName || 'Lost Item'} — {match.confidenceScore}% Weighted Match
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification dialog"
            className="p-2 text-[#555E59] hover:text-[#1E2421] rounded-lg hover:bg-[#FAF9F6] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Recovery Lifecycle Stepper */}
          <div className="border border-[#E5DFD2] rounded-lg p-4 bg-[#FAF9F6]">
            <p className="text-xs font-semibold text-[#1E2421] mb-3">Recovery Lifecycle</p>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              {RECOVERY_STAGES.map((stage, idx) => {
                const isDone = idx < currentStageIndex || match.recoveryStatus === 'successfully_returned';
                const isCurrent = idx === currentStageIndex && match.recoveryStatus !== 'successfully_returned';
                return (
                  <div
                    key={stage.key}
                    className={`p-2.5 rounded-md border text-xs ${
                      isDone
                        ? 'bg-[#DCE9DF] border-[#C3DAC9] text-[#173D32] font-medium'
                        : isCurrent
                          ? 'bg-[#173D32] border-[#173D32] text-white font-semibold'
                          : 'bg-white border-[#E5DFD2] text-[#555E59]'
                    }`}
                  >
                    <span className="font-mono text-[11px] block mb-0.5">0{idx + 1}</span>
                    {stage.label}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Side-by-Side Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="min-w-0 border border-[#E5DFD2] rounded-lg p-4 bg-white">
              <p className="text-xs font-semibold text-[#8A5A2B] mb-2">
                Lost Report · {match.lostItem?.eventDate}
              </p>
              <div className="flex gap-3">
                <ItemMedia
                  imageUrl={match.lostItem?.imageUrl}
                  itemName={match.lostItem?.itemName || 'Lost item'}
                  category={match.lostItem?.category || 'Accessories'}
                  className="w-24 h-20 rounded-md shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1E2421] truncate">
                    {match.lostItem?.itemName}
                  </p>
                  <p className="text-xs text-[#555E59] mt-0.5">{match.lostItem?.location}</p>
                  <p className="text-xs text-[#555E59] mt-1.5 line-clamp-3">
                    {match.lostItem?.description}
                  </p>
                </div>
              </div>
            </div>

            <div className="min-w-0 border border-[#E5DFD2] rounded-lg p-4 bg-white">
              <p className="text-xs font-semibold text-[#173D32] mb-2">
                Found Report · {match.foundItem?.eventDate}
              </p>
              <div className="flex gap-3">
                <ItemMedia
                  imageUrl={match.foundItem?.imageUrl}
                  itemName={match.foundItem?.itemName || 'Found item'}
                  category={match.foundItem?.category || 'Accessories'}
                  className="w-24 h-20 rounded-md shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1E2421] truncate">
                    {match.foundItem?.itemName}
                  </p>
                  <p className="text-xs text-[#555E59] mt-0.5">{match.foundItem?.location}</p>
                  <p className="text-xs text-[#555E59] mt-1.5 line-clamp-3">
                    {match.foundItem?.description}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Match Explanation & Breakdown */}
          <div className="border border-[#E5DFD2] bg-[#FAF9F6] rounded-lg p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#1E2421]">
                Matching Agent Rationale
              </h3>
              <div className="flex flex-wrap gap-3 text-xs font-mono tabular-nums text-[#555E59]">
                <span>Visual {match.scoreBreakdown.visualScore}%</span>
                <span>·</span>
                <span>Description {match.scoreBreakdown.descriptionScore}%</span>
                <span>·</span>
                <span>Location {match.scoreBreakdown.locationScore}%</span>
                <span>·</span>
                <span>Date {match.scoreBreakdown.dateScore}%</span>
              </div>
            </div>
            <p className="text-sm text-[#1E2421] leading-relaxed">{match.explanation}</p>
            <p className="text-xs text-[#555E59]">{match.disclaimer}</p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-lg p-3.5 text-sm"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: Private Ownership Verification Questions */}
          <div className="border border-[#E5DFD2] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#1E2421] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#173D32]" />
                Private Ownership Verification (Verification Agent)
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E2421]">
                {match.verificationStatus === 'passed' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#173D32]" />
                    Status: Verification Passed
                  </>
                ) : match.verificationStatus === 'manual_review' ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    Status: Escalated for Manual Review
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 text-[#173D32]" />
                    Status: Pending Owner Answers
                  </>
                )}
              </span>
            </div>

            <p className="text-xs text-[#555E59]">
              Private ground-truth details remain hidden from finders and public listings. Submit answers to verify ownership before contact info is unlocked.
            </p>

            {match.recoveryStatus === 'match_detected' && (
              <button
                type="button"
                onClick={handleStartVerification}
                disabled={loadingAction === 'start'}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
              >
                {loadingAction === 'start'
                  ? 'Preparing Questions...'
                  : 'Notify Owner & Open Verification Questions'}
              </button>
            )}

            {match.verificationQuestions.length > 0 &&
              match.recoveryStatus !== 'successfully_returned' && (
                <form onSubmit={handleSubmitAnswers} className="space-y-4">
                  {match.verificationQuestions.map((q, index) => (
                    <div key={q.id}>
                      <label
                        htmlFor={`verify-q-${q.id}`}
                        className="block text-sm font-medium text-[#1E2421] mb-1"
                      >
                        Question {index + 1}: {q.prompt}
                      </label>
                      {q.hint && (
                        <p className="text-xs text-[#555E59] mb-1.5">{q.hint}</p>
                      )}
                      <input
                        id={`verify-q-${q.id}`}
                        type="text"
                        value={answers[q.id] || ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Enter private identifying answer..."
                        className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
                      />
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={loadingAction === 'submit'}
                      className="px-4 py-2 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
                    >
                      {loadingAction === 'submit'
                        ? 'Evaluating Answers...'
                        : 'Submit Ownership Answers'}
                    </button>
                  </div>
                </form>
              )}

            {match.verificationEvaluation && (
              <div
                className={`p-4 rounded-lg border text-sm ${
                  match.verificationEvaluation.status === 'passed'
                    ? 'bg-[#ECF3EE] border-[#C3DAC9] text-[#173D32]'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold">
                    Evaluation Result:{' '}
                    {match.verificationEvaluation.status === 'passed'
                      ? 'Passed'
                      : 'Manual Human Review Required'}
                  </span>
                  <span className="font-mono text-xs tabular-nums">
                    Alignment: {match.verificationEvaluation.score}% ·{' '}
                    {match.verificationEvaluation.evaluatedBy === 'gemini_ai'
                      ? 'Gemini AI'
                      : 'Rule-Assisted Demo'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed">
                  {match.verificationEvaluation.rationale}
                </p>
              </div>
            )}
          </div>

          {/* Step 2: Recovery Arrangement & Mandatory Human Confirmation */}
          <div className="border border-[#E5DFD2] rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#1E2421] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#173D32]" />
              Recovery Coordination &amp; Human Confirmation (Recovery Agent)
            </h3>

            {match.recoveryStatus === 'successfully_returned' ? (
              <div className="bg-[#ECF3EE] border border-[#C3DAC9] rounded-lg p-4 text-sm text-[#173D32] flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#173D32] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Successfully Returned (Human Confirmed)</p>
                  <p className="text-xs mt-1">
                    Confirmed by {match.humanConfirmedBy || 'Authorized Reviewer'} on{' '}
                    {match.humanConfirmedAt
                      ? new Date(match.humanConfirmedAt).toLocaleString()
                      : 'record'}.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {match.verificationStatus === 'passed' &&
                  match.recoveryStatus !== 'recovery_arranged' && (
                    <button
                      type="button"
                      onClick={handleArrangeRecovery}
                      disabled={loadingAction === 'arrange'}
                      className="px-4 py-2 text-xs font-semibold text-[#173D32] bg-[#DCE9DF] hover:bg-[#C3DAC9] border border-[#C3DAC9] rounded-lg transition-colors cursor-pointer"
                    >
                      {loadingAction === 'arrange'
                        ? 'Updating...'
                        : 'Arrange Safe Handover & Unlock Contact Coordination'}
                    </button>
                  )}

                {match.recoveryCoordination && (
                  <div className="bg-[#ECF3EE] border border-[#C3DAC9] rounded-lg p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#173D32]">
                      Unlocked Handover Contact Coordination
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#1E2421]">
                      <div className="bg-white border border-[#DCE9DF] rounded-md p-3">
                        <p className="text-[#555E59] mb-0.5">Owner</p>
                        <p className="font-semibold">{match.recoveryCoordination.ownerName}</p>
                        <p className="font-mono text-[#173D32] mt-0.5 break-all">
                          {match.recoveryCoordination.ownerContact}
                        </p>
                      </div>
                      <div className="bg-white border border-[#DCE9DF] rounded-md p-3">
                        <p className="text-[#555E59] mb-0.5">Finder / Desk</p>
                        <p className="font-semibold">{match.recoveryCoordination.finderName}</p>
                        <p className="font-mono text-[#173D32] mt-0.5 break-all">
                          {match.recoveryCoordination.finderContact}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {match.verificationStatus === 'pending' ? (
                  <p className="text-xs text-[#555E59]">
                    Submit ownership verification answers first. Contact coordination and human handover confirmation unlock once verification passes.
                  </p>
                ) : match.verificationStatus === 'manual_review' ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-3 text-xs text-amber-950">
                    <p className="font-semibold">
                      Contact Coordination Locked — Escalated for Manual Review
                    </p>
                    <p className="leading-relaxed">
                      Submitted verification answers did not clear automated verification. Private contact details remain hidden until the finder/custodian or an administrator completes manual review.
                    </p>
                    {canCustodianApprove && (
                      <div className="pt-2 border-t border-amber-200 space-y-2.5">
                        <input
                          type="text"
                          value={custodianNote}
                          onChange={(e) => setCustodianNote(e.target.value)}
                          placeholder="Optional custodian review note (e.g., checked serial number at desk)"
                          className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg text-[#1E2421] focus:outline-none focus:ring-2 focus:ring-[#173D32]"
                        />
                        <button
                          type="button"
                          onClick={handleManualApprove}
                          disabled={loadingAction === 'approve'}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
                        >
                          {loadingAction === 'approve'
                            ? 'Approving...'
                            : 'Approve Ownership After Manual Review'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg p-4 space-y-3">
                    <p className="text-xs text-[#1E2421] font-medium">
                      Mandatory Human Confirmation Gate
                    </p>
                    <div>
                      <label
                        htmlFor="confirmerName"
                        className="block text-xs font-medium text-[#1E2421] mb-1"
                      >
                        Confirming Person / Desk Representative
                      </label>
                      <input
                        id="confirmerName"
                        type="text"
                        value={confirmerName}
                        onChange={(e) => setConfirmerName(e.target.value)}
                        placeholder="e.g., Maya Lin / SFO Concierge Desk"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32]"
                      />
                    </div>
                    <label className="flex items-start gap-2.5 text-xs text-[#1E2421] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={humanAck}
                        onChange={(e) => setHumanAck(e.target.checked)}
                        className="mt-0.5 rounded border-[#E5DFD2] text-[#173D32] focus:ring-[#173D32]"
                      />
                      <span>
                        I confirm that physical ownership was verified in person and the item has been returned to its rightful owner.
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={handleConfirmHumanReturn}
                      disabled={loadingAction === 'confirm'}
                      className="px-4 py-2.5 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-lg transition-colors cursor-pointer"
                    >
                      {loadingAction === 'confirm'
                        ? 'Confirming...'
                        : 'Confirm Handover & Mark Successfully Returned'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
