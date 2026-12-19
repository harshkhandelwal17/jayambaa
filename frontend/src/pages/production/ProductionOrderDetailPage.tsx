import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Printer } from 'lucide-react';
import { apiFetch, apiUrl, printPdfUrl } from '../../lib/api';
import { StatusBadge, StatusFlowGraphic } from '../../components/StatusBadge';
import { AccessoryIcon, BottlePreview, CapOptionGraphic, CapSwatchPhoto } from '../../components/BottlePreview';

const CAP_HEX_MAP: Record<string, string> = {
  'dark blue': '#153E7E',
  'light blue': '#3B9AD9',
  'dark green': '#185A2A',
  'light green': '#49B649',
  purple: '#6D3B8E',
  black: '#1F2429',
  red: '#D92D20',
  orange: '#F58220',
  'golden yellow': '#EAAA08',
  white: '#F4F6F8',
};

function capHex(name?: string): string {
  if (!name) return '#287A38';
  return CAP_HEX_MAP[name.trim().toLowerCase()] || '#287A38';
}

interface JobDetail {
  _id: string;
  orderNumber: string;
  revisionNumber: number;
  superseded: boolean;
  customerReference: string;
  customerCode: string;
  priority: string;
  status: string;
  productionInstructions: string;
  approvedAt: string;
  approvedByName: string;
  acknowledgedAt?: string;
  staffNotes?: string;
  items: Array<{
    lineId: string;
    productName: string;
    modelCode: string;
    sku: string;
    productImage?: string;
    capacityLabel: string;
    bodyColour: string;
    capRequired: boolean;
    capTypeName?: string;
    capColourName?: string;
    secondaryCapColourName?: string;
    includedComponents: string[];
    accessories: Array<{ label: string; quantity: number }>;
    packingInfo: string;
    targetQuantity: number;
    completedQuantity: number;
  }>;
}

