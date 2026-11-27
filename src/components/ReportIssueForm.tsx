import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Sparkles } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { PUNE_AREAS, REPORT_CATEGORY_META } from '../data/puneSeedData';
import type { ReportCategory } from '../types/citypulse';
import { LiveCityMap } from './LiveCityMap';

export function ReportIssueForm() {
  const { firebaseUser, selectedArea, setAuthModalOpen, submitReport, setActiveView } =
    useCityPulse();

  const initialAreaObj = PUNE_AREAS.find((a) => a.name === selectedArea) || PUNE_AREAS[0];

  const [category, setCategory] = useState<ReportCategory>('pothole');
  const [description, setDescription] = useState('');
  const [area, setArea] = useState(initialAreaObj.name);
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialAreaObj.lat,
    lng: initialAreaObj.lng,
  });

  // Photo & AI classification state
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [aiResult, setAiResult] = useState<{
    predictedCategory: string;
    srsClass: string;
    confidence: number;
    severity: string;
    observation: string;
    model: string;
  } | null>(null);
  const [aiError, setAiError] = useState('');
  const [aiConfirmedByUser, setAiConfirmedByUser] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdReportId, setCreatedReportId] = useState('');

  const handleAreaChange = (newArea: string) => {
    setArea(newArea);
    const found = PUNE_AREAS.find((a) => a.name === newArea);
    if (found) {
      setCoords({ lat: found.lat, lng: found.lng });
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAiError('');
    setAiResult(null);
    setAiConfirmedByUser(false);
    setSubmitError('');

    if (file.size > 4 * 1024 * 1024) {
      setSubmitError('Please select an image smaller than 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPhotoPreview(dataUrl);

      if (!firebaseUser) {
        setAiError('Sign in to upload the photo and run AI problem detection.');
        return;
      }

      const idToken = await firebaseUser.getIdToken();

      // 1. Upload image to server storage
      setUploading(true);
      try {
        const upRes = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ imageBase64: dataUrl }),
        });
        const upJson = (await upRes.json()) as { imageUrl?: string; error?: string };
        if (upRes.ok && upJson.imageUrl) {
          setUploadedImageUrl(upJson.imageUrl);
        } else {
          setSubmitError(upJson.error || 'Photo upload failed.');
        }
      } catch {
        setSubmitError('Could not upload photo to storage server.');
      } finally {
        setUploading(false);
      }

      // 2. Run server-side Gemini Vision classification (AI-01..AI-06)
      setClassifying(true);
      try {
        const aiRes = await fetch('/api/ai/classify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ imageBase64: dataUrl }),
        });
        const aiJson = (await aiRes.json()) as {
          available?: boolean;
          category?: ReportCategory;
          srsClass?: string;
          confidence?: number | null;
          severity?: string;
          observation?: string;
          model?: string;
          error?: string;
        };

        if (aiRes.ok && aiJson.available && aiJson.category) {
          setAiResult({
            predictedCategory: aiJson.category,
            srsClass: aiJson.srsClass || 'Other',
            confidence: typeof aiJson.confidence === 'number' ? aiJson.confidence : -1,
            severity: aiJson.severity || 'Medium',
            observation: aiJson.observation || '',
            model: aiJson.model || 'gemini-4-hydrogen',
          });
          setCategory(aiJson.category);
          setAiConfirmedByUser(true);
        } else {
          setAiError(
            aiJson.error ||
              'AI image classification unavailable. You can choose the category manually and submit.'
          );
        }
      } catch {
        setAiError('AI classifier unreachable. Manual category selection remains available.');
      } finally {
        setClassifying(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (description.trim().length < 8) {
      setSubmitError('Please enter a clear description (at least 8 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const reportId = await submitReport({
        category,
        description,
        imageUrl: uploadedImageUrl,
        latitude: coords.lat,
        longitude: coords.lng,
        area,
        address: address.trim() || `${area}, Pune`,
        aiPredictedCategory: aiResult?.predictedCategory || '',
        aiConfidence: aiResult ? aiResult.confidence : -1,
        aiModel: aiResult ? aiResult.model : 'Manual',
        aiConfirmedByUser: aiResult ? aiResult.predictedCategory === category && aiConfirmedByUser : false,
      });
      setCreatedReportId(reportId);
      setDescription('');
      setAddress('');
      setPhotoPreview('');
      setUploadedImageUrl('');
      setAiResult(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdReportId) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-3 text-emerald-700">
          <CheckCircle2 className="w-6 h-6 shrink-0" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Civic Report Submitted (#{createdReportId})
          </h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your report has been saved to Firestore and is now live on the Pune City Map and the
          Municipal Admin Dashboard. You will receive an in-app notification as its status moves
          from Reported → Assigned → In Progress → Resolved.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => setActiveView('my-reports')}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
          >
            Track Report #{createdReportId}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('map')}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            View on Pune Map
          </button>
          <button
            type="button"
            onClick={() => setCreatedReportId('')}
            className="px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            Submit Another Report
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Report Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Report a Civic Problem in Pune
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Upload a photo for AI detection or select a category and pin the location on the map.
          </p>
        </div>

        {!firebaseUser && (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
            <span className="text-xs text-slate-700">
              Sign in required to submit persistent reports and run AI photo detection.
            </span>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg shrink-0"
            >
              Sign In
            </button>
          </div>
        )}

        {/* Photo Upload & AI Classification */}
        <div className="space-y-2.5">
          <label className="block text-xs font-medium text-slate-700">
            Problem Photo (Optional · Enables AI Detection)
          </label>
          <label className="flex flex-col items-center justify-center border border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-4 cursor-pointer bg-slate-50 transition-colors">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handlePhotoSelect(e)}
              className="hidden"
            />
            {photoPreview ? (
              <img
                src={photoPreview}
                alt="Uploaded civic issue preview"
                className="max-h-48 rounded-lg object-cover"
              />
            ) : (
              <div className="text-center space-y-1.5 py-2">
                <ImagePlus className="w-6 h-6 text-slate-400 mx-auto" />
                <div className="text-xs font-medium text-slate-700">
                  Click to upload JPEG, PNG, or WebP (max 4 MB)
                </div>
                <div className="text-[11px] text-slate-500">
                  Classifies Pothole, Garbage accumulation, Broken streetlight, or Other
                </div>
              </div>
            )}
          </label>

          {(uploading || classifying) && (
            <div className="flex items-center gap-2 text-xs text-blue-700">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                {uploading ? 'Uploading photo securely...' : 'Running Gemini Vision civic classifier...'}
              </span>
            </div>
          )}

          {aiResult && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  Detected: {aiResult.srsClass}
                  {aiResult.confidence >= 0 ? ` (${aiResult.confidence}%)` : ''}
                </span>
                <span className="text-[11px] font-mono text-slate-500">{aiResult.model}</span>
              </div>
              {aiResult.observation && (
                <p className="text-xs text-slate-600">{aiResult.observation}</p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCategory(aiResult.predictedCategory as ReportCategory);
                    setAiConfirmedByUser(true);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border ${
                    aiConfirmedByUser && category === aiResult.predictedCategory
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Confirm Prediction
                </button>
                <span className="text-[11px] text-slate-500">
                  Or select a different category below to correct it.
                </span>
              </div>
            </div>
          )}

          {aiError && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}
        </div>

        {/* Category */}
        <div>
          <label htmlFor="report-category" className="block text-xs font-medium text-slate-700 mb-1">
            Problem Category
          </label>
          <select
            id="report-category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as ReportCategory);
              if (aiResult && e.target.value !== aiResult.predictedCategory) {
                setAiConfirmedByUser(false);
              }
            }}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {Object.entries(REPORT_CATEGORY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>

        {/* Area & Address */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="report-area" className="block text-xs font-medium text-slate-700 mb-1">
              Pune Locality
            </label>
            <select
              id="report-area"
              value={area}
              onChange={(e) => handleAreaChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {PUNE_AREAS.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-address" className="block text-xs font-medium text-slate-700 mb-1">
              Landmark / Street Name
            </label>
            <input
              id="report-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. Near Katraj Dairy Gate"
              maxLength={180}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="report-desc" className="block text-xs font-medium text-slate-700 mb-1">
            Description
          </label>
          <textarea
            id="report-desc"
            required
            rows={3}
            minLength={8}
            maxLength={900}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the issue severity, lane blockage, or safety risk..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* Coordinates Readout */}
        <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
          <span>Selected Pin Coordinates</span>
          <span className="font-mono tabular-nums text-slate-700">
            {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
          </span>
        </div>

        {submitError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
            {submitError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || uploading}
          className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors"
        >
          {submitting ? 'Submitting Report...' : 'Submit Civic Report'}
        </button>
      </form>

      {/* Right: Interactive Map Pin Picker */}
      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Pin Exact Location on Pune Map
          </h3>
          <p className="text-xs text-slate-500">
            Your pin updates coordinates and maps the nearest Pune locality automatically.
          </p>
        </div>
        <LiveCityMap
          pickerMode
          pickedCoords={coords}
          onPickLocation={(lat, lng, nearest) => {
            setCoords({ lat, lng });
            setArea(nearest);
          }}
          heightClass="h-[460px]"
        />
      </div>
    </div>
  );
}
