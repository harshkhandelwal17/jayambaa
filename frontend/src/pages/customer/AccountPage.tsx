import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, LogOut, Trash2, ArrowRight, Star, Lock } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';

export const AccountPage: React.FC = () => {
  const { user, setUser } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [pwdMsg, setPwdMsg] = React.useState('');

  const { data: tplData } = useQuery({
    queryKey: ['templates'],
    queryFn: () =>
      apiFetch<{
        templates: Array<{ _id: string; name: string; kind: 'TEMPLATE' | 'FAVORITE_ITEM'; items: unknown[]; createdAt: string }>;
      }>('/templates'),
  });

  const loadTemplateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/templates/${id}/load-to-draft`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['draft'] });
      navigate('/order');
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['templates'] }),
  });

  const changePwdMutation = useMutation({
    mutationFn: () =>
      apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      setPwdMsg('Password changed! Redirecting to login...');
      setTimeout(() => {
        setUser(null);
        queryClient.clear();
        navigate('/login', { replace: true });
      }, 1000);
    },
  });

  const handleLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  const c = user?.customer;
  const templates = tplData?.templates || [];

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-[#17212B]">{c?.companyName || user?.name}</h1>
            <p className="text-xs font-semibold text-[#287A38]">{c?.customerCode || user?.identifier}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] px-4 rounded-xl border border-red-200 text-red-700 font-semibold text-sm flex items-center gap-1.5 hover:bg-red-50"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>

        {c && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E4E7EC] text-xs sm:text-sm text-gray-700">
            <div>
              <span className="block text-xs text-gray-400">Contact Person</span>
              <strong>{c.contactName}</strong>
            </div>
            <div>
              <span className="block text-xs text-gray-400">Mobile</span>
              <strong>{c.mobile}</strong>
            </div>
            <div>
              <span className="block text-xs text-gray-400">Delivery Address</span>
              <span>{c.deliveryAddress}, {c.city}, {c.state}</span>
            </div>
            <div>
              <span className="block text-xs text-gray-400">GST Number</span>
              <span>{c.gstNumber || 'Not registered'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Favorites & Templates */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-bold text-[#17212B] flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-[#F58220]" /> Saved Templates & Favorites
        </h2>
        {!templates.length ? (
          <p className="text-xs text-gray-500">Tap Favorite on any product or Save Template in your basket for 1-tap loading.</p>
        ) : (
          <div className="space-y-2">
            {templates.map((tpl) => (
              <div key={tpl._id} className="p-3 rounded-xl border border-[#E4E7EC] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {tpl.kind === 'FAVORITE_ITEM' ? (
                    <Star className="w-4 h-4 text-[#F58220] fill-[#F58220] shrink-0" />
                  ) : (
                    <Bookmark className="w-4 h-4 text-[#287A38] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#17212B] truncate">{tpl.name}</p>
                    <p className="text-xs text-gray-500">{tpl.items.length} item(s)</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadTemplateMutation.mutate(tpl._id)}
                    className="min-h-[40px] px-3 rounded-lg bg-[#287A38] text-white text-xs font-bold flex items-center gap-1"
                  >
                    Load <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTemplateMutation.mutate(tpl._id)}
                    aria-label="Delete template"
                    className="min-h-[40px] px-2.5 rounded-lg border border-red-200 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Change Password */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-bold text-[#17212B] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#287A38]" /> Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="password"
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
          <input
            type="password"
            placeholder="New password (min 6)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
          <button
            type="button"
            disabled={!currentPassword || newPassword.length < 6 || changePwdMutation.isPending}
            onClick={() => changePwdMutation.mutate()}
            className="min-h-[44px] px-4 rounded-xl bg-[#17212B] text-white text-sm font-bold disabled:opacity-50"
          >
            Update Password
          </button>
        </div>
        {changePwdMutation.isError && (
          <p className="text-xs text-red-600">{(changePwdMutation.error as Error).message}</p>
        )}
        {pwdMsg && <p className="text-xs font-semibold text-[#287A38]">{pwdMsg}</p>}
      </div>
    </div>
  );
};
