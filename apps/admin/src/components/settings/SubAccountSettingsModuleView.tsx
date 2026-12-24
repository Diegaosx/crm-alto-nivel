import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CUSTOM_FIELD_SCOPES,
  CrmBusinessProfileSettings,
  CrmCustomFieldDef,
  CrmCustomObjectDef,
  CrmCustomValueDef,
  CrmExternalTrackingConfig,
  CrmIntegrationItem,
  CrmLabFlag,
  CrmPrivateTokenView,
  CrmScoringProfile,
  CrmTagDef,
  CustomFieldScopeKey,
  EXTERNAL_TRACKING_TABS,
  ExternalTrackingTabKey,
  Locale,
  PHONE_SYSTEM_SUB_TABS,
  PhoneSystemSubTabKey,
  SubAccountSettingsKey,
  getCrmS12Translations,
} from '@kore-base/shared';
import { CheckCircle2, Copy, KeyRound, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../api';

interface SubAccountSettingsModuleViewProps {
  token: string;
  locationId: string;
  locale: Locale;
  settingKey: SubAccountSettingsKey;
  onOpenBrandBoards?: () => void;
}

export const SubAccountSettingsModuleView: React.FC<SubAccountSettingsModuleViewProps> = ({
  token,
  locationId,
  locale,
  settingKey,
  onOpenBrandBoards,
}) => {
  const t = useMemo(() => getCrmS12Translations(locale), [locale]);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [profile, setProfile] = useState<CrmBusinessProfileSettings | null>(null);
  const [services, setServices] = useState<{
    emailServices?: { provider: string; dedicatedDomain: string; spfValid: boolean; dkimValid: boolean; dmarcValid: boolean };
    phoneSystem?: { activeNumber: string; a2pStatus: string; recordingEnabled: boolean; callTimeoutSec: number };
    whatsapp?: { subscribed: boolean; phoneNumber: string; qualityTier: string; templatesCount: number };
  }>({});
  const [phoneTab, setPhoneTab] = useState<PhoneSystemSubTabKey>('phone_numbers');
  const [objects, setObjects] = useState<CrmCustomObjectDef[]>([]);
  const [newObjSingular, setNewObjSingular] = useState('');
  const [newObjPlural, setNewObjPlural] = useState('');

  const [fieldScope, setFieldScope] = useState<CustomFieldScopeKey>('all');
  const [fieldCounts, setFieldCounts] = useState({ all: 0, contact: 0, opportunity: 0, company: 0 });
  const [fields, setFields] = useState<CrmCustomFieldDef[]>([]);
  const [newFieldName, setNewFieldName] = useState('');

  const [customValues, setCustomValues] = useState<CrmCustomValueDef[]>([]);
  const [newValName, setNewValName] = useState('');
  const [newValValue, setNewValValue] = useState('');

  const [scoring, setScoring] = useState<CrmScoringProfile[]>([]);
  const [newRuleAction, setNewRuleAction] = useState('');
  const [newRulePoints, setNewRulePoints] = useState(5);

  const [tags, setTags] = useState<CrmTagDef[]>([]);
  const [newTagName, setNewTagName] = useState('');

  const [tracking, setTracking] = useState<CrmExternalTrackingConfig | null>(null);
  const [trackingTab, setTrackingTab] = useState<ExternalTrackingTabKey>('installation');

  const [integrations, setIntegrations] = useState<CrmIntegrationItem[]>([]);
  const [labs, setLabs] = useState<CrmLabFlag[]>([]);
  const [tokens, setTokens] = useState<CrmPrivateTokenView[]>([]);
  const [newTokenName, setNewTokenName] = useState('');
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; action: string; actorEmail: string; resource: string; createdAt: string }>>([]);

  const apiBase = `/api/v1/locations/${encodeURIComponent(locationId)}/settings-v2`;
  const headers = useMemo(
    () => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    [token]
  );

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const load = async () => {
      if (settingKey === 'business_profile') {
        const res = await apiFetch(`${apiBase}/business-profile`, { headers });
        if (res.ok) setProfile(((await res.json()) as { profile: CrmBusinessProfileSettings }).profile);
      } else if (['email_services', 'phone_system', 'whatsapp'].includes(settingKey)) {
        const res = await apiFetch(`${apiBase}/services`, { headers });
        if (res.ok) setServices((await res.json()) as typeof services);
      } else if (settingKey === 'objects') {
        const res = await apiFetch(`${apiBase}/objects`, { headers });
        if (res.ok) setObjects(((await res.json()) as { objects: CrmCustomObjectDef[] }).objects);
      } else if (settingKey === 'custom_fields') {
        const res = await apiFetch(`${apiBase}/custom-fields`, { headers });
        if (res.ok) {
          const d = (await res.json()) as { counts: typeof fieldCounts; fields: CrmCustomFieldDef[] };
          setFieldCounts(d.counts);
          setFields(d.fields);
        }
      } else if (settingKey === 'custom_values') {
        const res = await apiFetch(`${apiBase}/custom-values`, { headers });
        if (res.ok) setCustomValues(((await res.json()) as { values: CrmCustomValueDef[] }).values);
      } else if (settingKey === 'manage_scoring') {
        const res = await apiFetch(`${apiBase}/scoring`, { headers });
        if (res.ok) setScoring(((await res.json()) as { profiles: CrmScoringProfile[] }).profiles);
      } else if (settingKey === 'tags') {
        const res = await apiFetch(`${apiBase}/tags`, { headers });
        if (res.ok) setTags(((await res.json()) as { tags: CrmTagDef[] }).tags);
      } else if (settingKey === 'external_tracking') {
        const res = await apiFetch(`${apiBase}/external-tracking`, { headers });
        if (res.ok) setTracking(((await res.json()) as { tracking: CrmExternalTrackingConfig }).tracking);
      } else if (settingKey === 'integrations') {
        const res = await apiFetch(`${apiBase}/integrations`, { headers });
        if (res.ok) setIntegrations(((await res.json()) as { integrations: CrmIntegrationItem[] }).integrations);
      } else if (settingKey === 'labs') {
        const res = await apiFetch(`${apiBase}/labs`, { headers });
        if (res.ok) setLabs(((await res.json()) as { labs: CrmLabFlag[] }).labs);
      } else if (settingKey === 'private_integrations') {
        const res = await apiFetch(`${apiBase}/private-tokens`, { headers });
        if (res.ok) setTokens(((await res.json()) as { tokens: CrmPrivateTokenView[] }).tokens);
      } else if (settingKey === 'audit_logs') {
        const res = await apiFetch(`${apiBase}/audit-logs`, { headers });
        if (res.ok) setAuditLogs(((await res.json()) as { logs: typeof auditLogs }).logs);
      }
    };
    void load();
  }, [apiBase, headers, settingKey]);

  const filteredFields = useMemo(
    () => (fieldScope === 'all' ? fields : fields.filter((f) => f.scope === fieldScope)),
    [fields, fieldScope]
  );

  return (
    <div className="space-y-4 text-xs">
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg font-semibold shadow-lg ${
            toast.kind === 'ok' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {settingKey === 'business_profile' && profile && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Business Profile</h2>
            <span className="font-mono text-[11px] bg-slate-100 px-2 py-1 rounded">
              ID: {profile.locationId}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Friendly Business Name</span>
              <input
                type="text"
                value={profile.friendlyName}
                onChange={(e) => setProfile({ ...profile, friendlyName: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Legal Business Name</span>
              <input
                type="text"
                value={profile.legalName}
                onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Branded Domain</span>
              <input
                type="text"
                value={profile.brandedDomain}
                onChange={(e) => setProfile({ ...profile, brandedDomain: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Missed Call Text Back</span>
              <input
                type="text"
                value={profile.missedCallTextBackMessage}
                onChange={(e) => setProfile({ ...profile, missedCallTextBackMessage: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            {(
              [
                ['allowDuplicateContact', 'Allow Duplicate Contact'],
                ['allowDuplicateOpportunity', 'Allow Duplicate Opportunity'],
                ['makeSmsCompliant', 'Make SMS Compliant (STOP opt-out)'],
                ['makeEmailCompliant', 'Make Email Compliant (Unsubscribe link)'],
                ['missedCallTextBackEnabled', 'Enable Missed Call Text Back'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile[k]}
                  onChange={(e) => setProfile({ ...profile, [k]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await apiFetch(`${apiBase}/business-profile`, {
                method: 'PUT',
                headers,
                body: JSON.stringify(profile),
              });
              if (res.ok) showToast('ok', 'Business profile saved');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            {t.labels.saveChanges}
          </button>
        </div>
      )}

      {settingKey === 'billing' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-medium">
            Only Visible to You — Do not add your own agency card to client sub-accounts.
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="border border-slate-200 rounded-lg p-4">
              <div className="text-slate-500">Wallet Credits</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">$17.00</div>
            </div>
            <div className="border border-slate-200 rounded-lg p-4">
              <div className="text-slate-500">Auto-Recharge</div>
              <div className="text-sm font-bold text-emerald-600 mt-2">When below $10, recharge $25</div>
            </div>
            <div className="border border-slate-200 rounded-lg p-4">
              <div className="text-slate-500">Payment Method</div>
              <div className="text-sm font-bold text-slate-700 mt-2">Not Added</div>
            </div>
          </div>
        </div>
      )}

      {settingKey === 'email_services' && services.emailServices && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Email Services & Dedicated Domain</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Active Provider</div>
              <div className="font-bold text-slate-900 mt-1">{services.emailServices.provider}</div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Dedicated Sending Domain</div>
              <div className="font-mono font-bold text-slate-900 mt-1">{services.emailServices.dedicatedDomain}</div>
            </div>
          </div>
          <div className="flex gap-2">
            {(['SPF', 'DKIM', 'DMARC'] as const).map((rec) => {
              const valid =
                rec === 'SPF'
                  ? services.emailServices!.spfValid
                  : rec === 'DKIM'
                  ? services.emailServices!.dkimValid
                  : services.emailServices!.dmarcValid;
              return (
                <span
                  key={rec}
                  className={`px-3 py-1 rounded-full font-semibold ${
                    valid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {rec}: {valid ? 'Verified' : 'Pending'}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {settingKey === 'phone_system' && services.phoneSystem && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2">
            {PHONE_SYSTEM_SUB_TABS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPhoneTab(k)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  phoneTab === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.phoneSubTabs[k]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Active Number</div>
              <div className="font-mono font-bold text-slate-900 mt-1">{services.phoneSystem.activeNumber}</div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">A2P 10DLC / Trust Center</div>
              <div className="font-bold text-emerald-600 mt-1">{services.phoneSystem.a2pStatus}</div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">Recording / Timeout</div>
              <div className="font-bold text-slate-900 mt-1">
                {services.phoneSystem.recordingEnabled ? 'Enabled' : 'Disabled'} | {services.phoneSystem.callTimeoutSec}s
              </div>
            </div>
          </div>
        </div>
      )}

      {settingKey === 'whatsapp' && services.whatsapp && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">WhatsApp Business Messaging</h2>
              <p className="text-slate-500">
                {services.whatsapp.phoneNumber} | {services.whatsapp.qualityTier} | {services.whatsapp.templatesCount} HSM Templates
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch(`${apiBase}/whatsapp`, {
                  method: 'PUT',
                  headers,
                  body: JSON.stringify({ subscribed: !services.whatsapp!.subscribed }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { whatsapp: typeof services.whatsapp };
                  setServices({ ...services, whatsapp: d.whatsapp });
                }
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
            >
              {services.whatsapp.subscribed ? 'Active (Manage)' : 'Subscribe to WhatsApp'}
            </button>
          </div>
        </div>
      )}

      {settingKey === 'objects' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Singular (e.g. Vehicle)"
              value={newObjSingular}
              onChange={(e) => setNewObjSingular(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <input
              type="text"
              placeholder="Plural (e.g. Vehicles)"
              value={newObjPlural}
              onChange={(e) => setNewObjPlural(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newObjSingular.trim() || !newObjPlural.trim()) return;
                const res = await apiFetch(`${apiBase}/objects`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ singularLabel: newObjSingular, pluralLabel: newObjPlural }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { object: CrmCustomObjectDef };
                  setObjects([...objects, d.object]);
                  setNewObjSingular('');
                  setNewObjPlural('');
                  showToast('ok', 'Custom object created');
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add custom object
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {objects.map((o) => (
              <div key={o.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900">{o.pluralLabel}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {o.key} | {o.fieldsCount} fields | Associations: {o.associations.join(', ')}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                  {o.standard ? 'Standard' : 'Custom'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {settingKey === 'custom_fields' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              {CUSTOM_FIELD_SCOPES.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setFieldScope(sc)}
                  className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer ${
                    fieldScope === sc ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {sc} ({fieldCounts[sc]})
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="New field name"
                value={newFieldName}
                onChange={(e) => setNewFieldName(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newFieldName.trim()) return;
                  const sc = fieldScope === 'all' ? 'contact' : fieldScope;
                  const res = await apiFetch(`${apiBase}/custom-fields`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ scope: sc, name: newFieldName }),
                  });
                  if (res.ok) {
                    const d = (await res.json()) as { field: CrmCustomFieldDef };
                    setFields([d.field, ...fields]);
                    setFieldCounts((c) => ({ ...c, all: c.all + 1, [sc]: c[sc] + 1 }));
                    setNewFieldName('');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                {t.labels.createField}
              </button>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[420px] overflow-y-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                <tr>
                  <th className="px-4 py-2">Name</th>
                  <th className="px-4 py-2">Scope</th>
                  <th className="px-4 py-2">Folder</th>
                  <th className="px-4 py-2">Key</th>
                  <th className="px-4 py-2">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFields.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{f.name}</td>
                    <td className="px-4 py-2 capitalize">{f.scope}</td>
                    <td className="px-4 py-2">{f.folder}</td>
                    <td className="px-4 py-2 font-mono text-[11px]">{f.fieldKey}</td>
                    <td className="px-4 py-2">{f.fieldType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {settingKey === 'custom_values' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Value name"
                value={newValName}
                onChange={(e) => setNewValName(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200"
              />
              <input
                type="text"
                placeholder="Value content"
                value={newValValue}
                onChange={(e) => setNewValValue(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newValName.trim()) return;
                  const res = await apiFetch(`${apiBase}/custom-values`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ name: newValName, value: newValValue }),
                  });
                  if (res.ok) {
                    const d = (await res.json()) as { value: CrmCustomValueDef };
                    setCustomValues([d.value, ...customValues]);
                    setNewValName('');
                    setNewValValue('');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                {t.labels.createValue}
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await apiFetch(`${apiBase}/custom-values/sync-turbo-static`, {
                  method: 'POST',
                  headers,
                });
                if (res.ok) {
                  const d = (await res.json()) as { values: CrmCustomValueDef[] };
                  setCustomValues(d.values);
                  showToast('ok', 'Custom Values synced with Turbo-Static');
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t.labels.syncTurboStatic}
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">Name</th>
                  <th className="px-4 py-2">Key</th>
                  <th className="px-4 py-2">Value</th>
                  <th className="px-4 py-2">Turbo-Static</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customValues.map((cv) => (
                  <tr key={cv.id}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{cv.name}</td>
                    <td className="px-4 py-2 font-mono text-[11px]">{`{{${cv.key}}}`}</td>
                    <td className="px-4 py-2 truncate max-w-xs">{cv.value}</td>
                    <td className="px-4 py-2">
                      {cv.syncedToTurboStatic ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Synced
                        </span>
                      ) : (
                        <span className="text-slate-400">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {settingKey === 'import_data' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Import Data Wizard</h2>
          <p className="text-slate-600">
            Import Contacts, Opportunities, Companies or Custom Objects via CSV or direct connector (HubSpot, Mailchimp, Pipedrive, RD Station).
          </p>
          <div className="flex flex-wrap gap-2">
            {['Contacts CSV', 'Opportunities CSV', 'Companies CSV', 'HubSpot Import'].map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => showToast('ok', `${src} wizard ready`)}
                className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                {src}
              </button>
            ))}
          </div>
        </div>
      )}

      {settingKey === 'manage_scoring' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Rule trigger (e.g. Form Submitted)"
              value={newRuleAction}
              onChange={(e) => setNewRuleAction(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 flex-1"
            />
            <input
              type="number"
              value={newRulePoints}
              onChange={(e) => setNewRulePoints(Number(e.target.value) || 1)}
              className="w-20 px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newRuleAction.trim()) return;
                const res = await apiFetch(`${apiBase}/scoring/rules`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ action: newRuleAction, calculation: 'add', points: newRulePoints }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { profile: CrmScoringProfile };
                  setScoring([d.profile]);
                  setNewRuleAction('');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.addRule}
            </button>
          </div>
          {scoring.map((p) => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{p.name}</span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">Live</span>
              </div>
              <div className="divide-y divide-slate-100">
                {p.rules.map((r) => (
                  <div key={r.id} className="py-2 flex justify-between">
                    <span>{r.action}</span>
                    <span className="font-mono font-bold text-blue-600">
                      {r.calculation === 'add' ? '+' : '-'}{r.points} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {settingKey === 'external_tracking' && tracking && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex gap-1 border-b border-slate-200 pb-2">
            {EXTERNAL_TRACKING_TABS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTrackingTab(k)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  trackingTab === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.externalTrackingTabs[k]}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {(['html', 'iframe'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={async () => {
                  const res = await apiFetch(`${apiBase}/external-tracking`, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({ mode: m, enabled: tracking.enabled }),
                  });
                  if (res.ok) {
                    setTracking(((await res.json()) as { tracking: CrmExternalTrackingConfig }).tracking);
                  }
                }}
                className={`px-3 py-1.5 rounded-lg border uppercase font-semibold cursor-pointer ${
                  tracking.mode === m ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200'
                }`}
              >
                {m} forms
              </button>
            ))}
          </div>
          <pre className="bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto text-[11px]">
            {tracking.snippet}
          </pre>
          <div className="flex items-center justify-between text-slate-600">
            <span>{tracking.eventsCaptured} events captured | {tracking.formSubmissions} form submissions</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(tracking.snippet);
                showToast('ok', 'Tracking snippet copied');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
          </div>
        </div>
      )}

      {settingKey === 'integrations' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {integrations.map((intg) => (
            <div key={intg.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">{intg.name}</div>
                <div className="text-[11px] text-slate-500">
                  {intg.category} {intg.maskedHint ? `| ${intg.maskedHint}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch(`${apiBase}/integrations/${intg.id}/connect`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({}),
                  });
                  if (res.ok) {
                    setIntegrations(((await res.json()) as { integrations: CrmIntegrationItem[] }).integrations);
                    showToast('ok', `${intg.name} connected`);
                  }
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  intg.connected ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-600 text-white'
                }`}
              >
                {intg.connected ? 'Connected' : 'Connect'}
              </button>
            </div>
          ))}
        </div>
      )}

      {settingKey === 'tags' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2">
            <input
              type="text"
              placeholder="New tag name"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newTagName.trim()) return;
                const res = await apiFetch(`${apiBase}/tags`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ name: newTagName, category: 'Sales' }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { tag: CrmTagDef };
                  setTags([d.tag, ...tags]);
                  setNewTagName('');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              {t.labels.createTag}
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2">Tag name</th>
                  <th className="px-4 py-2">Description</th>
                  <th className="px-4 py-2">Category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tags.map((tg) => (
                  <tr key={tg.id}>
                    <td className="px-4 py-2 font-semibold text-slate-900">{tg.name}</td>
                    <td className="px-4 py-2 text-slate-600">{tg.description}</td>
                    <td className="px-4 py-2">{tg.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {settingKey === 'labs' && (
        <div className="space-y-3">
          {labs.map((lab) => (
            <div key={lab.key} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">{lab.title}</div>
                <div className="text-slate-600">{lab.description}</div>
                <div className="text-[11px] text-amber-600 mt-1">Live in {lab.daysUntilLive} days</div>
              </div>
              <input
                type="checkbox"
                checked={lab.enabled}
                onChange={async () => {
                  const res = await apiFetch(`${apiBase}/labs/${lab.key}/toggle`, {
                    method: 'POST',
                    headers,
                  });
                  if (res.ok) setLabs(((await res.json()) as { labs: CrmLabFlag[] }).labs);
                }}
                className="w-4 h-4 cursor-pointer"
              />
            </div>
          ))}
        </div>
      )}

      {settingKey === 'private_integrations' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex gap-2">
            <input
              type="text"
              placeholder="Token name (e.g. ERP Sync)"
              value={newTokenName}
              onChange={(e) => setNewTokenName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 flex-1"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newTokenName.trim()) return;
                const res = await apiFetch(`${apiBase}/private-tokens`, {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({ name: newTokenName, scopes: ['contacts.readonly', 'sites.manage'] }),
                });
                if (res.ok) {
                  const d = (await res.json()) as { token: CrmPrivateTokenView; rawSecret: string };
                  setTokens([d.token, ...tokens]);
                  setRevealedSecret(d.rawSecret);
                  setNewTokenName('');
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {t.labels.createToken}
            </button>
          </div>
          {revealedSecret && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 font-mono text-[11px] break-all">
              Copy now (shown once): <strong>{revealedSecret}</strong>
            </div>
          )}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {tokens.map((tk) => (
              <div key={tk.id} className="px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">{tk.name}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {tk.prefix}... | {tk.scopes.join(', ')}
                  </div>
                </div>
                {tk.revoked ? (
                  <span className="text-rose-600 font-semibold">Revoked</span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch(`${apiBase}/private-tokens/${tk.id}`, {
                        method: 'DELETE',
                        headers,
                      });
                      if (res.ok) setTokens(tokens.map((x) => (x.id === tk.id ? { ...x, revoked: true } : x)));
                    }}
                    className="text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    {t.labels.revoke}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {settingKey === 'audit_logs' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 font-bold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Immutable Audit Logs
          </div>
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2">Action</th>
                <th className="px-4 py-2">Done By</th>
                <th className="px-4 py-2">Resource</th>
                <th className="px-4 py-2">Date & Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.slice(0, 30).map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2 font-mono font-semibold text-slate-900">{l.action}</td>
                  <td className="px-4 py-2">{l.actorEmail}</td>
                  <td className="px-4 py-2 font-mono text-[11px] truncate max-w-xs">{l.resource}</td>
                  <td className="px-4 py-2 text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {settingKey === 'brand_boards' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Brand Boards</h2>
            <p className="text-slate-600">Design Kit & Brand Voice synced with Turbo-Static and Payments.</p>
          </div>
          <button
            type="button"
            onClick={onOpenBrandBoards}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
          >
            Open Brand Boards
          </button>
        </div>
      )}
    </div>
  );
};