export const ProductionOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['production-job', id],
    queryFn: () => apiFetch<{ job: JobDetail }>(`/production/jobs/${id}`),
  });

  const job = data?.job;
  const [completedMap, setCompletedMap] = React.useState<Record<string, number>>({});
  const [staffNotes, setStaffNotes] = React.useState('');
  const [toastMsg, setToastMsg] = React.useState('');

  React.useEffect(() => {
    if (job) {
      const m: Record<string, number> = {};
      job.items.forEach((i) => {
        m[i.lineId] = i.completedQuantity;
      });
      setCompletedMap(m);
      setStaffNotes(job.staffNotes || '');
    }
  }, [job]);

  const ackMutation = useMutation({
    mutationFn: () => apiFetch(`/production/jobs/${id}/acknowledge`, { method: 'POST' }),
    onSuccess: () => {
      setToastMsg('Job instructions acknowledged!');
      setTimeout(() => setToastMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['production-job', id] });
      queryClient.invalidateQueries({ queryKey: ['production-jobs'] });
    },
  });

  const progressMutation = useMutation({
    mutationFn: (status: 'IN_PROGRESS' | 'PARTIAL' | 'COMPLETED') =>
      apiFetch(`/production/jobs/${id}/progress`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          staffNotes,
          itemProgress: Object.entries(completedMap).map(([lineId, completedQuantity]) => ({
            lineId,
            completedQuantity: status === 'COMPLETED'
              ? job?.items.find((i) => i.lineId === lineId)?.targetQuantity ?? completedQuantity
              : completedQuantity,
          })),
        }),
      }),
    onSuccess: (_res, status) => {
      setToastMsg(`Production updated: ${status.replace(/_/g, ' ')}`);
      setTimeout(() => setToastMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['production-job', id] });
      queryClient.invalidateQueries({ queryKey: ['production-jobs'] });
    },
  });

  if (isLoading) return <div className="p-6 text-sm text-gray-500">Loading job sheet...</div>;
  if (!job) return <div className="p-6 text-sm text-red-600">Production job not found.</div>;

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => navigate('/production/orders')} className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-bold text-[#185A2A]">
        <ArrowLeft className="w-4 h-4" /> Back to Production Schedule
      </button>

      {job.superseded && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold">
          SUPERSEDED REVISION — Refer to the newest revision of {job.orderNumber} before manufacturing!
        </div>
      )}

      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-[#17212B]">
              {job.orderNumber} (Revision R{job.revisionNumber})
            </h1>
            <StatusBadge status={job.status} />
          </div>
          <p className="text-xs text-gray-600">
            Ref: <strong>{job.customerReference}</strong> ({job.customerCode}) · Approved by {job.approvedByName}
          </p>
          <StatusFlowGraphic status={job.status} showLabels={true} />
        </div>

        <div className="flex flex-wrap gap-2">
          {!job.acknowledgedAt && !job.superseded && (
            <button
              type="button"
              onClick={() => ackMutation.mutate()}
              className="min-h-[44px] px-4 rounded-xl bg-[#F58220] text-white font-bold text-sm inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" /> Acknowledge Instructions
            </button>
          )}
          <button
            type="button"
            onClick={() => printPdfUrl(`/api/v1/production/jobs/${job._id}/pdf`)}
            className="min-h-[44px] px-4 rounded-xl border border-[#287A38] text-[#185A2A] font-bold text-sm inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Print Job Sheet
          </button>
          <a
            href={apiUrl(`/production/jobs/${job._id}/pdf`)}
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E4E7EC] text-gray-700 font-semibold text-sm inline-flex items-center gap-1.5"
          >
            PDF
          </a>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#EDF5EF] border border-[#287A38] text-xs font-bold text-[#185A2A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toastMsg}
        </div>
      )}

      {(ackMutation.isError || progressMutation.isError) && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
          {((ackMutation.error || progressMutation.error) as Error).message}
        </div>
      )}

      {job.productionInstructions && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-sm text-amber-900">
          <strong>Production Note:</strong> {job.productionInstructions}
        </div>
      )}

      {/* Visual Item Cards */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl divide-y divide-[#E4E7EC]">
        {job.items.map((item) => (
          <div key={item.lineId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-24 h-24 rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                <BottlePreview
                  imageUrl={item.productImage}
                  productName={item.productName}
                  bodyColour={item.bodyColour}
                  capColourHex={capHex(item.capColourName)}
                  capRequired={item.capRequired}
                  secondaryCapHex={item.secondaryCapColourName ? capHex(item.secondaryCapColourName) : undefined}
                />
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="text-base font-extrabold text-[#17212B]">
                  {item.productName} · {item.capacityLabel}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-700">
                  <span className="px-2.5 py-1 rounded-lg bg-gray-100 font-bold">Body: {item.bodyColour}</span>
                  {item.capRequired ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDF5EF] font-bold text-[#185A2A]">
                      <CapSwatchPhoto name={item.capColourName || 'Cap'} hex={capHex(item.capColourName)} className="w-5 h-5" />
                      Cap: {item.capColourName}
                      {item.secondaryCapColourName ? ` / 2nd: ${item.secondaryCapColourName}` : ''}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 text-[#C45E08] font-bold">
                      <CapOptionGraphic withCap={false} />
                      Without Cap
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500">
                  Included: {item.includedComponents.join(', ') || 'None'} · {item.packingInfo}
                </p>
                {item.accessories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {item.accessories.map((a, aIdx) => (
                      <span
                        key={aIdx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-xs font-bold text-[#185A2A]"
                      >
                        <span className="w-5 h-5 flex items-center justify-center [&>svg]:w-5 [&>svg]:h-5">
                          <AccessoryIcon code={a.label} />
                        </span>
                        {a.label}: {a.quantity.toLocaleString('en-IN')} pcs
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <div className="text-right">
                <span className="block text-[11px] font-bold uppercase text-gray-500">Done / Target</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <input
                    type="number"
                    min={0}
                    max={item.targetQuantity}
                    disabled={job.superseded}
                    value={completedMap[item.lineId] ?? 0}
                    onChange={(e) =>
                      setCompletedMap({
                        ...completedMap,
                        [item.lineId]: Math.max(0, Math.min(item.targetQuantity, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-24 min-h-[42px] px-2 rounded-lg border border-[#E4E7EC] text-sm font-extrabold text-right tabular-nums"
                  />
                  <span className="text-sm font-extrabold text-[#185A2A] tabular-nums">
                    / {item.targetQuantity.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
              {!job.superseded && (
                <div className="flex items-center gap-1">
                  {[100, 250].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      onClick={() =>
                        setCompletedMap({
                          ...completedMap,
                          [item.lineId]: Math.min(item.targetQuantity, (completedMap[item.lineId] ?? 0) + inc),
                        })
                      }
                      className="min-h-[30px] px-2 rounded-lg border border-[#E4E7EC] bg-[#F7F8FA] hover:border-[#287A38] text-[11px] font-bold text-[#17212B]"
                    >
                      +{inc}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setCompletedMap({
                        ...completedMap,
                        [item.lineId]: item.targetQuantity,
                      })
                    }
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#EDF5EF] border border-[#287A38]/40 text-[11px] font-bold text-[#185A2A]"
                  >
                    100%
                  </button>
                </div>
              )}
              <div className="w-40 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#287A38] transition-all"
                  style={{
                    width: `${
                      item.targetQuantity > 0
                        ? Math.min(100, Math.round(((completedMap[item.lineId] ?? 0) / item.targetQuantity) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {!job.superseded && (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
          <input
            type="text"
            value={staffNotes}
            onChange={(e) => setStaffNotes(e.target.value)}
            placeholder="Shift / machine production notes..."
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => progressMutation.mutate('IN_PROGRESS')}
              className="min-h-[46px] px-4 rounded-xl bg-orange-600 text-white font-bold text-sm"
            >
              Start / Update Production
            </button>
            <button
              type="button"
              onClick={() => progressMutation.mutate('PARTIAL')}
              className="min-h-[46px] px-4 rounded-xl border border-amber-400 bg-amber-50 text-amber-900 font-bold text-sm"
            >
              Save Partial Completion
            </button>
            <button
              type="button"
              onClick={() => progressMutation.mutate('COMPLETED')}
              className="min-h-[46px] px-5 rounded-xl bg-[#287A38] text-white font-bold text-sm"
            >
              Mark Production Complete
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
